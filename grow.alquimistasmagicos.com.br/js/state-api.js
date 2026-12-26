// ========================================================
// ESTADO GLOBAL, TOASTS/MODAIS E COMUNICAÇÃO COM A API
// ========================================================
let chartUmid = null, chartTemp = null, chartReles = null;
let limitAtual = 1440;

let luzState = 0; // 0=AUTO, 1=ON, 2=OFF
let umidState = 0;
let ventoState = 0;
let exaustState = 0;
let arState = 0;
let luzPendenteTempo = 0;
let umidPendenteTempo = 0;
let ventoPendenteTempo = 0;
let exaustPendenteTempo = 0;
let arPendenteTempo = 0;
let fasePendenteTempo = 0;
let fasePendenteAlvo = null;
let loopTimeout = null;
let loopGen = 0;
let ultimoFetchFwTs = 0;

// --- Sistema de Toasts e Modais internos (substitui alert/confirm/prompt) ---
window.toastPendentes = {};

function mostrarToast(mensagem, tipo = 'info', duracaoMs = 3800) {
    let container = document.getElementById('growToastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'growToastContainer';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const ico = document.createElement('span');
    ico.className = 'toast-ico';
    const txt = document.createElement('span');
    toast.append(ico, txt);
    container.appendChild(toast);

    let timerHide = null;
    let timerRm = null;
    const renderIco = (t, emEspera) => {
        if (emEspera) {
            ico.innerHTML = '<span class="toast-spinner" aria-hidden="true"></span>';
        } else if (t === 'ok') {
            ico.innerHTML = '<svg class="toast-pop w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>';
        } else if (t === 'error') {
            ico.innerHTML = '<svg class="toast-pop w-4 h-4 text-rose-400" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
        } else if (t === 'warn') {
            ico.innerHTML = '<svg class="toast-pop w-4 h-4 text-amber-400" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>';
        } else {
            ico.innerHTML = '<svg class="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 22a10 10 0 100-20 10 10 0 000 20z"/></svg>';
        }
    };
    const aplicarVisual = (msg, t, ms) => {
        const clsTipo = t === 'ok' ? 'grow-toast-ok' : (t === 'warn' ? 'grow-toast-warn' : (t === 'error' ? 'grow-toast-error' : ''));
        toast.className = `grow-toast ${clsTipo}`;
        toast.style.opacity = '1';
        renderIco(t, ms === 0);
        txt.textContent = String(msg);
    };
    const agendarFechar = (ms) => {
        if (timerHide) { clearTimeout(timerHide); timerHide = null; }
        if (timerRm) { clearTimeout(timerRm); timerRm = null; }
        if (ms > 0) {
            timerHide = setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transition = 'opacity 0.25s ease';
                timerRm = setTimeout(() => toast.remove(), 260);
            }, ms);
        }
    };
    aplicarVisual(mensagem, tipo, duracaoMs);
    agendarFechar(duracaoMs);

    return {
        update(novaMsg, novoTipo = 'ok', novoDuracaoMs = 3200) {
            aplicarVisual(novaMsg, novoTipo, novoDuracaoMs);
            agendarFechar(novoDuracaoMs);
        },
        close() {
            if (timerHide) clearTimeout(timerHide);
            if (timerRm) clearTimeout(timerRm);
            toast.remove();
        }
    };
}

function definirToastPendente(chave, mensagem, tipo = 'warn') {
    const anterior = window.toastPendentes[chave];
    if (anterior) anterior.close();
    window.toastPendentes[chave] = mostrarToast(mensagem, tipo, 0);
}

function finalizarToastPendente(chave, mensagem, tipo = 'ok', duracaoMs = 3200) {
    const atual = window.toastPendentes[chave];
    delete window.toastPendentes[chave];
    if (atual) atual.update(mensagem, tipo, duracaoMs);
    else mostrarToast(mensagem, tipo, duracaoMs);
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
    const isOn = (estadoRele === 1 || estadoRele === true || estadoRele === '1');
    const cfgMapa = {
        releLuz:    { cor: '#eab308', modo: luzState,    onCls: 'bg-yellow-500/20 text-yellow-200 border border-yellow-400/30',  manCls: 'bg-yellow-500/25 text-yellow-200 border border-yellow-400/40' },
        releUmid:   { cor: '#38bdf8', modo: umidState,   onCls: 'bg-sky-500/20 text-sky-200 border border-sky-400/30',        manCls: 'bg-sky-500/25 text-sky-200 border border-sky-400/40' },
        releVento:  { cor: '#34d399', modo: ventoState,  onCls: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30', manCls: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40' },
        releExaust: { cor: '#a78bfa', modo: exaustState, onCls: 'bg-violet-500/20 text-violet-200 border border-violet-400/30', manCls: 'bg-violet-500/25 text-violet-200 border border-violet-400/40' },
        releAr:     { cor: '#22d3ee', modo: arState,     onCls: 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30',     manCls: 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' }
    };
    const cfg = cfgMapa[id] || { cor: '#10b981', modo: 0, onCls: 'bg-emerald-500/20 text-emerald-200', manCls: 'bg-emerald-500/25 text-emerald-200' };
    el.style.setProperty('--rele-color', cfg.cor);

    const baseCls = 'rele-tile rele-tile-interactive rounded-xl p-3 text-left cursor-pointer focus:outline-none select-none';
    if (cfg.modo === 1) {
        el.className = `${baseCls} rele-tile-on`;
        st.textContent = 'MANUAL ON';
        st.className = `rele-badge ${cfg.manCls}`;
    } else if (cfg.modo === 2) {
        el.className = `${baseCls} rele-tile-manual-off`;
        st.textContent = 'MANUAL OFF';
        st.className = 'rele-badge bg-rose-500/15 text-rose-300 border border-rose-500/35';
    } else if (isOn) {
        el.className = `${baseCls} rele-tile-on`;
        st.textContent = 'AUTO · ON';
        st.className = `rele-badge ${cfg.onCls}`;
    } else {
        el.className = baseCls;
        st.textContent = 'AUTO · OFF';
        st.className = 'rele-badge bg-slate-800/90 text-slate-400 border border-slate-700/70';
    }
    if (typeof atualizarBadgeModoManual === 'function') atualizarBadgeModoManual();
}

function atualizarBadgeModoManual() {
    const badge = document.getElementById('badgeReleManual');
    if (!badge) return;
    const qtd = [luzState, umidState, ventoState, exaustState, arState].filter(v => v === 1 || v === 2).length;
    badge.classList.toggle('hidden', qtd === 0);
    if (qtd > 0) badge.textContent = qtd === 1 ? '1 relé em modo manual' : `${qtd} relés em modo manual`;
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
        cardUi.className = `kpi-card surface-card rounded-xl p-3 sm:p-4 ${kpiCls}`;
        valUi.className = `text-xl sm:text-2xl md:text-3xl font-extrabold tabular-nums leading-tight ${textCls}`;
    }

    if (cardTe && valTe && Number.isFinite(te)) {
        cardTe.className = 'kpi-card surface-card rounded-xl p-3 sm:p-4 kpi-room';
        valTe.className = 'text-xl sm:text-2xl md:text-3xl font-extrabold tabular-nums leading-tight text-rose-300';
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
    const clsMobOn = 'mob-nav-active min-h-[50px] flex flex-col items-center justify-center py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 font-bold text-[10px] gap-0.5 transition active:scale-95';
    const clsMobOff = 'min-h-[50px] flex flex-col items-center justify-center py-1.5 rounded-xl text-slate-400 hover:text-white font-semibold text-[10px] gap-0.5 transition active:scale-95';

    const animarEntrada = (el, cls) => {
        if (!el) return;
        el.classList.remove('fade-in', 'view-enter-forward', 'view-enter-back');
        void el.offsetWidth;
        el.classList.add(cls);
    };

    if (view === 'config') {
        if (viewDash) viewDash.classList.add('hidden');
        if (viewCfg) {
            viewCfg.classList.remove('hidden');
            animarEntrada(viewCfg, 'view-enter-forward');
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
        if (viewDash) {
            viewDash.classList.remove('hidden');
            animarEntrada(viewDash, 'view-enter-back');
        }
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
