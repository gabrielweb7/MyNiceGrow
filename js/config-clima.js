// ========================================================
// CONFIGURAÇÕES (4 ABAS), CLIMA, HVAC, LUZ, AR, FASE & OTA
// ========================================================

function sincronizarOffsetExternoUi() {
    const hv = configClima.hvac || {};
    const offset = Number(hv.tOffsetExt !== undefined ? hv.tOffsetExt : -0.2);
    window.tempExtOffset = Number.isFinite(offset) ? Math.round(offset * 10) / 10 : -0.2;
    const txtOff = `${window.tempExtOffset >= 0 ? '+' : '−'}${Math.abs(window.tempExtOffset).toFixed(1).replace('.', ',')} °C`;
    const badge = document.getElementById('offsetExtAplicado');
    if (badge) badge.textContent = txtOff;
    const live = document.getElementById('cfgBrutoExtLive');
    if (live && window.ultimoRegistroRecebido) {
        const te = parseFloat(window.ultimoRegistroRecebido.temp_ext);
        live.textContent = Number.isFinite(te)
            ? `Leitura atual: bruto ${te.toFixed(1)} °C → corrigido ${(te + window.tempExtOffset).toFixed(1)} °C`
            : 'Leitura atual: sensor externo sem sinal';
    }
}

function abrirConfig(aba = null) {
    navegarView('config');
    if (aba) trocarAbaConfig(aba);
}

function fecharConfig() {
    navegarView('dashboard');
}

const abasConfig = ['clima', 'hvac', 'ota', 'sistema'];
let _abaConfigIdxAtual = 0;
function trocarAbaConfig(abaAlvo) {
    // Mantém compatibilidade com atalhos antigos ('luz' e 'admin')
    let focoEl = null;
    if (abaAlvo === 'luz') { abaAlvo = 'clima'; focoEl = 'cardIluminacaoConfig'; }
    if (abaAlvo === 'admin') { abaAlvo = 'sistema'; focoEl = 'cardAdminConfig'; }

    const novoIdx = abasConfig.indexOf(abaAlvo);
    const dirCls = novoIdx >= _abaConfigIdxAtual ? 'tab-enter-right' : 'tab-enter-left';
    if (novoIdx >= 0) _abaConfigIdxAtual = novoIdx;

    abasConfig.forEach(aba => {
        const btn = document.getElementById('tabBtn' + aba.charAt(0).toUpperCase() + aba.slice(1));
        const content = document.getElementById('tabContent' + aba.charAt(0).toUpperCase() + aba.slice(1));
        if (aba === abaAlvo) {
            if (content) {
                content.classList.remove('hidden', 'fade-in', 'tab-enter-right', 'tab-enter-left');
                void content.offsetWidth;
                content.classList.add(dirCls);
            }
            if (btn) {
                btn.className = 'tab-cfg-active text-left px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-semibold flex items-center gap-2.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 shrink-0';
                try { btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' }); } catch (e) {}
            }
        } else {
            if (content) content.classList.add('hidden');
            if (btn) {
                btn.className = 'text-left px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-semibold flex items-center gap-2.5 text-slate-400 hover:text-white hover:bg-slate-800/70 border border-transparent shrink-0';
            }
        }
    });

    if (focoEl) {
        const el = document.getElementById(focoEl);
        if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
}

function destacarBotoesModo(prefixo, modoAtivo, corAtiva) {
    for (let i = 0; i <= 2; i++) {
        const b = document.getElementById(prefixo + i);
        if (!b) continue;
        if (i === modoAtivo) {
            b.className = `p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1 ${corAtiva}`;
        } else {
            b.className = 'p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-slate-300 font-semibold text-xs transition-all flex flex-col items-center gap-1';
        }
    }
}

function atualizarDadosViewConfig() {
    const p = window.fwPlaca;
    const n = window.fwNuvem;
    const err = window.fwError;
    const vFw = window.vFirmware || '--';
    const vNuvem = window.vFirmwareNuvem || '--';
    const board = window.boardModel || 'ESP32-C3';

    const badgeBoard = document.getElementById('badgeBoardModel');
    if (badgeBoard) badgeBoard.textContent = board;
    const cfgBoardBanner = document.getElementById('cfgBoardBanner');
    if (cfgBoardBanner) cfgBoardBanner.textContent = board;

    const uiPlaca = document.getElementById('uiFwPlaca');
    const uiNuvem = document.getElementById('uiFwNuvem');
    const dataP = (p && p !== '0' && p !== 0) ? formatarDataFW(p) : '';
    const dataN = (n && n !== '0' && n !== 0) ? formatarDataFW(n) : '';
    const extraP = (dataP && dataP !== 'Desconhecida') ? `<span class="text-xs text-slate-500 font-normal block mt-0.5">${dataP}</span>` : '';
    const extraN = (dataN && dataN !== 'Desconhecida') ? `<span class="text-xs text-slate-500 font-normal block mt-0.5">${dataN}</span>` : '';

    if (uiPlaca) uiPlaca.innerHTML = `<span class="text-emerald-400 font-bold">${vFw}</span>${extraP}`;
    if (uiNuvem) uiNuvem.innerHTML = `<span class="text-cyan-400 font-bold">${vNuvem}</span>${extraN}`;

    const cardRollback = document.getElementById('cardAlertaRollback');
    if (cardRollback) cardRollback.classList.toggle('hidden', err !== '1');

    const statusBadge = document.getElementById('otaStatusBadge');
    const numPlaca = parseInt((vFw || '').replace(/\D/g, ''), 10) || 0;
    const numNuvem = parseInt((vNuvem || '').replace(/\D/g, ''), 10) || 0;
    if (statusBadge) {
        if (err === '1') {
            statusBadge.innerHTML = '<span class="bg-rose-500/20 text-rose-300 text-[10px] px-2.5 py-1 rounded-full font-bold border border-rose-500/35">Último OTA falhou</span>';
        } else if (numPlaca >= numNuvem && numPlaca > 0) {
            statusBadge.innerHTML = `<span class="bg-emerald-500/15 text-emerald-300 text-[10px] px-2.5 py-1 rounded-full font-bold border border-emerald-500/30">Atualizado (${vFw})</span>`;
        } else if (numNuvem > numPlaca) {
            statusBadge.innerHTML = `<span class="bg-amber-500/20 text-amber-300 text-[10px] px-2.5 py-1 rounded-full font-bold pulse-dot border border-amber-500/35">Nova versão: ${vNuvem}</span>`;
        } else {
            statusBadge.innerHTML = '';
        }
    }

    const btnOta = document.getElementById('btnEnviarOta');
    if (btnOta && !btnOta.dataset.atualizando) {
        if (numPlaca >= numNuvem && numPlaca > 0 && err !== '1') {
            btnOta.disabled = true;
            btnOta.className = 'flex-1 bg-slate-800/80 border border-slate-700/60 text-slate-400 font-bold text-xs sm:text-sm py-3 rounded-xl cursor-not-allowed opacity-65';
            btnOta.textContent = 'Versão mais recente instalada';
        } else if (numNuvem > numPlaca) {
            btnOta.disabled = false;
            btnOta.className = 'flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm py-3 rounded-xl transition cursor-pointer';
            btnOta.textContent = `Instalar ${vNuvem} na placa`;
        } else {
            btnOta.disabled = false;
            btnOta.className = 'flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm py-3 rounded-xl transition cursor-pointer';
            btnOta.textContent = 'Instalar versão da nuvem';
        }
    }

    const btnRollback = document.getElementById('btnRollbackOta');
    if (btnRollback) {
        if (window.canRollback === 1) {
            btnRollback.disabled = false;
            btnRollback.className = 'bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-500/30 font-semibold text-xs sm:text-sm py-3 px-5 rounded-xl transition cursor-pointer';
            btnRollback.textContent = 'Reverter partição anterior';
        } else {
            btnRollback.disabled = true;
            btnRollback.className = 'bg-slate-900 border border-slate-800 text-slate-500 font-semibold text-xs sm:text-sm py-3 px-5 rounded-xl cursor-not-allowed opacity-60';
            btnRollback.textContent = 'Sem rollback disponível';
        }
    }

    const savedPass = localStorage.getItem('adminPass') || '';
    const inputPass = document.getElementById('inputAdminPass');
    if (inputPass && document.activeElement !== inputPass) inputPass.value = savedPass;
    const fbPass = document.getElementById('adminPassFeedback');
    if (fbPass) {
        fbPass.classList.toggle('hidden', !savedPass);
        if (savedPass) fbPass.textContent = `Chave salva neste navegador (${savedPass.length} caracteres).`;
    }

    const cfgFaseBanner = document.getElementById('cfgFaseBanner');
    if (cfgFaseBanner) {
        const faseTxt = document.getElementById('valFase')?.textContent || '--';
        cfgFaseBanner.textContent = 'Fase: ' + faseTxt;
    }

    const cfgStatusLuz = document.getElementById('cfgStatusLuzTexto');
    if (cfgStatusLuz) {
        cfgStatusLuz.textContent = luzState === 0 ? 'AUTO (20h–08h)' : (luzState === 1 ? 'Manual ON' : 'Manual OFF');
    }
    const cfgStatusAr = document.getElementById('cfgStatusArTexto');
    if (cfgStatusAr) {
        cfgStatusAr.textContent = arState === 0 ? 'AUTO' : (arState === 1 ? 'Manual ON' : 'Manual OFF');
    }
    destacarBotoesModo('cfgBtnLuz', luzState, 'bg-yellow-500/15 border-yellow-400/50 text-yellow-200');
    destacarBotoesModo('cfgBtnAr', arState, 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200');
    sincronizarOffsetExternoUi();
}

let usuarioTrocouSelConfigFase = false;
let configClima = {
    hvac: { tOffsetExt: -0.2, sensorAr: 'interno' },
    '1': { tX: 28.0, uA: 95.0, uN: 95.0, uX: 95.0, fO: 1, fF: 40, eO: 1, eV: 0, vO: 1, vF: 2, vU: 1 },
    '2': { tX: 29.0, uA: 92.0, uN: 92.0, uX: 92.0, fO: 2, fF: 25, eO: 2, eV: 0, vO: 1, vF: 2, vU: 1 }
};

async function fetchConfigClima() {
    try {
        const r = await fetchComTimeout('api/index.php?get_config=1&nocache=' + Date.now(), {}, 8000);
        if (r.ok) {
            const d = await r.json();
            if (d && d.config_clima && d.config_clima['1']) {
                configClima = d.config_clima;
                if (typeof atualizarConfirmacaoPlaca === 'function') atualizarConfirmacaoPlaca(d);
                if (!configClima.hvac) configClima.hvac = {};
                if (configClima.hvac.tOffsetExt === undefined) configClima.hvac.tOffsetExt = -0.2;
                sincronizarOffsetExternoUi();
            }
        }
    } catch (e) { console.log('Config padrão carregada:', e); }
    carregarFormClima();

    const fLimpa = (document.getElementById('valFase')?.textContent || '').replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
    if (fLimpa && fLimpa !== '--') renderizarInfoFase(fLimpa, false);
    if (window.ultimoRegistroRecebido) {
        const u = window.ultimoRegistroRecebido;
        const offsetTe = Number.isFinite(window.tempExtOffset) ? window.tempExtOffset : -0.2;
        const teCorr = Number.isFinite(parseFloat(u.temp_ext)) ? parseFloat(u.temp_ext) + offsetTe : NaN;
        atualizarCoresDinamicas(parseFloat(u.temp_int), parseFloat(u.hum_int), teCorr, u.fase);
    }
}

function obterConfigFaseAtiva() {
    const valFaseTxt = document.getElementById('valFase')?.textContent || '';
    const fStr = fasePendenteAlvo || (window.ultimoRegistroRecebido && window.ultimoRegistroRecebido.fase) || valFaseTxt || '';
    let key = null, nome = null;
    if (fStr.includes('Pinagem')) { key = '1'; nome = 'Pinagem'; }
    else if (fStr.includes('Frutifica')) { key = '2'; nome = 'Frutificação'; }

    const selFase = document.getElementById('selConfigFase');
    const editKey = selFase ? selFase.value : '1';
    const ativaKey = key || editKey || '1';
    const ativaNome = nome || (ativaKey === '1' ? 'Pinagem' : 'Frutificação');

    const tX = (configClima[ativaKey] && configClima[ativaKey].tX !== undefined)
        ? parseFloat(configClima[ativaKey].tX) : (ativaKey === '1' ? 28.0 : 29.0);
    const uA = (configClima[ativaKey] && (configClima[ativaKey].uA !== undefined || configClima[ativaKey].uN !== undefined))
        ? parseFloat(configClima[ativaKey].uA !== undefined ? configClima[ativaKey].uA : configClima[ativaKey].uN)
        : (ativaKey === '1' ? 95.0 : 92.0);
    return { key: ativaKey, nome: ativaNome, temFaseClima: !!key, tX, uA };
}

function carregarFormClima() {
    const selFase = document.getElementById('selConfigFase');
    if (selFase && !usuarioTrocouSelConfigFase) {
        const infoAtiva = obterConfigFaseAtiva();
        if (infoAtiva.temFaseClima && (infoAtiva.key === '1' || infoAtiva.key === '2')) {
            selFase.value = infoAtiva.key;
        }
    }
    const f = selFase ? selFase.value : '1';
    const cfg = configClima[f];
    if (cfg) {
        document.getElementById('cfgTx').value = cfg.tX;
        document.getElementById('cfgUa').value = cfg.uA !== undefined ? cfg.uA : (cfg.uN !== undefined ? cfg.uN : 95.0);
        document.getElementById('cfgFo').value = cfg.eO !== undefined ? cfg.eO : cfg.fO;
        document.getElementById('cfgEv').checked = cfg.eV == 1;
        document.getElementById('cfgVo').value = cfg.vO !== undefined ? cfg.vO : 1;
        document.getElementById('cfgVf').value = cfg.vF !== undefined ? cfg.vF : 2;
        document.getElementById('cfgVu').checked = cfg.vU !== undefined ? (cfg.vU == 1) : true;
    }

    const hv = configClima.hvac || {};
    if (document.getElementById('cfgSensorAr')) document.getElementById('cfgSensorAr').value = hv.sensorAr === 'externo' ? 'externo' : 'interno';
    if (document.getElementById('cfgTOffsetExt')) document.getElementById('cfgTOffsetExt').value = hv.tOffsetExt !== undefined ? hv.tOffsetExt : -0.2;
    sincronizarOffsetExternoUi();
    if (document.getElementById('cfgTCongela')) document.getElementById('cfgTCongela').value = hv.tCongela !== undefined ? hv.tCongela : 15.0;
    if (document.getElementById('cfgTHistereseAr')) document.getElementById('cfgTHistereseAr').value = hv.tHistereseAr !== undefined ? hv.tHistereseAr : 1.0;
    if (document.getElementById('cfgTPosMeta')) document.getElementById('cfgTPosMeta').value = hv.tPosMeta !== undefined ? hv.tPosMeta : 5;
    if (document.getElementById('cfgTMaxRun')) document.getElementById('cfgTMaxRun').value = hv.tMaxRun !== undefined ? hv.tMaxRun : 45;
    if (document.getElementById('cfgTIntervaloMinAr')) document.getElementById('cfgTIntervaloMinAr').value = hv.tIntervaloMinAr !== undefined ? hv.tIntervaloMinAr : 60;
    if (document.getElementById('cfgTEmergDeltaAr')) document.getElementById('cfgTEmergDeltaAr').value = hv.tEmergDeltaAr !== undefined ? hv.tEmergDeltaAr : 2.0;
    if (document.getElementById('cfgTEmergDescansoAr')) document.getElementById('cfgTEmergDescansoAr').value = hv.tEmergDescansoAr !== undefined ? hv.tEmergDescansoAr : 10;
    if (document.getElementById('cfgTCorteLuz')) document.getElementById('cfgTCorteLuz').value = hv.tCorteLuz !== undefined ? hv.tCorteLuz : 34.0;
}

async function salvarFormClima() {
    const configClimaAnterior = JSON.parse(JSON.stringify(configClima));
    const f = document.getElementById('selConfigFase').value;
    const clampVal = (raw, min, max, def) => {
        const v = parseFloat(String(raw).replace(',', '.'));
        if (!Number.isFinite(v)) return def;
        return Math.max(min, Math.min(max, v));
    };
    const defTx = (f === '1') ? 28.0 : 29.0;
    const defUa = (f === '1') ? 95.0 : 92.0;
    const defExaust = (f === '1') ? 1 : 2;

    const tXVal = Math.round(clampVal(document.getElementById('cfgTx').value, 15.0, 35.0, defTx) * 10) / 10;
    const uAlvoVal = Math.round(clampVal(document.getElementById('cfgUa').value, 40.0, 99.0, defUa) * 10) / 10;
    const eOVal = Math.round(clampVal(document.getElementById('cfgFo').value, 0, 1440, defExaust));
    const eVVal = document.getElementById('cfgEv').checked ? 1 : 0;
    const vOVal = Math.round(clampVal(document.getElementById('cfgVo').value, 0, 1440, 1));
    const vFVal = Math.round(clampVal(document.getElementById('cfgVf').value, 0, 1440, 2));

    const hvacAtual = configClima.hvac || {};
    const sensorArVal = document.getElementById('cfgSensorAr')?.value === 'externo' ? 'externo' : 'interno';
    const tOffsetExtVal = Math.round(clampVal(document.getElementById('cfgTOffsetExt')?.value ?? -0.2, -5.0, 5.0, -0.2) * 10) / 10;
    const tCongelaVal = Math.round(clampVal(document.getElementById('cfgTCongela')?.value ?? 15.0, 5.0, 25.0, 15.0) * 10) / 10;
    const tHistereseArVal = Math.round(clampVal(document.getElementById('cfgTHistereseAr')?.value ?? 1.0, 0.0, 5.0, 1.0) * 10) / 10;
    const tPosMetaVal = Math.round(clampVal(document.getElementById('cfgTPosMeta')?.value ?? 5, 0, 60, 5));
    const tMaxRunVal = Math.round(clampVal(document.getElementById('cfgTMaxRun')?.value ?? 45, 10, 180, 45));
    const tIntervaloMinArVal = Math.round(clampVal(document.getElementById('cfgTIntervaloMinAr')?.value ?? 60, 0, 180, 60));
    const tEmergDeltaArVal = Math.round(clampVal(document.getElementById('cfgTEmergDeltaAr')?.value ?? 2.0, 0.0, 10.0, 2.0) * 10) / 10;
    const tEmergDescansoArVal = Math.round(clampVal(document.getElementById('cfgTEmergDescansoAr')?.value ?? 10, 3, 60, 10));
    const tCorteLuzVal = Math.round(clampVal(document.getElementById('cfgTCorteLuz')?.value ?? 34.0, 25.0, 45.0, 34.0) * 10) / 10;

    document.getElementById('cfgTx').value = tXVal;
    document.getElementById('cfgUa').value = uAlvoVal;
    document.getElementById('cfgFo').value = eOVal;
    document.getElementById('cfgVo').value = vOVal;
    document.getElementById('cfgVf').value = vFVal;
    if (document.getElementById('cfgTCongela')) document.getElementById('cfgTCongela').value = tCongelaVal;
    if (document.getElementById('cfgTHistereseAr')) document.getElementById('cfgTHistereseAr').value = tHistereseArVal;
    if (document.getElementById('cfgTPosMeta')) document.getElementById('cfgTPosMeta').value = tPosMetaVal;
    if (document.getElementById('cfgTMaxRun')) document.getElementById('cfgTMaxRun').value = tMaxRunVal;
    if (document.getElementById('cfgTIntervaloMinAr')) document.getElementById('cfgTIntervaloMinAr').value = tIntervaloMinArVal;
    if (document.getElementById('cfgTEmergDeltaAr')) document.getElementById('cfgTEmergDeltaAr').value = tEmergDeltaArVal;
    if (document.getElementById('cfgTEmergDescansoAr')) document.getElementById('cfgTEmergDescansoAr').value = tEmergDescansoArVal;
    if (document.getElementById('cfgTCorteLuz')) document.getElementById('cfgTCorteLuz').value = tCorteLuzVal;

    const vUVal = document.getElementById('cfgVu').checked ? 1 : 0;
    const prevFase = configClimaAnterior[f] || {};
    const prevHvac = configClimaAnterior.hvac || {};
    const numEq = (a, b, def) => Math.abs((Number.isFinite(parseFloat(a)) ? parseFloat(a) : def) - b) < 0.001;
    const semAlteracao =
        numEq(prevFase.tX, tXVal, defTx) &&
        numEq(prevFase.uA !== undefined ? prevFase.uA : prevFase.uN, uAlvoVal, defUa) &&
        numEq(prevFase.eO !== undefined ? prevFase.eO : prevFase.fO, eOVal, defExaust) &&
        ((prevFase.eV == 1) ? 1 : 0) === eVVal &&
        numEq(prevFase.vO, vOVal, 1) &&
        numEq(prevFase.vF, vFVal, 2) &&
        ((prevFase.vU !== undefined ? (prevFase.vU == 1) : true) ? 1 : 0) === vUVal &&
        (prevHvac.sensorAr === 'externo' ? 'externo' : 'interno') === sensorArVal &&
        numEq(prevHvac.tOffsetExt, tOffsetExtVal, -0.2) &&
        numEq(prevHvac.tCongela, tCongelaVal, 15.0) &&
        numEq(prevHvac.tHistereseAr, tHistereseArVal, 1.0) &&
        numEq(prevHvac.tPosMeta, tPosMetaVal, 5) &&
        numEq(prevHvac.tMaxRun, tMaxRunVal, 45) &&
        numEq(prevHvac.tIntervaloMinAr, tIntervaloMinArVal, 60) &&
        numEq(prevHvac.tEmergDeltaAr, tEmergDeltaArVal, 2.0) &&
        numEq(prevHvac.tEmergDescansoAr, tEmergDescansoArVal, 10) &&
        numEq(prevHvac.tCorteLuz, tCorteLuzVal, 34.0);

    if (semAlteracao) {
        mostrarToast('Altere algum valor antes de salvar.', 'info', 3000);
        return;
    }

    configClima[f].tX = tXVal;
    configClima[f].uA = uAlvoVal;
    configClima[f].uN = uAlvoVal;
    configClima[f].uX = uAlvoVal;
    configClima[f].eO = eOVal;
    configClima[f].eV = eVVal;
    configClima[f].vO = vOVal;
    configClima[f].vF = vFVal;
    configClima[f].vU = vUVal;

    configClima.hvac = {
        ...hvacAtual,
        sensorAr: sensorArVal,
        tOffsetExt: tOffsetExtVal,
        tCongela: tCongelaVal,
        tHistereseAr: tHistereseArVal,
        tPosMeta: tPosMetaVal,
        tMaxRun: tMaxRunVal,
        tIntervaloMinAr: tIntervaloMinArVal,
        tEmergDeltaAr: tEmergDeltaArVal,
        tEmergDescansoAr: tEmergDescansoArVal,
        tCorteLuz: tCorteLuzVal
    };
    window._cfgHashRef = null;

    const btns = [
        { el: document.getElementById('btnSalvarClima'), def: 'Salvar configurações' },
        { el: document.getElementById('btnSalvarHvac'), def: 'Salvar configurações do AC' }
    ];
    btns.forEach(b => { if (b.el) { b.el.disabled = true; b.el.textContent = 'Salvando...'; } });

    if (await enviarComando({ config: JSON.stringify(configClima) })) {
        sincronizarOffsetExternoUi();
        let alvoVer = 0;
        let jaConfirmada = false;
        try {
            const resposta = await fetchComTimeout('api/index.php?get_config=1&nocache=' + Date.now(), {}, 8000);
            if (resposta.ok) {
                const salvo = await resposta.json();
                alvoVer = Number(salvo.cfg_ver) || 0;
                if (typeof atualizarConfirmacaoPlaca === 'function') atualizarConfirmacaoPlaca(salvo);
                jaConfirmada = typeof configuracaoConfirmada === 'function' && configuracaoConfirmada(salvo);
            }
        } catch (e) { console.warn('Não foi possível consultar a confirmação.', e); }

        if (window.cfgConfirmPollTimer) { clearInterval(window.cfgConfirmPollTimer); window.cfgConfirmPollTimer = null; }
        if (jaConfirmada) {
            finalizarToastPendente('config', 'Configuração salva e confirmada pela placa!', 'ok', 3500);
        } else {
            definirToastPendente('config', 'Salvo no servidor. Aguardando placa confirmar...', 'warn');
            let tentativas = 0;
            window.cfgConfirmPollTimer = setInterval(async () => {
                tentativas++;
                try {
                    const r = await fetchComTimeout('api/index.php?get_config=1&nocache=' + Date.now(), {}, 5000);
                    if (r.ok) {
                        const d = await r.json();
                        if (typeof atualizarConfirmacaoPlaca === 'function') atualizarConfirmacaoPlaca(d);
                        const ok = typeof configuracaoConfirmada === 'function'
                            ? configuracaoConfirmada(d)
                            : (!!d.placa_aplicada && alvoVer > 0 && Number(d.placa_aplicada.cfg_ver) === alvoVer);
                        if (ok) {
                            clearInterval(window.cfgConfirmPollTimer);
                            window.cfgConfirmPollTimer = null;
                            finalizarToastPendente('config', 'Configuração confirmada pela placa!', 'ok', 3500);
                            return;
                        }
                    }
                } catch (e) {}
                if (tentativas >= 16) {
                    clearInterval(window.cfgConfirmPollTimer);
                    window.cfgConfirmPollTimer = null;
                    finalizarToastPendente('config', 'Salvo no servidor, mas a placa ainda não confirmou.', 'warn', 5000);
                }
            }, 1500);
        }
        setTimeout(async () => {
            await fetchConfigClima();
            if (typeof limitAtual !== 'undefined') carregarDados(limitAtual, true);
        }, 500);
    } else {
        configClima = configClimaAnterior;
        carregarFormClima();
        sincronizarOffsetExternoUi();
    }
    setTimeout(() => { btns.forEach(b => { if (b.el) { b.el.disabled = false; b.el.textContent = b.def; } }); }, 1400);
}

let otaPollTimer = null;

async function enviarOTA() {
    const btn = document.getElementById('btnEnviarOta');
    if (otaPollTimer) { clearInterval(otaPollTimer); otaPollTimer = null; }
    btn.dataset.atualizando = '1';
    btn.textContent = 'Enviando ordem OTA...';
    btn.disabled = true;
    btn.classList.add('opacity-60', 'cursor-not-allowed');

    try {
        if (await enviarComando({ ota: 1 })) {
            const tinhaErroAntes = (window.fwError === '1');
            let segundosRestantes = 45;
            const numAlvo = parseInt((window.vFirmwareNuvem || '').replace(/\D/g, ''), 10) || 0;
            btn.textContent = `Atualizando placa (${segundosRestantes}s)...`;
            otaPollTimer = setInterval(async () => {
                segundosRestantes -= 3;
                btn.textContent = segundosRestantes > 0
                    ? `Baixando e gravando (${segundosRestantes}s)...`
                    : 'Aguardando reinício da placa...';
                try {
                    const res = await fetchComTimeout('api/fw.php?nocache=' + Date.now(), {}, 5000);
                    if (res.ok) {
                        const fw = await res.json();
                        const numAtual = parseInt((fw.vFirmware || '').replace(/\D/g, ''), 10) || 0;
                        if (fw.error === '1' && ((!tinhaErroAntes && segundosRestantes < 36) || segundosRestantes < 0)) {
                            clearInterval(otaPollTimer); otaPollTimer = null;
                            delete btn.dataset.atualizando;
                            window.fwError = '1';
                            atualizarDadosViewConfig();
                            mostrarToast('A placa reportou falha no OTA. Verifique o log.', 'error', 6000);
                            return;
                        }
                        if (numAlvo > 0 && numAtual >= numAlvo) {
                            clearInterval(otaPollTimer); otaPollTimer = null;
                            delete btn.dataset.atualizando;
                            window.vFirmware = fw.vFirmware;
                            window.fwError = fw.error || '0';
                            atualizarDadosViewConfig();
                            mostrarToast(`Placa atualizada para ${fw.vFirmware}.`, 'ok', 6000);
                            return;
                        }
                    }
                } catch (err) {}
                if (segundosRestantes <= -45) {
                    clearInterval(otaPollTimer); otaPollTimer = null;
                    delete btn.dataset.atualizando;
                    atualizarDadosViewConfig();
                    mostrarToast('Tempo esgotado aguardando confirmação do OTA.', 'warn', 6000);
                }
            }, 3000);
        } else {
            delete btn.dataset.atualizando;
            atualizarDadosViewConfig();
        }
    } catch (e) {
        mostrarToast('Erro ao iniciar OTA: ' + e.message, 'error');
        delete btn.dataset.atualizando;
        atualizarDadosViewConfig();
    }
}

async function enviarRollback() {
    const confirmado = await confirmarModal(
        'Reverter firmware',
        'A placa vai reiniciar na partição estável anterior via Dual-Bank (leva cerca de 30 segundos). Continuar?',
        'Reverter agora',
        true
    );
    if (!confirmado) return;
    const btn = document.getElementById('btnRollbackOta');
    btn.textContent = 'Revertendo...';
    btn.disabled = true;
    try {
        if (await enviarComando({ rollback: 1 })) {
            mostrarToast('Ordem de rollback enviada. Aguarde ~30 s.', 'ok', 5000);
            fecharConfig();
        }
    } catch (e) {
        mostrarToast('Erro ao enviar rollback: ' + e.message, 'error');
    } finally {
        atualizarDadosViewConfig();
    }
}

async function mudarFase(f) {
    const mapaReverso = { 0: 'Standby', 1: 'Pinagem', 2: 'Frutificacao', 4: 'Secagem Total' };
    fasePendenteTempo = Date.now();
    fasePendenteAlvo = mapaReverso[f];
    atualizarBotoesFase(f, true);

    const valFaseEl = document.getElementById('valFase');
    if (valFaseEl) valFaseEl.textContent = (mapaReverso[f] || 'Fase ' + f) + '...';

    if (f === 0) {
        if (umidState === 0) setRele('releUmid', 'releUmidStatus', 0);
        if (ventoState === 0) setRele('releVento', 'releVentoStatus', 0);
        if (exaustState === 0) setRele('releExaust', 'releExaustStatus', 0);
        if (luzState === 0) setRele('releLuz', 'releLuzStatus', 0);
        if (arState === 0) setRele('releAr', 'releArStatus', 0);
    }

    const ok = await enviarComando({ fase: f });
    if (ok) {
        definirToastPendente('fase', `Fase ${mapaReverso[f] || f}: aguardando placa confirmar...`, 'warn');
        setTimeout(() => loopDados(1200), 600);
    } else {
        fasePendenteTempo = 0;
        fasePendenteAlvo = null;
        if (window.ultimoRegistroRecebido) {
            const fReal = window.ultimoRegistroRecebido.fase || '--';
            if (valFaseEl) valFaseEl.textContent = fReal;
            const fLimpa = fReal.replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
            atualizarBotoesFase(fLimpa, false);
            setRele('releUmid', 'releUmidStatus', parseInt(window.ultimoRegistroRecebido.rele_umid, 10));
            setRele('releVento', 'releVentoStatus', parseInt(window.ultimoRegistroRecebido.rele_vento, 10));
            setRele('releExaust', 'releExaustStatus', parseInt(window.ultimoRegistroRecebido.rele_exaust, 10));
            setRele('releLuz', 'releLuzStatus', parseInt(window.ultimoRegistroRecebido.rele_luz, 10));
            setRele('releAr', 'releArStatus', parseInt(window.ultimoRegistroRecebido.rele_ar || 0, 10));
            atualizarStatusProtocolos(window.ultimoRegistroRecebido);
        }
    }
}

async function ciclarLuz() { await mudarLuz((luzState + 1) % 3); }
async function ciclarUmid() { await mudarUmid((umidState + 1) % 3); }
async function ciclarVento() { await mudarVento((ventoState + 1) % 3); }
async function ciclarExaust() { await mudarExaust((exaustState + 1) % 3); }
async function ciclarAr() { await mudarAr((arState + 1) % 3); }

async function alterarModoReleGenerico({ param, nome, getState, setState, setPend, releId, statusId, field }, modoDesejado = null) {
    const numFw = parseInt((window.vFirmware || '').replace(/\D/g, ''), 10) || 0;
    if (numFw > 0 && numFw < 477) {
        mostrarToast(`Atualize a placa para v477 (Configurações → OTA) para usar modo manual em ${nome}.`, 'warn', 5000);
        return;
    }
    const prev = getState();
    const prox = (modoDesejado !== null) ? modoDesejado : ((prev + 1) % 3);
    setState(prox);
    setPend(Date.now());
    const ult = window.ultimoRegistroRecebido;
    setRele(releId, statusId, prox === 1 ? 1 : (prox === 2 ? 0 : (ult ? parseInt(ult[field] || 0, 10) : 0)));
    document.getElementById(releId)?.classList.add('rele-tile-pending');
    const st = document.getElementById(statusId);
    if (st) st.textContent = prox === 1 ? 'MANUAL ON...' : (prox === 2 ? 'MANUAL OFF...' : 'AUTO...');
    if (await enviarComando({ [param]: prox })) {
        const lbl = prox === 1 ? 'MANUAL ON' : (prox === 2 ? 'MANUAL OFF' : 'AUTO');
        definirToastPendente(param, `${nome}: enviando ${lbl}...`, 'warn');
        setTimeout(() => loopDados(1200), 600);
    } else {
        setState(prev);
        setPend(0);
        setRele(releId, statusId, ult ? parseInt(ult[field] || 0, 10) : 0);
        document.getElementById(releId)?.classList.remove('rele-tile-pending');
    }
}

async function mudarUmid(modoDesejado = null) {
    await alterarModoReleGenerico({
        param: 'umid', nome: 'Umidificador', field: 'rele_umid',
        releId: 'releUmid', statusId: 'releUmidStatus',
        getState: () => umidState, setState: v => { umidState = v; }, setPend: v => { umidPendenteTempo = v; }
    }, modoDesejado);
}
async function mudarVento(modoDesejado = null) {
    await alterarModoReleGenerico({
        param: 'vento', nome: 'Vento interno', field: 'rele_vento',
        releId: 'releVento', statusId: 'releVentoStatus',
        getState: () => ventoState, setState: v => { ventoState = v; }, setPend: v => { ventoPendenteTempo = v; }
    }, modoDesejado);
}
async function mudarExaust(modoDesejado = null) {
    await alterarModoReleGenerico({
        param: 'exaust', nome: 'Exaustor', field: 'rele_exaust',
        releId: 'releExaust', statusId: 'releExaustStatus',
        getState: () => exaustState, setState: v => { exaustState = v; }, setPend: v => { exaustPendenteTempo = v; }
    }, modoDesejado);
}

function atualizarBotoesAr(modo) {
    arState = modo;
    if (window.ultimoRegistroRecebido) setRele('releAr', 'releArStatus', parseInt(window.ultimoRegistroRecebido.rele_ar || 0, 10));
    destacarBotoesModo('cfgBtnAr', arState, 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200');
}

async function mudarAr(modoDesejado = null) {
    const prevAr = arState;
    const proxAr = (modoDesejado !== null) ? modoDesejado : ((arState + 1) % 3);
    arState = proxAr;
    arPendenteTempo = Date.now();
    setRele('releAr', 'releArStatus', proxAr === 1 ? 1 : (proxAr === 2 ? 0 : (window.ultimoRegistroRecebido ? parseInt(window.ultimoRegistroRecebido.rele_ar || 0, 10) : 0)));
    document.getElementById('releAr')?.classList.add('rele-tile-pending');
    const ra = document.getElementById('releArStatus');
    if (ra) ra.textContent = proxAr === 1 ? 'MANUAL ON...' : (proxAr === 2 ? 'MANUAL OFF...' : 'AUTO...');
    atualizarDadosViewConfig();

    if (await enviarComando({ ar: proxAr })) {
        const lbl = proxAr === 1 ? 'MANUAL ON' : (proxAr === 2 ? 'MANUAL OFF' : 'AUTO');
        definirToastPendente('ar', `AC: enviando ${lbl}...`, 'warn');
        setTimeout(() => loopDados(1200), 600);
    } else {
        arState = prevAr;
        arPendenteTempo = 0;
        setRele('releAr', 'releArStatus', window.ultimoRegistroRecebido ? parseInt(window.ultimoRegistroRecebido.rele_ar || 0, 10) : 0);
        document.getElementById('releAr')?.classList.remove('rele-tile-pending');
        atualizarDadosViewConfig();
    }
}

function atualizarBotoesLuz(modo) {
    luzState = modo;
    if (window.ultimoRegistroRecebido) setRele('releLuz', 'releLuzStatus', parseInt(window.ultimoRegistroRecebido.rele_luz || 0, 10));
    destacarBotoesModo('cfgBtnLuz', luzState, 'bg-yellow-500/15 border-yellow-400/50 text-yellow-200');
}

async function mudarLuz(modoDesejado = null) {
    const prevLuz = luzState;
    const proxLuz = (modoDesejado !== null) ? modoDesejado : ((luzState + 1) % 3);
    luzState = proxLuz;
    luzPendenteTempo = Date.now();
    setRele('releLuz', 'releLuzStatus', proxLuz === 1 ? 1 : (proxLuz === 2 ? 0 : (window.ultimoRegistroRecebido ? parseInt(window.ultimoRegistroRecebido.rele_luz || 0, 10) : 0)));
    document.getElementById('releLuz')?.classList.add('rele-tile-pending');
    const rl = document.getElementById('releLuzStatus');
    if (rl) rl.textContent = proxLuz === 1 ? 'MANUAL ON...' : (proxLuz === 2 ? 'MANUAL OFF...' : 'AUTO...');
    atualizarDadosViewConfig();

    if (await enviarComando({ luz: proxLuz })) {
        const lbl = proxLuz === 1 ? 'MANUAL ON' : (proxLuz === 2 ? 'MANUAL OFF' : 'AUTO');
        definirToastPendente('luz', `Luz: enviando ${lbl}...`, 'warn');
        setTimeout(() => loopDados(1200), 600);
    } else {
        luzState = prevLuz;
        luzPendenteTempo = 0;
        setRele('releLuz', 'releLuzStatus', window.ultimoRegistroRecebido ? parseInt(window.ultimoRegistroRecebido.rele_luz || 0, 10) : 0);
        document.getElementById('releLuz')?.classList.remove('rele-tile-pending');
        atualizarDadosViewConfig();
    }
}

function atualizarBotoesFase(faseNome, pendente = false) {
    const mapa = { 'Standby': 0, 'Pinagem': 1, 'Frutificacao': 2, 'Secagem Total': 4 };
    const mapaReverso = { 0: 'Standby', 1: 'Pinagem', 2: 'Frutificacao', 4: 'Secagem Total' };
    let faseId = -1;
    let faseString = faseNome;
    if (typeof faseNome === 'number') { faseId = faseNome; faseString = mapaReverso[faseNome]; }
    else if (mapa[faseNome] !== undefined) { faseId = mapa[faseNome]; }

    document.querySelectorAll('.btn-fase').forEach(b => {
        b.classList.remove('btn-fase-active', 'pulse-border');
    });
    if (faseId !== -1) {
        const b = document.getElementById('btnFase' + faseId);
        if (b) {
            b.classList.add('btn-fase-active');
            if (pendente) b.classList.add('pulse-border');
        }
    }
    renderizarInfoFase(faseString, pendente);
}

function renderizarInfoFase(faseNome, isPendente = false) {
    const resumo = document.getElementById('infoFaseResumo');
    const descEl = document.getElementById('infoFaseDesc');
    if (!faseNome || faseNome === '--') return;

    let txt = '';
    let desc = '';
    const fmt = (cfg) => {
        if (!cfg) return '--';
        const vo = cfg.vO !== undefined ? cfg.vO : 1;
        const vf = cfg.vF !== undefined ? cfg.vF : 2;
        const eo = cfg.eO !== undefined ? cfg.eO : cfg.fO;
        const vu = cfg.vU !== undefined ? (cfg.vU == 1) : true;
        return `Máx ${cfg.tX}°C · UR ${cfg.uA || cfg.uN || 95}% · Brisa ${vo}/${vf}m${vu ? ' (+névoa)' : ''} · Exaust ${eo}m`;
    };

    switch (faseNome) {
        case 'Standby':
            txt = 'Relés automáticos desligados';
            desc = 'Repouso absoluto para higienização e manutenção da estufa. Apenas relés em modo manual atuam.';
            break;
        case 'Pinagem':
            txt = fmt(configClima['1']);
            desc = 'Alta umidade e oxigenação regular para induzir a formação de primórdios (alfinetes).';
            break;
        case 'Frutificacao':
            txt = fmt(configClima['2']);
            desc = 'Troca de ar e transpiração equilibrada para desenvolvimento vigoroso dos frutos.';
            break;
        case 'Secagem Total':
            txt = 'Umidificador bloqueado · Vento e Exaustor 100% ON';
            desc = 'Usado para reduzir condensação excessiva nas paredes ou secar a estufa após a colheita.';
            break;
    }
    if (resumo) resumo.textContent = isPendente ? `Alterando para ${faseNome}...` : txt;
    if (descEl) descEl.textContent = desc;
}

function filtrar(limit, btn) {
    limitAtual = limit;
    window.ultimoFetchCompletoTs = 0;
    if (btn) {
        document.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }
    if (limit === 10080) {
        zoomManualUsuario = true;
        zoomAtivo3h = false;
        zoomAtivoFuturo = false;
        resetarZoom();
    } else {
        zoomManualUsuario = false;
        zoomAtivo3h = true;
        zoomAtivoFuturo = false;
    }
    atualizarTextoBtnZoom();
    carregarDados(limit, true);
}
