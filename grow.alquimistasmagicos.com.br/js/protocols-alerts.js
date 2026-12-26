// ========================================================
// PROTOCOLOS, VPD, PONTO DE ORVALHO, TIMERS, CSV & ALERTAS
// ========================================================

function diagnosticarCicloAcRecente(ultimo, tempMax, hvac) {
    const hist = window.dadosTelemetriaAtuais;
    if (!Array.isArray(hist) || hist.length < 3 || !ultimo) return null;

    const getTs = (d) => (d && d.unix_ts ? Number(d.unix_ts) * 1000 : (d && d.timestamp ? new Date(String(d.timestamp).replace(' ', 'T')).getTime() : 0));
    const tsAgora = getTs(ultimo) || Date.now();
    const rArAtual = parseInt(ultimo.rele_ar || 0, 10) === 1;
    const arUsaInterno = !(hvac && hvac.sensorAr === 'externo');
    const offsetExt = (hvac && Number.isFinite(Number(hvac.tOffsetExt))) ? Number(hvac.tOffsetExt) : -0.2;
    const lerRef = (row) => {
        if (arUsaInterno) return parseFloat(row.temp_int);
        const te = parseFloat(row.temp_ext);
        return Number.isFinite(te) ? te + offsetExt : parseFloat(row.temp_int);
    };
    const nomeRef = arUsaInterno ? 'Estufa' : 'Quarto';

    const tCongela = hvac && hvac.tCongela !== undefined ? parseFloat(hvac.tCongela) : 15.0;
    const tHist = hvac && hvac.tHistereseAr !== undefined ? parseFloat(hvac.tHistereseAr) : 1.0;
    const metaDesliga = Math.max(tCongela + 0.2, tempMax - tHist);

    if (rArAtual) {
        let idxIni = hist.length - 1;
        while (idxIni > 0 && parseInt(hist[idxIni - 1].rele_ar || 0, 10) === 1) idxIni--;
        const tsIni = getTs(hist[idxIni]);
        const minLigado = tsIni > 0 ? Math.floor((tsAgora - tsIni) / 60000) : 0;
        const refIni = lerRef(hist[idxIni]);
        const refNow = lerRef(ultimo);
        if (minLigado >= 15 && Number.isFinite(refIni) && Number.isFinite(refNow) && refNow > (refIni - 0.2)) {
            return {
                tipo: 'ac_sem_resfriar',
                msg: `AC ligado há ${minLigado} min sem queda (${nomeRef} ${refIni.toFixed(1)}°C → ${refNow.toFixed(1)}°C).`
            };
        }
        return null;
    }

    const janelaDiagMs = 25 * 60000;
    let idxFim = -1;
    for (let i = hist.length - 1; i >= 1; i--) {
        if (parseInt(hist[i].rele_ar || 0, 10) === 0 && parseInt(hist[i - 1].rele_ar || 0, 10) === 1) {
            idxFim = i - 1;
            break;
        }
    }
    if (idxFim < 0) return null;
    const tsFim = getTs(hist[idxFim]);
    if (!tsFim || (tsAgora - tsFim) > janelaDiagMs) return null;

    let idxIni = idxFim;
    while (idxIni > 0 && parseInt(hist[idxIni - 1].rele_ar || 0, 10) === 1) idxIni--;
    const refIni = lerRef(hist[idxIni]);
    const refFim = lerRef(hist[idxFim]);
    if (Number.isFinite(refIni) && Number.isFinite(refFim) && (refFim >= refIni - 0.15) && (refFim > metaDesliga + 0.3)) {
        return {
            tipo: 'ac_nao_atingiu',
            msg: `AC desligou com ${nomeRef.toLowerCase()} em ${refFim.toFixed(1)}°C (meta ≤ ${metaDesliga.toFixed(1)}°C).`
        };
    }
    return null;
}

function atualizarStatusProtocolos(ultimo) {
    let status = 'Clima estabilizado';
    let desc = 'Todos os parâmetros dentro da faixa configurada.';
    let cor = 'text-emerald-400';

    const tI = parseFloat(ultimo.temp_int);
    const rLuz = parseInt(ultimo.rele_luz, 10);
    const rUmid = parseInt(ultimo.rele_umid, 10);
    const rVento = parseInt(ultimo.rele_vento, 10);
    const rExaust = parseInt(ultimo.rele_exaust, 10);
    const rAr = parseInt(ultimo.rele_ar || 0, 10);

    const faseLimpa = (ultimo.fase || '--').replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
    let cId = '1';
    if (faseLimpa === 'Frutificacao') cId = '2';
    else if (faseLimpa === 'Secagem Total') cId = '4';

    const cfg = (typeof configClima !== 'undefined' && configClima[cId]) ? configClima[cId] : null;
    const hvacCfg = (typeof configClima !== 'undefined' && configClima.hvac) ? configClima.hvac : {};
    const tempCorteLuzCfg = (hvacCfg.tCorteLuz !== undefined) ? parseFloat(hvacCfg.tCorteLuz) : 34.0;
    const tempMax = cfg ? parseFloat(cfg.tX) : 35.0;

    if ((ultimo.fase || '').includes('SHT30 OFFLINE')) {
        status = 'Sensor interno offline';
        desc = 'SHT30 sem leitura confiável; umidificador e AC permanecem bloqueados.';
        cor = 'text-rose-400';
    } else if (faseLimpa === 'Standby') {
        status = 'Modo Standby';
        desc = 'Automação em espera aguardando ativação de uma fase.';
        cor = 'text-slate-300';
    } else if (faseLimpa === 'Secagem Total') {
        status = 'Secagem Total ativa';
        desc = 'Umidificador bloqueado e fluxo contínuo de ar.';
        cor = 'text-amber-300';
    } else if (Number.isFinite(tI) && tI >= tempCorteLuzCfg && rLuz === 0) {
        status = 'Corte térmico de luz';
        desc = `Estufa em ${tI.toFixed(1)}°C (limite ${tempCorteLuzCfg.toFixed(1)}°C).`;
        cor = 'text-rose-400';
    } else if (rAr === 1) {
        const diagAc = diagnosticarCicloAcRecente(ultimo, tempMax, hvacCfg);
        if (diagAc && diagAc.tipo === 'ac_sem_resfriar') {
            status = 'AC ligado sem queda térmica';
            desc = diagAc.msg;
            cor = 'text-amber-300';
        } else {
            status = 'Refrigeração ativa';
            desc = rExaust === 1
                ? 'Ar-condicionado ligado durante pulso de exaustão.'
                : 'Ar-condicionado ativo buscando a meta de temperatura.';
            cor = 'text-cyan-300';
        }
    } else if (rExaust === 1) {
        status = 'Exaustão pós-ciclo';
        desc = 'Renovação de ar após conclusão da brisa e da pausa.';
        cor = 'text-violet-300';
    } else if (rVento === 1) {
        status = rUmid === 1 ? 'Brisa com névoa' : 'Brisa interna';
        desc = rUmid === 1
            ? 'Circulação interna e umidificação ativas no ciclo configurado.'
            : 'Circulação interna ativa para homogeneizar o ar.';
        cor = 'text-emerald-300';
    } else if (rUmid === 1) {
        status = 'Névoa ativa';
        desc = 'Umidificador em operação.';
        cor = 'text-sky-300';
    } else {
        const diagAc = diagnosticarCicloAcRecente(ultimo, tempMax, hvacCfg);
        if (diagAc && diagAc.tipo === 'ac_nao_atingiu') {
            status = 'AC não atingiu a meta';
            desc = diagAc.msg;
            cor = 'text-amber-300';
        } else if (Number.isFinite(tI) && tI >= tempMax) {
            const pArInfo = window.previsaoArInfo;
            status = 'Temperatura acima do alvo';
            if (pArInfo && pArInfo.emergenciaTermica && pArInfo.tDescansoLivre) {
                desc = `${tI.toFixed(1)}°C (alvo ≤ ${tempMax.toFixed(1)}°C) · emergência térmica (+${Number(pArInfo.emergDelta).toFixed(1)}°C): descanso reduzido para ${pArInfo.descansoEfetivoMin}m.`;
            } else if (pArInfo && pArInfo.tDescansoLivre) {
                desc = `${tI.toFixed(1)}°C (alvo ≤ ${tempMax.toFixed(1)}°C) · aguardando descanso configurado (${pArInfo.descansoMin}m).`;
            } else {
                desc = `${tI.toFixed(1)}°C (alvo ≤ ${tempMax.toFixed(1)}°C) · aguardando acionamento do compressor.`;
            }
            cor = 'text-amber-300';
        }
    }

    const elSt = document.getElementById('iaStatus');
    const elDs = document.getElementById('iaDesc');
    if (elSt) {
        elSt.textContent = status;
        elSt.className = `font-bold text-sm md:text-base ${cor}`;
    }
    if (elDs) elDs.textContent = desc;
}

// =======================================================
// VPD (kPa) E PONTO DE ORVALHO (°C)
// =======================================================
function calcularVpd(t, h) {
    if (!Number.isFinite(t) || !Number.isFinite(h) || h <= 0) return null;
    const svp = 0.61078 * Math.exp((17.27 * t) / (t + 237.3));
    return Math.max(0, svp * (1 - (h / 100)));
}

function calcularPontoOrvalho(t, h) {
    if (!Number.isFinite(t) || !Number.isFinite(h) || h <= 0 || h > 100) return null;
    const a = 17.27, b = 237.3;
    const alpha = ((a * t) / (b + t)) + Math.log(h / 100);
    return (b * alpha) / (a - alpha);
}

// =======================================================
// TIMERS E PRÓXIMOS EVENTOS
// =======================================================
function formatarMinSeg(segundos) {
    if (segundos < 0) segundos = 0;
    const totalMin = Math.floor(segundos / 60);
    if (totalMin >= 60) {
        const h = Math.floor(totalMin / 60);
        const mRest = totalMin % 60;
        return mRest > 0 ? `${h}h ${mRest}m` : `${h}h`;
    }
    const s = Math.floor(segundos % 60);
    if (totalMin === 0) return `${s}s`;
    if (s === 0) return `${totalMin}m`;
    return `${totalMin}m ${s}s`;
}

function atualizarTimersProtocolo() {
    if (!window.ultimoRegistroRecebido) return;
    const ultimo = window.ultimoRegistroRecebido;
    const elProx = document.getElementById('iaProximoFae');
    const elArPrev = document.getElementById('iaProximoAr');
    const elLuzProx = document.getElementById('iaProximaLuz');
    if (!elProx) return;

    const faseLimpa = (ultimo.fase || '--').replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
    if (faseLimpa === 'Standby' || faseLimpa === 'Secagem Total') {
        elProx.textContent = faseLimpa === 'Standby' ? 'Ciclo pausado' : 'Fluxo contínuo';
    } else {
        const cId = faseLimpa === 'Frutificacao' ? '2' : '1';
        const cfg = (typeof configClima !== 'undefined' && configClima[cId]) ? configClima[cId] : { eO: 2, vO: 1, vF: 2 };
        const exaustMin = Number.isFinite(parseInt(cfg.eO ?? cfg.fO, 10)) ? Math.max(0, parseInt(cfg.eO ?? cfg.fO, 10)) : 2;
        const vOn = Number.isFinite(parseInt(cfg.vO, 10)) ? Math.max(0, parseInt(cfg.vO, 10)) : 1;
        const vOff = Number.isFinite(parseInt(cfg.vF, 10)) ? Math.max(0, parseInt(cfg.vF, 10)) : 2;
        const rExaust = parseInt(ultimo.rele_exaust, 10);
        const rVento = parseInt(ultimo.rele_vento, 10);
        const rUmid = parseInt(ultimo.rele_umid, 10);

        if (rExaust === 1) elProx.textContent = `Exaustão (${exaustMin}m) → Brisa (${vOn}m)`;
        else if (rVento === 1 || rUmid === 1) elProx.textContent = `Brisa (${vOn}m) → Pausa (${vOff}m) → Exaust (${exaustMin}m)`;
        else elProx.textContent = `Pausa (${vOff}m) → Exaust (${exaustMin}m)`;
    }
    const manCiclo = [];
    if (umidState === 1) manCiclo.push('Umid ON');
    else if (umidState === 2) manCiclo.push('Umid OFF');
    if (ventoState === 1) manCiclo.push('Vento ON');
    else if (ventoState === 2) manCiclo.push('Vento OFF');
    if (exaustState === 1) manCiclo.push('Exaust ON');
    else if (exaustState === 2) manCiclo.push('Exaust OFF');
    if (manCiclo.length > 0) elProx.textContent = `Manual: ${manCiclo.join(' · ')}`;

    if (elArPrev) {
        const pAr = window.previsaoArInfo;
        if (arState === 1) elArPrev.textContent = 'AC manual ON';
        else if (arState === 2) elArPrev.textContent = 'AC manual OFF';
        else if (!pAr || pAr.status === 'inativo') elArPrev.textContent = 'AC inativo';
        else if (pAr.status === 'ligado') {
            const restLive = pAr.tDesliga ? Math.max(1, Math.round((pAr.tDesliga - Date.now()) / 60000)) : pAr.restanteMin;
            elArPrev.textContent = restLive ? `AC ligado (~${restLive}m rest.)` : 'AC estabilizando';
        } else if (pAr.status === 'agendado' && pAr.tTrigger) {
            const segFalta = Math.max(0, Math.round((pAr.tTrigger - Date.now()) / 1000));
            const horaPrev = new Date(pAr.tTrigger).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            elArPrev.textContent = segFalta <= 60 ? `AC iminente (~${horaPrev})` : `Próx. AC em ~${formatarMinSeg(segFalta)}`;
            if (pAr.tDescansoLivre) {
                const hLivre = new Date(pAr.tDescansoLivre).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                elArPrev.title = pAr.emergenciaTermica
                    ? `Emergência térmica (+${Number(pAr.emergDelta).toFixed(1)}°C): descanso reduzido de ${pAr.descansoMin}m para ${pAr.descansoEfetivoMin}m (termina ~${hLivre}).`
                    : `Pausa mínima configurada (${pAr.descansoMin}m) termina ~${hLivre}; AC liga quando a meta ${pAr.tMeta.toFixed(1)}°C for atingida.`;
            } else {
                elArPrev.title = `Pausa mínima já liberada; aguardando atingir meta ${pAr.tMeta.toFixed(1)}°C.`;
            }
        } else if (pAr.status === 'perto_estavel') {
            elArPrev.textContent = `AC em alerta (meta ${pAr.tMeta.toFixed(1)}°C)`;
        } else {
            elArPrev.textContent = `AC em espera`;
        }
    }

    if (elLuzProx) {
        if (luzState === 1) elLuzProx.textContent = 'Luz manual ON';
        else if (luzState === 2) elLuzProx.textContent = 'Luz manual OFF';
        else {
            const horaGmt3 = Math.floor(((Date.now() - 10800000) % 86400000 + 86400000) % 86400000 / 3600000);
            const ligadaNoite = horaGmt3 >= 20 || horaGmt3 < 8;
            elLuzProx.textContent = ligadaNoite ? 'Luz apaga 08h' : 'Luz liga 20h';
        }
    }
}

// =======================================================
// OSCILAÇÃO TÉRMICA 24H (CONSOLIDADO COM TIMELINE)
// =======================================================
function calcularResumoAtividades(data) {
    if (!data || data.length === 0) return;
    const limite = (Date.now() / 1000) - 86400;
    let minT = Infinity, maxT = -Infinity;
    for (let i = 0; i < data.length; i++) {
        const ts = Number(data[i].unix_ts) || (Date.parse(String(data[i].timestamp || '').replace(' ', 'T')) / 1000);
        if (!Number.isFinite(ts) || ts < limite) continue;
        const t = parseFloat(data[i].temp_int);
        if (Number.isFinite(t) && t > -40 && t < 60) {
            if (t < minT) minT = t;
            if (t > maxT) maxT = t;
        }
    }
    const elDelta = document.getElementById('deltaTemp24h');
    if (elDelta) {
        if (minT !== Infinity && maxT !== -Infinity) {
            const delta = maxT - minT;
            elDelta.textContent = `Δ ${delta.toFixed(1)}°C (${minT.toFixed(1)}–${maxT.toFixed(1)}°)`;
            elDelta.className = delta <= 2.5
                ? 'text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/25'
                : (delta <= 4.0
                    ? 'text-[10px] font-semibold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/25'
                    : 'text-[10px] font-semibold text-rose-300 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/25');
        } else {
            elDelta.textContent = 'Δ --';
        }
    }
}

// =======================================================
// EXPORTAÇÃO CSV (VPD, PO, TEMP EXT CORRIGIDA & BRUTA)
// =======================================================
function exportarCSV() {
    const dados = window.dadosTelemetriaAtuais;
    if (!dados || dados.length === 0) {
        if (typeof mostrarToast === 'function') mostrarToast('Nenhum dado disponível para exportar.', 'warn');
        return;
    }
    const offsetTe = Number.isFinite(window.tempExtOffset) ? window.tempExtOffset : -0.2;
    const cabecalho = ['Data/Hora', 'Temp Interna (C)', 'Umid Interna (%)', 'VPD (kPa)', 'Ponto Orvalho (C)', 'Temp Externa Corrigida (C)', 'Temp Externa Bruta (C)', 'Umid Externa (%)', 'Luz', 'Umidificador', 'Ventilador', 'Exaustor', 'Ar Condicionado', 'Fase'];
    const linhas = [cabecalho.join(';')];
    dados.forEach(r => {
        const ti = parseFloat(r.temp_int);
        const ui = parseFloat(r.hum_int);
        const vpd = calcularVpd(ti, ui);
        const po = calcularPontoOrvalho(ti, ui);
        const teRaw = (r.temp_ext !== null && r.temp_ext !== undefined && r.temp_ext !== '') ? parseFloat(r.temp_ext) : NaN;
        const ue = (r.hum_ext !== null && r.hum_ext !== undefined && r.hum_ext !== '') ? parseFloat(r.hum_ext) : NaN;
        linhas.push([
            r.timestamp,
            Number.isFinite(ti) ? ti.toFixed(1) : '',
            Number.isFinite(ui) ? ui.toFixed(1) : '',
            vpd !== null ? vpd.toFixed(2) : '',
            po !== null ? po.toFixed(1) : '',
            Number.isFinite(teRaw) ? (teRaw + offsetTe).toFixed(1) : '',
            Number.isFinite(teRaw) ? teRaw.toFixed(1) : '',
            Number.isFinite(ue) ? ue.toFixed(1) : '',
            r.rele_luz,
            r.rele_umid,
            r.rele_vento,
            r.rele_exaust,
            r.rele_ar ?? 0,
            `"${(r.fase || '').replace(/"/g, '""')}"`
        ].join(';'));
    });
    const blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grow_telemetria_${new Date().toISOString().slice(0, 10)}_${dados.length}pontos.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// =======================================================
// ALERTAS (WEB AUDIO & NOTIFICAÇÕES)
// =======================================================
let notificacoesAtivas = localStorage.getItem('grow_alertas_notif') === 'true';
let ultimoDisparoAlerta = {
    tempCritica: 0,
    sensorOffline: 0,
    placaOffline: 0
};

let audioDesbloqueado = false;
function desbloquearAudioGesto() {
    audioDesbloqueado = true;
    if (window._growAudioCtx && window._growAudioCtx.state === 'suspended') {
        window._growAudioCtx.resume().catch(() => {});
    }
}
window.addEventListener('pointerdown', desbloquearAudioGesto, { once: true, passive: true });
window.addEventListener('keydown', desbloquearAudioGesto, { once: true, passive: true });

function tocarBipeAlerta(tipo = 'alerta', forcar = false) {
    if (!forcar && (!notificacoesAtivas || !audioDesbloqueado)) return;
    try {
        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtxClass) return;
        if (!window._growAudioCtx || window._growAudioCtx.state === 'closed') {
            window._growAudioCtx = new AudioCtxClass();
        }
        const audioCtx = window._growAudioCtx;
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (tipo === 'critico') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(880, audioCtx.currentTime);
            osc.frequency.setValueAtTime(440, audioCtx.currentTime + 0.15);
            osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.3);
            gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.55);
        } else {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(659.25, audioCtx.currentTime);
            osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.14, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.4);
        }
    } catch (e) {
        console.warn('Áudio não disponível:', e);
    }
}

function dispararAlerta(chave, titulo, corpo, tipo = 'alerta') {
    const agora = Date.now();
    if (agora - (ultimoDisparoAlerta[chave] || 0) < 15 * 60 * 1000) return;
    ultimoDisparoAlerta[chave] = agora;

    if (!notificacoesAtivas) return;
    tocarBipeAlerta(tipo);

    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            new Notification(titulo, { body: corpo, icon: 'icon.png' });
        } catch (e) {
            console.warn('Erro ao emitir Notification:', e);
        }
    }
}

function checarAlertasCriticos(ultimo, diffMinutos) {
    if (!ultimo) return;
    const ti = parseFloat(ultimo.temp_int);
    const fase = ultimo.fase || '';
    const faseLimpa = fase.replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
    const emCultivo = faseLimpa === 'Pinagem' || faseLimpa === 'Frutificacao';

    if (emCultivo) {
        const cId = faseLimpa === 'Frutificacao' ? '2' : '1';
        const cfgAtiva = (typeof configClima !== 'undefined' && configClima[cId]) ? configClima[cId] : null;
        const limiteTempAlerta = (cfgAtiva && Number.isFinite(parseFloat(cfgAtiva.tX))) ? (parseFloat(cfgAtiva.tX) + 0.5) : 29.5;
        if (Number.isFinite(ti) && ti >= limiteTempAlerta) {
            dispararAlerta('tempCritica', 'Alerta térmico', `Temperatura interna atingiu ${ti.toFixed(1)}°C.`, 'critico');
        }
    }
    if (fase.includes('SHT30 OFFLINE')) {
        dispararAlerta('sensorOffline', 'Falha no sensor interno', 'Sensor interno (SHT30) sem leitura.', 'alerta');
    } else if (fase.includes('DHT OFFLINE')) {
        dispararAlerta('sensorOffline', 'Falha no sensor externo', 'Sensor externo (sala / DHT11) sem leitura.', 'alerta');
    }
    if (diffMinutos >= 10) {
        dispararAlerta('placaOffline', 'Placa desconectada', `Sem telemetria há ${diffMinutos} minutos.`, 'alerta');
    }
}

function atualizarBtnNotificacoes() {
    const btn = document.getElementById('btnNotificacoes');
    const txt = document.getElementById('txtNotif');
    const mobBtn = document.getElementById('mobBtnNotif');
    const mobTxt = document.getElementById('mobTxtNotif');
    const ativo = notificacoesAtivas && 'Notification' in window && Notification.permission === 'granted';

    if (btn) {
        btn.className = ativo
            ? 'hidden sm:flex px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 items-center gap-1.5 transition'
            : 'hidden sm:flex px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 text-slate-400 hover:text-white items-center gap-1.5 transition';
        if (txt) txt.textContent = ativo ? 'Alertas ON' : 'Alertas';
    }
    if (mobBtn) {
        mobBtn.className = ativo
            ? 'flex flex-col items-center justify-center py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 font-bold text-[10px] gap-0.5 transition active:scale-95'
            : 'flex flex-col items-center justify-center py-1.5 rounded-xl text-slate-400 hover:text-white font-semibold text-[10px] gap-0.5 transition active:scale-95';
        if (mobTxt) mobTxt.textContent = ativo ? 'Alertas ON' : 'Alertas';
    }
}

function toggleNotificacoes() {
    if (!('Notification' in window)) {
        if (typeof mostrarToast === 'function') mostrarToast('Este navegador não suporta notificações.', 'warn');
        return;
    }
    if (!notificacoesAtivas) {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                notificacoesAtivas = true;
                localStorage.setItem('grow_alertas_notif', 'true');
                atualizarBtnNotificacoes();
                tocarBipeAlerta('alerta', true);
                if (typeof mostrarToast === 'function') mostrarToast('Alertas e bipes ativados.', 'ok');
            } else {
                if (typeof mostrarToast === 'function') mostrarToast('Permissão de notificação negada.', 'warn');
            }
        });
    } else {
        notificacoesAtivas = false;
        localStorage.setItem('grow_alertas_notif', 'false');
        atualizarBtnNotificacoes();
        if (typeof mostrarToast === 'function') mostrarToast('Alertas desativados.', 'info');
    }
}
