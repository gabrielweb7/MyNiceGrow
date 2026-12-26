// ========================================================
// ESTADO GLOBAL, TOASTS/MODAIS E COMUNICAÇÃO COM A API
// ========================================================
let chartUmid = null, chartTemp = null, chartReles = null;
let limitAtual = 1440;

let luzState = 0; // 0=AUTO, 1=ON, 2=OFF
let arState = 0;
let luzPendenteTempo = 0;
let arPendenteTempo = 0;
let fasePendenteTempo = 0;
let fasePendenteAlvo = null;
let loopTimeout = null;
let loopGen = 0;
let ultimoFetchFwTs = 0;

// --- Sistema de Toasts e Modais internos (substitui alert/confirm/prompt) ---
function mostrarToast(mensagem, tipo = 'info', duracaoMs = 3800) {
    let container = document.getElementById('growToastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'growToastContainer';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const clsTipo = tipo === 'ok' ? 'grow-toast-ok' : (tipo === 'warn' ? 'grow-toast-warn' : (tipo === 'error' ? 'grow-toast-error' : ''));
    toast.className = `grow-toast ${clsTipo}`;
    const txt = document.createElement('span');
    txt.textContent = String(mensagem);
    toast.appendChild(txt);
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.25s ease';
        setTimeout(() => toast.remove(), 260);
    }, duracaoMs);
}

function confirmarModal(titulo, mensagem, textoConfirmar = 'Confirmar', destrutivo = false) {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'grow-modal-backdrop';
        const box = document.createElement('div');
        box.className = 'grow-modal-box space-y-4';

        const h = document.createElement('h3');
        h.className = 'text-base font-bold text-white';
        h.textContent = titulo;
        const p = document.createElement('p');
        p.className = 'text-xs text-slate-300 leading-relaxed whitespace-pre-line';
        p.textContent = mensagem;

        const actions = document.createElement('div');
        actions.className = 'flex justify-end gap-2 pt-1';
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700';
        btnCancel.textContent = 'Cancelar';
        const btnOk = document.createElement('button');
        btnOk.type = 'button';
        btnOk.className = destrutivo
            ? 'px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white'
            : 'px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white';
        btnOk.textContent = textoConfirmar;

        const fechar = (val) => { backdrop.remove(); resolve(val); };
        btnCancel.onclick = () => fechar(false);
        btnOk.onclick = () => fechar(true);
        backdrop.onclick = (e) => { if (e.target === backdrop) fechar(false); };
        actions.append(btnCancel, btnOk);
        box.append(h, p, actions);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
        btnOk.focus();
    });
}

function pedirChaveAdminModal() {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'grow-modal-backdrop';
        const box = document.createElement('form');
        box.className = 'grow-modal-box space-y-4';

        const h = document.createElement('h3');
        h.className = 'text-base font-bold text-white';
        h.textContent = 'Chave de Administrador';
        const p = document.createElement('p');
        p.className = 'text-xs text-slate-400';
        p.textContent = 'Digite a chave para salvar comandos neste dispositivo.';
        const input = document.createElement('input');
        input.type = 'password';
        input.placeholder = 'Chave admin...';
        input.className = 'w-full bg-slate-950 text-slate-100 text-sm border border-slate-700 rounded-lg px-3 py-2.5 outline-none focus:border-emerald-500';

        const actions = document.createElement('div');
        actions.className = 'flex justify-end gap-2 pt-1';
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700';
        btnCancel.textContent = 'Cancelar';
        const btnOk = document.createElement('button');
        btnOk.type = 'submit';
        btnOk.className = 'px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white';
        btnOk.textContent = 'Continuar';

        const fechar = (val) => { backdrop.remove(); resolve(val); };
        btnCancel.onclick = () => fechar(null);
        box.onsubmit = (e) => { e.preventDefault(); fechar(input.value.trim() || null); };
        backdrop.onclick = (e) => { if (e.target === backdrop) fechar(null); };
        actions.append(btnCancel, btnOk);
        box.append(h, p, input, actions);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
        input.focus();
    });
}

// Wrapper de segurança para cancelar requests se demorarem mais que X milissegundos
async function fetchComTimeout(url, options = {}, tempoMs = 5000) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), tempoMs);
    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(id);
        return response;
    } catch (err) {
        clearTimeout(id);
        throw err;
    }
}

function interpretarWmoCode(code) {
    const c = parseInt(code, 10);
    if (c === 0) return { desc: 'Céu limpo' };
    if (c >= 1 && c <= 2) return { desc: 'Poucas nuvens' };
    if (c === 3) return { desc: 'Nublado' };
    if (c === 45 || c === 48) return { desc: 'Neblina' };
    if (c >= 51 && c <= 57) return { desc: 'Garoa' };
    if (c >= 61 && c <= 67) return { desc: 'Chuva' };
    if (c >= 80 && c <= 82) return { desc: 'Pancadas' };
    if (c >= 95) return { desc: 'Tempestade' };
    return { desc: 'Tempo variável' };
}

function prepararClimaLocal(raw) {
    if (!raw || !raw.hourly || !Array.isArray(raw.hourly.time)) return null;
    raw.hourly.timeMs = raw.hourly.time.map(s => s * 1000);
    return raw;
}

function interpolarClimaEm(tsMs, hintIdx = 0) {
    const h = window.climaLocalData && window.climaLocalData.hourly;
    if (!h || !h.timeMs || h.timeMs.length === 0) return null;
    const arr = h.timeMs;
    let idx = Math.max(0, Math.min(arr.length - 1, hintIdx));
    while (idx < arr.length - 1 && arr[idx + 1] <= tsMs) idx++;
    const idxNext = Math.min(arr.length - 1, idx + 1);
    const span = Math.max(1, arr[idxNext] - arr[idx]);
    const frac = idx === idxNext ? 0 : Math.min(1, Math.max(0, (tsMs - arr[idx]) / span));
    const mu = (1 - Math.cos(frac * Math.PI)) * 0.5;

    const t0 = h.temperature_2m[idx], t1 = h.temperature_2m[idxNext];
    const u0 = h.relative_humidity_2m[idx], u1 = h.relative_humidity_2m[idxNext];
    const p0 = h.precipitation_probability ? h.precipitation_probability[idx] : 0;
    const r0 = h.precipitation ? h.precipitation[idx] : 0;
    const c0 = h.weather_code ? h.weather_code[idx] : 0;

    return {
        idx,
        tRua: t0 + (t1 - t0) * mu,
        hRua: u0 + (u1 - u0) * mu,
        rainProb: p0 || 0,
        rainMm: r0 || 0,
        wCode: c0 || 0
    };
}

function atualizarRadarClimaUI(simResumo = null) {
    const bar = document.getElementById('climaRadarBar');
    const elAviso = document.getElementById('climaBadgeAviso');
    const elSim = document.getElementById('climaBadgeSimulacao');
    if (!bar) return;

    if (simResumo) window.ultimoSimResumo = simResumo;
    else simResumo = window.ultimoSimResumo || null;

    const meteo = window.climaLocalData;
    if (meteo && meteo.hourly && meteo.hourly.timeMs) {
        const agora = Date.now();
        const atual = interpolarClimaEm(agora, 0);
        const wInfo = interpretarWmoCode(atual ? atual.wCode : (meteo.daily?.weather_code?.[0] ?? 0));
        const tMin = meteo.daily?.temperature_2m_min?.[0];
        const tMax = meteo.daily?.temperature_2m_max?.[0];

        const elCidTemp = document.getElementById('valCidadeTemp');
        const elCidHum = document.getElementById('valCidadeHum');
        const elCidFaixa = document.getElementById('valCidadeFaixa');
        const cardCidade = document.getElementById('cardCidade');
        if (elCidTemp) elCidTemp.textContent = (atual && Number.isFinite(atual.tRua)) ? `${atual.tRua.toFixed(1)} °C` : '-- °C';
        if (elCidHum) elCidHum.textContent = (atual && Number.isFinite(atual.hRua)) ? `Umidade: ${atual.hRua.toFixed(0)}%` : 'Umidade: --%';
        if (elCidFaixa) elCidFaixa.textContent = (tMin != null && tMax != null) ? `· ${Number(tMin).toFixed(0)}°/${Number(tMax).toFixed(0)}°` : '';
        if (cardCidade) cardCidade.title = `${METEO_COORDS.nome}, MS: ${wInfo.desc}`;

        if (elAviso) {
            const fim12h = agora + (12 * 3600 * 1000);
            let maxProb = 0, peakTs = 0, totalMm = 0, hasStorm = false;
            const tMs = meteo.hourly.timeMs;
            for (let i = 0; i < tMs.length; i++) {
                if (tMs[i] >= agora - 1800000 && tMs[i] <= fim12h) {
                    const prob = meteo.hourly.precipitation_probability?.[i] || 0;
                    const mm = meteo.hourly.precipitation?.[i] || 0;
                    const code = meteo.hourly.weather_code?.[i] || 0;
                    totalMm += mm;
                    if (code >= 95) hasStorm = true;
                    if (prob > maxProb) { maxProb = prob; peakTs = tMs[i]; }
                }
            }
            const dailyProb = meteo.daily?.precipitation_probability_max?.[0] || 0;
            const probFinal = Math.max(maxProb, dailyProb);

            if (hasStorm) {
                const hStr = peakTs ? new Date(peakTs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'hoje';
                elAviso.className = 'text-amber-300 font-semibold';
                elAviso.textContent = `Tempestade ~${hStr} (${probFinal}%)`;
            } else if (probFinal >= 45 || totalMm >= 0.8) {
                const hStr = peakTs ? new Date(peakTs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'hoje';
                elAviso.className = 'text-sky-300 font-medium';
                elAviso.textContent = `Chuva ~${hStr} (${probFinal}%)`;
            } else {
                elAviso.className = 'text-slate-400';
                elAviso.textContent = 'Sem chuva 12h';
            }
            elAviso.classList.remove('hidden');
        }
        bar.classList.remove('hidden');
    }

    if (elSim && simResumo) {
        elSim.textContent = simResumo.texto;
        elSim.classList.remove('hidden');
        bar.classList.remove('hidden');
    }
}

async function buscarClimaLocal(forcar = false) {
    const agora = Date.now();
    try {
        const rawCache = localStorage.getItem(METEO_CACHE_KEY);
        if (rawCache) {
            const parsed = JSON.parse(rawCache);
            if (parsed && parsed.ts && (agora - parsed.ts < 30 * 60 * 1000) && !forcar) {
                window.climaLocalData = prepararClimaLocal(parsed.data);
                atualizarRadarClimaUI();
                return window.climaLocalData;
            }
            if (!window.climaLocalData && parsed && parsed.data && (agora - parsed.ts < 3 * 3600 * 1000)) {
                window.climaLocalData = prepararClimaLocal(parsed.data);
                atualizarRadarClimaUI();
            }
        }
    } catch (e) {}

    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${METEO_COORDS.lat}&longitude=${METEO_COORDS.lon}&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code&timezone=America%2FCampo_Grande&timeformat=unixtime&forecast_days=2`;
        const res = await fetchComTimeout(url, {}, 6500);
        if (res && res.ok) {
            const json = await res.json();
            window.climaLocalData = prepararClimaLocal(json);
            try { localStorage.setItem(METEO_CACHE_KEY, JSON.stringify({ ts: agora, data: json })); } catch (e) {}
            atualizarRadarClimaUI();
            if (window.dadosTelemetriaAtuais && window.dadosTelemetriaAtuais.length > 0 && typeof carregarDados === 'function') {
                carregarDados(limitAtual, false);
            }
        }
    } catch (e) {
        console.warn('Open-Meteo indisponível no momento:', e);
    }
    return window.climaLocalData;
}

async function enviarComando(params) {
    try {
        let p = localStorage.getItem('adminPass');
        if (!p) {
            p = await pedirChaveAdminModal();
            if (!p) return false;
            localStorage.setItem('adminPass', p);
        }
        const fd = new FormData();
        for (let key in params) fd.append(key, params[key]);
        const res = await fetchComTimeout('api/comando.php', {
            method: 'POST',
            body: fd,
            headers: { 'X-Api-Key': p }
        }, 5000);

        if (res.status === 401) {
            mostrarToast('Chave de administrador inválida.', 'error');
            localStorage.removeItem('adminPass');
            return false;
        }
        if (!res.ok) {
            mostrarToast(`Erro no servidor (${res.status}). Tente novamente.`, 'error');
            return false;
        }

        const st = document.getElementById('cmdStatus');
        if (st) { st.style.opacity = '1'; setTimeout(() => st.style.opacity = '0', 2600); }
        return true;
    } catch (e) {
        console.error('Falha ao enviar comando', e);
        mostrarToast('Falha de conexão ao enviar comando.', 'error');
        return false;
    }
}

function salvarChaveAdmin() {
    const input = document.getElementById('inputAdminPass');
    const fbPass = document.getElementById('adminPassFeedback');
    if (input && input.value.trim()) {
        localStorage.setItem('adminPass', input.value.trim());
        if (fbPass) {
            fbPass.classList.remove('hidden');
            fbPass.textContent = 'Chave ativa salva neste navegador.';
        }
        mostrarToast('Chave salva neste navegador.', 'ok');
    } else if (input) {
        localStorage.removeItem('adminPass');
        if (fbPass) fbPass.classList.add('hidden');
        mostrarToast('Chave removida deste navegador.', 'info');
    }
}

function setRele(id, statusId, estadoRele) {
    const el = document.getElementById(id);
    const st = document.getElementById(statusId);
    if (!el || !st) return;
    const isLuz = (id === 'releLuz');
    const isAr = (id === 'releAr');
    const isOn = (estadoRele === 1 || estadoRele === true || estadoRele === '1');

    if (isLuz) {
        el.style.setProperty('--rele-color', '#eab308');
        if (luzState === 1) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-on rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'MANUAL ON';
            st.className = 'rele-badge bg-yellow-500/25 text-yellow-200 border border-yellow-400/40';
        } else if (luzState === 2) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-manual-off rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'MANUAL OFF';
            st.className = 'rele-badge bg-rose-500/15 text-rose-300 border border-rose-500/35';
        } else if (isOn) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-on rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'AUTO · ON';
            st.className = 'rele-badge bg-yellow-500/20 text-yellow-200 border border-yellow-400/30';
        } else {
            el.className = 'rele-tile rele-tile-interactive rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'AUTO · OFF';
            st.className = 'rele-badge bg-slate-800/90 text-slate-400 border border-slate-700/70';
        }
        return;
    }

    if (isAr) {
        el.style.setProperty('--rele-color', '#22d3ee');
        if (arState === 1) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-on rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'MANUAL ON';
            st.className = 'rele-badge bg-cyan-500/25 text-cyan-200 border border-cyan-400/40';
        } else if (arState === 2) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-manual-off rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'MANUAL OFF';
            st.className = 'rele-badge bg-rose-500/15 text-rose-300 border border-rose-500/35';
        } else if (isOn) {
            el.className = 'rele-tile rele-tile-interactive rele-tile-on rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'AUTO · ON';
            st.className = 'rele-badge bg-cyan-500/20 text-cyan-200 border border-cyan-400/30';
        } else {
            el.className = 'rele-tile rele-tile-interactive rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
            st.textContent = 'AUTO · OFF';
            st.className = 'rele-badge bg-slate-800/90 text-slate-400 border border-slate-700/70';
        }
        return;
    }

    const corMapa = {
        releUmid: '#38bdf8',
        releVento: '#34d399',
        releExaust: '#a78bfa'
    };
    const badgeMapa = {
        releUmid: 'bg-sky-500/20 text-sky-200 border border-sky-400/30',
        releVento: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30',
        releExaust: 'bg-violet-500/20 text-violet-200 border border-violet-400/30'
    };
    el.style.setProperty('--rele-color', corMapa[id] || '#10b981');
    if (isOn) {
        el.className = 'rele-tile rele-tile-on rounded-xl p-3 text-left';
        st.textContent = 'ON';
        st.className = 'rele-badge ' + (badgeMapa[id] || 'bg-emerald-500/20 text-emerald-200');
    } else {
        el.className = 'rele-tile rounded-xl p-3 text-left opacity-80';
        st.textContent = 'OFF';
        st.className = 'rele-badge bg-slate-800/90 text-slate-500 border border-slate-700/60';
    }
}

function atualizarCoresDinamicas(ti, ui, te, faseOpt) {
    const cardTi = document.getElementById('cardTi');
    const valTi = document.getElementById('valTi');
    const cardUi = document.getElementById('cardUi');
    const valUi = document.getElementById('valUi');
    const cardTe = document.getElementById('cardTe');
    const valTe = document.getElementById('valTe');

    if (cardTi && valTi && Number.isFinite(ti)) {
        const fStr = faseOpt || (window.ultimoRegistroRecebido && window.ultimoRegistroRecebido.fase) || '';
        let tAlvo = null;
        if (fStr.includes('Pinagem') && typeof configClima !== 'undefined' && configClima['1']) {
            tAlvo = parseFloat(configClima['1'].tX) || 28.0;
        } else if (fStr.includes('Frutifica') && typeof configClima !== 'undefined' && configClima['2']) {
            tAlvo = parseFloat(configClima['2'].tX) || 29.0;
        }

        let kpiCls = 'kpi-temp', textCls = 'text-orange-400';
        if (tAlvo !== null) {
            if (ti > tAlvo + 1.0) { kpiCls = 'kpi-err'; textCls = 'text-rose-400'; }
            else if (ti > tAlvo) { kpiCls = 'kpi-warn'; textCls = 'text-amber-400'; }
        }
        cardTi.className = `kpi-card surface-card rounded-xl p-4 ${kpiCls}`;
        valTi.className = `text-2xl md:text-3xl font-extrabold tabular-nums ${textCls}`;
    }

    if (cardUi && valUi && Number.isFinite(ui)) {
        let kpiCls = 'kpi-hum', textCls = 'text-sky-400';
        if (ui < 75.0) { kpiCls = 'kpi-err'; textCls = 'text-rose-400'; }
        else if (ui < 85.0) { kpiCls = 'kpi-warn'; textCls = 'text-amber-400'; }
        cardUi.className = `kpi-card surface-card rounded-xl p-4 ${kpiCls}`;
        valUi.className = `text-2xl md:text-3xl font-extrabold tabular-nums ${textCls}`;
    }

    if (cardTe && valTe && Number.isFinite(te)) {
        cardTe.className = 'kpi-card surface-card rounded-xl p-4 kpi-room';
        valTe.className = 'text-2xl md:text-3xl font-extrabold tabular-nums text-rose-300';
    }
}

function formatarDataFW(ts) {
    const n = parseInt(ts, 10);
    if (!Number.isFinite(n) || n < 1577836800) return '';
    return new Date(n * 1000).toLocaleString('pt-BR');
}

function navegarView(view) {
    const viewDash = document.getElementById('viewDashboard');
    const viewCfg = document.getElementById('viewConfig');
    const navBtnDash = document.getElementById('navBtnDashboard');
    const navBtnCfg = document.getElementById('navBtnConfig');
    const mobNavDash = document.getElementById('mobNavDashboard');
    const mobNavCfg = document.getElementById('mobNavConfig');
    const hdrDashCtrl = document.getElementById('headerDashboardControls');
    const hdrCfgCtrl = document.getElementById('headerConfigControls');

    const clsDeskOn = 'nav-pill nav-pill-active px-3 py-1.5 text-xs rounded-lg font-semibold flex items-center gap-1.5';
    const clsDeskOff = 'nav-pill px-3 py-1.5 text-xs rounded-lg font-semibold flex items-center gap-1.5';
    const clsMobOn = 'flex flex-col items-center justify-center py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 font-bold text-[10px] gap-0.5 transition active:scale-95';
    const clsMobOff = 'flex flex-col items-center justify-center py-1.5 rounded-xl text-slate-400 hover:text-white font-semibold text-[10px] gap-0.5 transition active:scale-95';

    if (view === 'config') {
        if (viewDash) viewDash.classList.add('hidden');
        if (viewCfg) {
            viewCfg.classList.remove('hidden');
            viewCfg.classList.remove('fade-in');
            void viewCfg.offsetWidth;
            viewCfg.classList.add('fade-in');
        }
        if (navBtnDash) navBtnDash.className = clsDeskOff;
        if (navBtnCfg) navBtnCfg.className = clsDeskOn;
        if (mobNavDash) mobNavDash.className = clsMobOff;
        if (mobNavCfg) mobNavCfg.className = clsMobOn;
        if (hdrDashCtrl) hdrDashCtrl.classList.add('hidden');
        if (hdrCfgCtrl) hdrCfgCtrl.classList.remove('hidden');

        usuarioTrocouSelConfigFase = false;
        atualizarDadosViewConfig();
        fetchConfigClima();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        try { history.replaceState(null, '', '#config'); } catch (e) {}
    } else {
        if (viewCfg) viewCfg.classList.add('hidden');
        if (viewDash) viewDash.classList.remove('hidden');
        if (navBtnDash) navBtnDash.className = clsDeskOn;
        if (navBtnCfg) navBtnCfg.className = clsDeskOff;
        if (mobNavDash) mobNavDash.className = clsMobOn;
        if (mobNavCfg) mobNavCfg.className = clsMobOff;
        if (hdrDashCtrl) hdrDashCtrl.classList.remove('hidden');
        if (hdrCfgCtrl) hdrCfgCtrl.classList.add('hidden');

        try { history.replaceState(null, '', '#painel'); } catch (e) {}
        setTimeout(() => {
            if (chartUmid) chartUmid.resize();
            if (chartTemp) chartTemp.resize();
            if (chartReles) chartReles.resize();
        }, 50);
    }
}

function isTouchDevice() {
    return (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches)
        || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.innerWidth < 1024);
}
