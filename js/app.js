// ========================================================
// APLICAÇÃO PRINCIPAL: SINCRONIZAÇÃO EM TEMPO REAL & KPIs
// ========================================================
const APP_VERSION = '2.2.5';
const _splashStartTs = Date.now();
let _splashFechado = false;

function fecharSplashInicial(textoFinal = null) {
    if (_splashFechado) return;
    _splashFechado = true;
    const splash = document.getElementById('growSplash');
    if (!splash) return;
    const sub = document.getElementById('splashStatusText');
    if (textoFinal && sub) sub.textContent = textoFinal;
    const espera = Math.max(0, 380 - (Date.now() - _splashStartTs));
    setTimeout(() => {
        splash.classList.add('splash-out');
        setTimeout(() => splash.remove(), 450);
    }, espera);
}
setTimeout(() => fecharSplashInicial(), 2600);

function animarMudancaKpi(id, novoTexto) {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.textContent !== novoTexto) {
        const tinhaValor = el.textContent && el.textContent !== '--' && el.textContent !== '-- °C' && el.textContent !== '-- %';
        el.textContent = novoTexto;
        if (tinhaValor) {
            el.classList.remove('kpi-flash');
            void el.offsetWidth;
            el.classList.add('kpi-flash');
        }
    }
}

function atualizarIdadeTelemetria() {
    const registro = window.ultimoRegistroRecebido;
    const texto = document.getElementById('valUltimaAtt');
    if (!texto || !registro) return;
    const ts = Number(registro.unix_ts) * 1000;
    if (!Number.isFinite(ts) || ts <= 0) {
        texto.textContent = 'Horário indisponível';
        return;
    }
    const idade = Math.floor((Date.now() - ts) / 1000);
    if (idade < -60) {
        texto.textContent = 'Horário divergente';
        return;
    }
    if (idade > 180) {
        const status = document.getElementById('statusText');
        const ponto = document.getElementById('dotColor');
        if (status && status.textContent === 'Online') {
            status.textContent = 'Desatualizado';
            status.className = 'text-rose-400 font-semibold';
            if (ponto) ponto.className = 'w-2 h-2 rounded-full bg-rose-500 pulse-dot';
        }
    }
    const minutos = Math.floor(Math.max(0, idade) / 60);
    texto.textContent = minutos < 1 ? 'há < 1 min' : `há ${minutos} min`;
    texto.classList.toggle('text-rose-400', minutos > 3);
}

setInterval(atualizarIdadeTelemetria, 15000);

let ultimaConsultaPainel = 0;

async function carregarDados(limit, forcarCompleto = false) {
    const consultaAtual = ++ultimaConsultaPainel;
    const btnRef = forcarCompleto ? document.getElementById('btnRefreshHeader') : null;
    if (btnRef) btnRef.classList.add('is-refreshing');
    try {
        const agoraReq = Date.now();
        const temHistorico = Array.isArray(window.dadosTelemetriaAtuais) && window.dadosTelemetriaAtuais.length > 5;
        const intervaloFullMs = limit > 1440 ? 300000 : 45000;
        const precisaCompleto = forcarCompleto || !temHistorico || (agoraReq - (window.ultimoFetchCompletoTs || 0) >= intervaloFullMs);
        const limitFetch = precisaCompleto ? limit : 1;

        const isPendenteFw = (Date.now() - luzPendenteTempo < 25000) || (Date.now() - umidPendenteTempo < 25000) || (Date.now() - ventoPendenteTempo < 25000) || (Date.now() - exaustPendenteTempo < 25000) || (Date.now() - arPendenteTempo < 25000) || (Date.now() - fasePendenteTempo < 25000);
        const precisaFw = forcarCompleto || isPendenteFw || !window.vFirmware || (agoraReq - ultimoFetchFwTs >= 30000);

        const promises = [fetchComTimeout(`api/index.php?limit=${limitFetch}&nocache=${agoraReq}`, {}, 8000)];
        if (precisaFw) promises.push(fetchComTimeout(`api/fw.php?nocache=${agoraReq}`, {}, 4000).catch(() => null));

        const [resDados, resFw] = await Promise.all(promises);
        if (consultaAtual !== ultimaConsultaPainel) return;
        if (!resDados.ok) throw new Error('HTTP telemetria: ' + resDados.status);

        if (resFw && resFw.ok) {
            const fwData = await resFw.json().catch(() => ({}));
            if (consultaAtual !== ultimaConsultaPainel) return;
            ultimoFetchFwTs = agoraReq;
            window.fwPlaca = fwData.placa || '0';
            window.fwNuvem = fwData.nuvem || '0';
            window.fwError = fwData.error || '0';
            window.vFirmware = fwData.vFirmware || '';
            window.vFirmwareNuvem = fwData.vFirmwareNuvem || '--';
            window.boardModel = fwData.board || 'ESP32-C3';
            window.canRollback = fwData.canRollback || 0;
            if (fwData.modoLuz !== undefined) window.modoLuzNuvem = parseInt(fwData.modoLuz, 10);
            if (fwData.modoUmid !== undefined) window.modoUmidNuvem = parseInt(fwData.modoUmid, 10);
            if (fwData.modoVento !== undefined) window.modoVentoNuvem = parseInt(fwData.modoVento, 10);
            if (fwData.modoExaust !== undefined) window.modoExaustNuvem = parseInt(fwData.modoExaust, 10);
            if (fwData.modoAr !== undefined) window.modoArNuvem = parseInt(fwData.modoAr, 10);

            const txtVer = document.getElementById('txtGitHash');
            if (txtVer) {
                const fwPart = window.vFirmware ? ` · FW ${window.vFirmware}` : '';
                const hashPart = (fwData.gitHash && fwData.gitHash !== 'Desconhecido') ? ` (${fwData.gitHash})` : '';
                txtVer.textContent = `v${APP_VERSION}${fwPart}${hashPart}`;
            }
            atualizarDadosViewConfig();
        }

        const rawData = await resDados.json();
        if (consultaAtual !== ultimaConsultaPainel) return;
        if (!Array.isArray(rawData)) throw new Error('Formato inesperado da telemetria');

        if (rawData.length === 0) {
            document.getElementById('statusText').textContent = 'Sem dados';
            document.getElementById('dotColor').className = 'w-2 h-2 rounded-full bg-amber-500 pulse-dot';
            fecharSplashInicial();
            return;
        }

        let data = rawData;
        if (precisaCompleto) {
            window.ultimoFetchCompletoTs = agoraReq;
        } else if (temHistorico) {
            const novoPonto = rawData[rawData.length - 1];
            const hist = window.dadosTelemetriaAtuais.slice();
            const ultHist = hist[hist.length - 1];
            const minNovo = (novoPonto.timestamp || '').slice(0, 16);
            const minUlt = (ultHist.timestamp || '').slice(0, 16);
            if (minNovo && minNovo === minUlt) hist[hist.length - 1] = novoPonto;
            else {
                hist.push(novoPonto);
                if (hist.length > limit) hist.shift();
            }
            data = hist;
        }

        const ultimo = data[data.length - 1];
        const tsAbsoluto = ultimo.unix_ts ? (ultimo.unix_ts * 1000) : new Date(ultimo.timestamp.replace(' ', 'T')).getTime();
        const diffMinutos = Math.max(0, Math.round((Date.now() - tsAbsoluto) / 60000));

        const logoBtn = document.getElementById('headerLogoBtn');
        if (Number.isFinite(tsAbsoluto) && tsAbsoluto <= Date.now() + 60000 && diffMinutos <= 3) {
            document.getElementById('statusText').textContent = 'Online';
            document.getElementById('statusText').className = 'text-emerald-300 font-semibold';
            document.getElementById('dotColor').className = 'w-2 h-2 rounded-full bg-emerald-400';
            if (logoBtn) logoBtn.classList.add('logo-online');
        } else {
            document.getElementById('statusText').textContent = `Offline (${diffMinutos}m)`;
            document.getElementById('statusText').className = 'text-rose-400 font-semibold';
            document.getElementById('dotColor').className = 'w-2 h-2 rounded-full bg-rose-500 pulse-dot';
            if (logoBtn) logoBtn.classList.remove('logo-online');
        }

        // --- KPI CARDS ---
        const ti = parseFloat(ultimo.temp_int);
        const ui = parseFloat(ultimo.hum_int);
        const te = parseFloat(ultimo.temp_ext);
        const ue = parseFloat(ultimo.hum_ext);
        const offsetTe = Number.isFinite(window.tempExtOffset) ? window.tempExtOffset : -0.2;
        const teCorrigida = Number.isFinite(te) ? te + offsetTe : NaN;

        animarMudancaKpi('valTi', Number.isFinite(ti) ? `${ti.toFixed(1)} °C` : '-- °C');
        animarMudancaKpi('valUi', Number.isFinite(ui) ? `${ui.toFixed(1)} %` : '-- %');
        animarMudancaKpi('valTe', Number.isFinite(teCorrigida) ? `${teCorrigida.toFixed(1)} °C` : '-- °C');
        fecharSplashInicial('Estufa conectada!');
        const cardTe = document.getElementById('cardTe');
        if (cardTe) {
            cardTe.title = Number.isFinite(te)
                ? `Bruto: ${te.toFixed(1)} °C · Offset aplicado: ${offsetTe >= 0 ? '+' : ''}${offsetTe.toFixed(1)} °C`
                : 'Sensor externo sem leitura';
        }
        document.getElementById('valUe').textContent = Number.isFinite(ue) ? `Umidade sala: ${ue.toFixed(0)}%` : 'Umidade sala: --';

        // Ponto de Orvalho no card de Umidade (e VPD discreto no tooltip)
        const elPo = document.getElementById('valPontoOrvalho');
        if (elPo) {
            const po = calcularPontoOrvalho(ti, ui);
            elPo.textContent = po !== null ? `Orvalho ${po.toFixed(1)}°C` : 'Orvalho --';
        }
        const cardUi = document.getElementById('cardUi');
        const vpd = calcularVpd(ti, ui);
        if (cardUi) {
            cardUi.title = vpd !== null ? `VPD: ${vpd.toFixed(2)} kPa` : 'Aguardando leitura';
        }

        window.ultimoRegistroRecebido = ultimo;
        atualizarIdadeTelemetria();
        atualizarCoresDinamicas(ti, ui, Number.isFinite(teCorrigida) ? teCorrigida : te, ultimo.fase);
        checarAlertasCriticos(ultimo, diffMinutos);
        sincronizarOffsetExternoUi();

        const agoraTime = Date.now();
        if (fasePendenteAlvo && ultimo.fase === fasePendenteAlvo) {
            const fConfirmada = fasePendenteAlvo;
            fasePendenteTempo = 0;
            fasePendenteAlvo = null;
            finalizarToastPendente('fase', `Fase ${fConfirmada} confirmada pela placa!`, 'ok', 3200);
        }
        if (agoraTime - fasePendenteTempo > 25000) {
            if (fasePendenteAlvo && window.toastPendentes && window.toastPendentes.fase) {
                finalizarToastPendente('fase', 'Placa ainda não confirmou a troca de fase.', 'warn', 4500);
            }
            const fStr = ultimo.fase || '--';
            const elFase = document.getElementById('valFase');
            if (elFase) elFase.textContent = fStr;
            const cfgFaseBanner = document.getElementById('cfgFaseBanner');
            if (cfgFaseBanner) cfgFaseBanner.textContent = 'Fase: ' + fStr;
            const fLimpa = fStr.replace(' (DHT OFFLINE)', '').replace('ALERTA: SHT30 OFFLINE', 'Standby');
            atualizarBotoesFase(fLimpa, false);
            fasePendenteAlvo = null;
        }

        // Min/Max do período (mostra meta apenas em Pinagem/Frutificação)
        let minT = Infinity, maxT = -Infinity, minH = Infinity, maxH = -Infinity;
        data.forEach(d => {
            const t = parseFloat(d.temp_int); const h = parseFloat(d.hum_int);
            if (t > -40 && t < 60) { if (t < minT) minT = t; if (t > maxT) maxT = t; }
            if (h > 0 && h <= 100) { if (h < minH) minH = h; if (h > maxH) maxH = h; }
        });
        const fStrAt = ultimo.fase || '';
        let metaTxt = '';
        if (fStrAt.includes('Pinagem') && configClima['1']) metaTxt = ` · Meta ≤ ${Number(configClima['1'].tX).toFixed(1)}°`;
        else if (fStrAt.includes('Frutifica') && configClima['2']) metaTxt = ` · Meta ≤ ${Number(configClima['2'].tX).toFixed(1)}°`;

        document.getElementById('minMaxTemp').textContent = `Mín ${minT === Infinity ? '--' : minT.toFixed(1)}° · Máx ${maxT === -Infinity ? '--' : maxT.toFixed(1)}°${metaTxt}`;
        document.getElementById('minMaxHum').textContent = `Mín ${minH === Infinity ? '--' : minH.toFixed(0)}% · Máx ${maxH === -Infinity ? '--' : maxH.toFixed(0)}%`;

        // Sincronização dos 5 relés (Luz, Umid, Vento, Exaust, Ar)
        const sincronizarModo = (pendTempo, modoNuvem, campoJson, setState, onSync) => {
            if (pendTempo === 0 || agoraTime - pendTempo > 20000) {
                if (modoNuvem !== undefined && Number.isFinite(modoNuvem)) setState(modoNuvem);
                else if (ultimo[campoJson] !== undefined) {
                    const mv = parseInt(ultimo[campoJson], 10);
                    if (Number.isFinite(mv)) setState(mv);
                }
                if (onSync) onSync();
            }
        };
        sincronizarModo(luzPendenteTempo, window.modoLuzNuvem, 'modo_luz', v => { luzState = v; }, () => atualizarBotoesLuz(luzState));
        sincronizarModo(umidPendenteTempo, window.modoUmidNuvem, 'modo_umid', v => { umidState = v; });
        sincronizarModo(ventoPendenteTempo, window.modoVentoNuvem, 'modo_vento', v => { ventoState = v; });
        sincronizarModo(exaustPendenteTempo, window.modoExaustNuvem, 'modo_exaust', v => { exaustState = v; });
        sincronizarModo(arPendenteTempo, window.modoArNuvem, 'modo_ar', v => { arState = v; }, () => atualizarBotoesAr(arState));

        const confirmarPendente = (chave, nome, pendTempo, modo, modoNuvem, limpar, onOk) => {
            if (pendTempo <= 0) return;
            if (Number.isFinite(modoNuvem) && modoNuvem === modo) {
                limpar();
                if (onOk) onOk();
                const lbl = modo === 1 ? 'MANUAL ON' : (modo === 2 ? 'MANUAL OFF' : 'AUTO');
                finalizarToastPendente(chave, `${nome}: ${lbl} confirmado pela placa!`, 'ok', 3000);
            } else if (agoraTime - pendTempo > 20000 && window.toastPendentes && window.toastPendentes[chave]) {
                finalizarToastPendente(chave, `${nome}: placa ainda não confirmou.`, 'warn', 4500);
            }
        };
        confirmarPendente('luz', 'Luz', luzPendenteTempo, luzState, window.modoLuzNuvem, () => { luzPendenteTempo = 0; }, () => atualizarBotoesLuz(luzState));
        confirmarPendente('umid', 'Umidificador', umidPendenteTempo, umidState, window.modoUmidNuvem, () => { umidPendenteTempo = 0; });
        confirmarPendente('vento', 'Vento interno', ventoPendenteTempo, ventoState, window.modoVentoNuvem, () => { ventoPendenteTempo = 0; });
        confirmarPendente('exaust', 'Exaustor', exaustPendenteTempo, exaustState, window.modoExaustNuvem, () => { exaustPendenteTempo = 0; });
        confirmarPendente('ar', 'AC', arPendenteTempo, arState, window.modoArNuvem, () => { arPendenteTempo = 0; }, () => atualizarBotoesAr(arState));

        if (agoraTime - luzPendenteTempo > 20000 || luzPendenteTempo === 0) setRele('releLuz', 'releLuzStatus', parseInt(ultimo.rele_luz, 10));
        if (agoraTime - umidPendenteTempo > 20000 || umidPendenteTempo === 0) setRele('releUmid', 'releUmidStatus', parseInt(ultimo.rele_umid, 10));
        if (agoraTime - ventoPendenteTempo > 20000 || ventoPendenteTempo === 0) setRele('releVento', 'releVentoStatus', parseInt(ultimo.rele_vento, 10));
        if (agoraTime - exaustPendenteTempo > 20000 || exaustPendenteTempo === 0) setRele('releExaust', 'releExaustStatus', parseInt(ultimo.rele_exaust, 10));
        if (agoraTime - arPendenteTempo > 20000 || arPendenteTempo === 0) setRele('releAr', 'releArStatus', parseInt(ultimo.rele_ar || 0, 10));

        const setPendCls = (id, pend) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('rele-tile-pending', pend > 0 && (agoraTime - pend <= 20000));
        };
        setPendCls('releLuz', luzPendenteTempo);
        setPendCls('releUmid', umidPendenteTempo);
        setPendCls('releVento', ventoPendenteTempo);
        setPendCls('releExaust', exaustPendenteTempo);
        setPendCls('releAr', arPendenteTempo);

        atualizarStatusProtocolos(ultimo);
        window.ultimoRegistroRecebido = ultimo;
        window.dadosTelemetriaAtuais = data;
        atualizarTimersProtocolo();

        if (window._cfgHashRef !== configClima) {
            window._cfgHashRef = configClima;
            window._cfgHashStr = configClima ? JSON.stringify(configClima) : '';
        }
        const cfgHash = window._cfgHashStr || '';
        const chaveDados = `${ultimo.id}_${ultimo.timestamp}_${ultimo.fase}_${ultimo.rele_luz}_${ultimo.rele_umid}_${ultimo.rele_vento}_${ultimo.rele_exaust}_${ultimo.rele_ar}_${data.length}_${limit}_${arState}_${luzState}_${umidState}_${ventoState}_${exaustState}_${cfgHash}`;
        if (window.ultimoCacheGrafico === chaveDados) return;

        calcularTempoReles(data);

        const porIntervalo = new Map();
        const passoMin = (limit > 1440) ? 5 : 1;
        const passoMs = passoMin * 60000;

        data.forEach((d, idx) => {
            const ts = d.unix_ts ? d.unix_ts * 1000 : new Date(d.timestamp.replace(' ', 'T')).getTime();
            const blocoChave = Math.floor(ts / passoMs) * passoMs;
            const prev = porIntervalo.get(blocoChave);
            if (!prev || idx === data.length - 1 || passoMin === 1) {
                porIntervalo.set(blocoChave, { ...d, unix_ts_min: blocoChave });
            } else {
                porIntervalo.set(blocoChave, {
                    ...d,
                    unix_ts_min: blocoChave,
                    rele_luz: (parseInt(prev.rele_luz, 10) === 1 || parseInt(d.rele_luz, 10) === 1) ? 1 : 0,
                    rele_umid: (parseInt(prev.rele_umid, 10) === 1 || parseInt(d.rele_umid, 10) === 1) ? 1 : 0,
                    rele_vento: (parseInt(prev.rele_vento, 10) === 1 || parseInt(d.rele_vento, 10) === 1) ? 1 : 0,
                    rele_exaust: (parseInt(prev.rele_exaust, 10) === 1 || parseInt(d.rele_exaust, 10) === 1) ? 1 : 0,
                    rele_ar: (parseInt(prev.rele_ar, 10) === 1 || parseInt(d.rele_ar, 10) === 1) ? 1 : 0
                });
            }
        });
        const amostras = Array.from(porIntervalo.values());

        const dTempInt = [], dTempExt = [], dTempProj = [], dTempExtProj = [];
        const dHumInt = [], dHumExt = [], dHumIntProj = [], dHumExtProj = [];
        const dLuz = [], dUmid = [], dVento = [], dExaust = [], dAr = [];
        let lastTi = null, lastTe = null, lastHi = null, lastHe = null;

        amostras.forEach(d => {
            const ts = d.unix_ts_min || (d.unix_ts ? d.unix_ts * 1000 : new Date(d.timestamp.replace(' ', 'T')).getTime());
            const tI = parseFloat(d.temp_int);
            const tE = parseFloat(d.temp_ext);
            const hI = parseFloat(d.hum_int);
            const hE = parseFloat(d.hum_ext);

            if (tI > -40 && tI < 60) lastTi = tI;
            if (tE > -40 && tE < 60) lastTe = tE + offsetTe;
            if (hI > 0 && hI <= 100) lastHi = hI;
            if (hE > 0 && hE <= 100) lastHe = hE;

            dTempInt.push({ x: ts, y: lastTi });
            dTempExt.push({ x: ts, y: lastTe });
            dTempProj.push({ x: ts, y: null });
            dTempExtProj.push({ x: ts, y: null });
            dHumInt.push({ x: ts, y: (hI > 0 && hI <= 100) ? hI : null });
            dHumExt.push({ x: ts, y: (hE > 0 && hE <= 100) ? hE : null });
            dHumIntProj.push({ x: ts, y: null });
            dHumExtProj.push({ x: ts, y: null });

            dLuz.push({ x: ts, y: parseInt(d.rele_luz, 10) === 1 ? [2.65, 3.35] : null });
            dUmid.push({ x: ts, y: parseInt(d.rele_umid, 10) === 1 ? [1.65, 2.35] : null });
            dVento.push({ x: ts, y: parseInt(d.rele_vento, 10) === 1 ? [0.65, 1.35] : null });
            dExaust.push({ x: ts, y: parseInt(d.rele_exaust, 10) === 1 ? [-0.35, 0.35] : null });
            dAr.push({ x: ts, y: parseInt(d.rele_ar, 10) === 1 ? [3.65, 4.35] : null });
        });

        const proj = calcularProjecaoTermica({
            data, amostras, passoMin, passoMs,
            dTempInt, dTempExt, dTempProj, dTempExtProj,
            dHumInt, dHumExt, dHumIntProj, dHumExtProj,
            dLuz, dUmid, dVento, dExaust, dAr,
            lastTi, lastTe, lastHi, lastHe
        });

        if (chartUmid && chartTemp && chartReles) {
            atualizarTensaoGraficos(limit);
            chartTemp.data.datasets[0].data = dTempInt;
            chartTemp.data.datasets[1].data = dTempExt;
            chartTemp.data.datasets[2].data = dTempProj;
            chartTemp.data.datasets[3].data = dTempExtProj;
            chartUmid.data.datasets[0].data = dHumInt;
            chartUmid.data.datasets[1].data = dHumExt;
            chartUmid.data.datasets[2].data = dHumIntProj;
            chartUmid.data.datasets[3].data = dHumExtProj;
            const rawReles = [dLuz, dUmid, dVento, dExaust, dAr];
            chartReles.$blocos = compilarBlocosReles(rawReles, passoMs);
            const lineReles = prepararSeriesRelesLine(rawReles);
            chartReles.data.datasets[0].data = lineReles[0];
            chartReles.data.datasets[1].data = lineReles[1];
            chartReles.data.datasets[2].data = lineReles[2];
            chartReles.data.datasets[3].data = lineReles[3];
            chartReles.data.datasets[4].data = lineReles[4];

            const tsPrimeiro = data[0].unix_ts ? (data[0].unix_ts * 1000) : new Date(data[0].timestamp.replace(' ', 'T')).getTime();
            [chartTemp, chartUmid, chartReles].forEach(c => {
                if (c.options.plugins.zoom.limits) {
                    c.options.plugins.zoom.limits.x.min = tsPrimeiro - 3600000;
                    c.options.plugins.zoom.limits.x.max = proj.tEnd + 3600000;
                }
            });

            if (!zoomManualUsuario && limit === 1440) {
                aplicarZoom3Horas();
            } else {
                chartTemp.update('none');
                chartUmid.update('none');
                chartReles.update('none');
            }
            if (lastHoverIdx >= 0 && isTouchDevice()) atualizarInspetorGrafico(lastHoverIdx);
            window.ultimoCacheGrafico = chaveDados;
        }
    } catch (err) {
        if (consultaAtual !== ultimaConsultaPainel) return;
        console.error('Erro ao carregar dados:', err);
        document.getElementById('statusText').textContent = 'Erro';
        document.getElementById('dotColor').className = 'w-2 h-2 rounded-full bg-rose-500 pulse-dot';
        fecharSplashInicial();
    } finally {
        if (btnRef) btnRef.classList.remove('is-refreshing');
    }
}

async function loopDados(forceDelay = null) {
    const myGen = ++loopGen;
    if (loopTimeout) { clearTimeout(loopTimeout); loopTimeout = null; }
    await carregarDados(limitAtual);
    if (myGen !== loopGen) return;
    const isPendente = (Date.now() - luzPendenteTempo < 25000) || (Date.now() - umidPendenteTempo < 25000) || (Date.now() - ventoPendenteTempo < 25000) || (Date.now() - exaustPendenteTempo < 25000) || (Date.now() - arPendenteTempo < 25000) || (Date.now() - fasePendenteTempo < 25000);
    const delay = forceDelay || (isPendente ? 1200 : (document.hidden ? 30000 : 3000));
    if (loopTimeout) clearTimeout(loopTimeout);
    loopTimeout = setTimeout(() => loopDados(), delay);
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        buscarClimaLocal();
        loopDados(100);
    }
});

function initBgNetwork() {
    const canvas = document.getElementById('bgNetworkCanvas');
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1, nodes = [], rafId = null, lastFrameTs = 0;
    const mouse = { x: -9999, y: -9999, ativo: false };

    const redimensionar = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const qtd = w < 640 ? 20 : (w < 1100 ? 30 : 40);
        if (nodes.length !== qtd) {
            nodes = Array.from({ length: qtd }, (_, i) => ({
                x: Math.random() * w,
                y: Math.random() * h,
                vx: (Math.random() - 0.5) * 0.45,
                vy: (Math.random() - 0.5) * 0.45,
                r: 1.2 + Math.random() * 1.4,
                ciano: i % 3 === 0
            }));
        }
    };

    const desenhar = (ts) => {
        if (document.hidden) { rafId = null; return; }
        if ((window.isChartInteracting && window.isChartInteracting()) || (ts - lastFrameTs < 32)) {
            rafId = requestAnimationFrame(desenhar);
            return;
        }
        lastFrameTs = ts;
        ctx.clearRect(0, 0, w, h);
        const maxDist = w < 640 ? 115 : 140;
        const maxDistSq = maxDist * maxDist;
        const mouseDist = 155;
        const mouseDistSq = mouseDist * mouseDist;

        for (let i = 0; i < nodes.length; i++) {
            const p = nodes[i];
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0 || p.x > w) p.vx *= -1;
            if (p.y < 0 || p.y > h) p.vy *= -1;
            p.x = Math.max(0, Math.min(w, p.x));
            p.y = Math.max(0, Math.min(h, p.y));

            // Reação suave ao cursor: repele levemente sem bagunçar o fundo
            if (mouse.ativo) {
                const dx = p.x - mouse.x;
                const dy = p.y - mouse.y;
                const d2 = dx * dx + dy * dy;
                if (d2 > 1 && d2 < mouseDistSq) {
                    const d = Math.sqrt(d2);
                    const f = (1 - d / mouseDist) * 0.55;
                    p.x += (dx / d) * f;
                    p.y += (dy / d) * f;
                    const alphaM = (1 - d / mouseDist) * 0.28;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(mouse.x, mouse.y);
                    ctx.strokeStyle = `rgba(34, 211, 238, ${alphaM.toFixed(3)})`;
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            }
        }

        for (let i = 0; i < nodes.length; i++) {
            const a = nodes[i];
            for (let j = i + 1; j < nodes.length; j++) {
                const b = nodes[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const d2 = dx * dx + dy * dy;
                if (d2 < maxDistSq) {
                    const alpha = (1 - Math.sqrt(d2) / maxDist) * 0.16;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.strokeStyle = (a.ciano || b.ciano)
                        ? `rgba(34, 211, 238, ${alpha.toFixed(3)})`
                        : `rgba(16, 185, 129, ${alpha.toFixed(3)})`;
                    ctx.lineWidth = 0.7;
                    ctx.stroke();
                }
            }
        }

        for (let i = 0; i < nodes.length; i++) {
            const p = nodes[i];
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.ciano ? 'rgba(34, 211, 238, 0.36)' : 'rgba(16, 185, 129, 0.34)';
            ctx.fill();
        }
        rafId = requestAnimationFrame(desenhar);
    };

    const iniciar = () => { if (!rafId && !document.hidden) rafId = requestAnimationFrame(desenhar); };
    redimensionar();
    iniciar();

    window.addEventListener('resize', redimensionar, { passive: true });
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.ativo = true;
    }, { passive: true });
    window.addEventListener('pointerleave', () => { mouse.ativo = false; }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) iniciar(); });
}

window.onload = () => {
    initBgNetwork();
    atualizarBtnNotificacoes();
    setInterval(atualizarTimersProtocolo, 1000);

    window.addEventListener('popstate', () => {
        navegarView(window.location.hash.includes('config') ? 'config' : 'dashboard');
    });
    if (window.location.hash.includes('config')) navegarView('config');

    buscarClimaLocal();
    setInterval(() => buscarClimaLocal(), 30 * 60 * 1000);

    fetchConfigClima().then(() => {
        initCharts();
        loopDados();
        ['canvasUmid', 'canvasTemp', 'canvasReles'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('dblclick', toggleZoomRange);
        });
    });
};
