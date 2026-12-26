// ========================================================
// MOTOR DE GRÁFICOS (CHART.JS, PALETA SEMÂNTICA, ZOOM & INSPETOR)
// ========================================================
let zoomAtivo3h = true;
let zoomAtivoFuturo = false;
let zoomManualUsuario = false;

function aplicarZoom3Horas() {
    if (!chartUmid || !chartTemp || !chartReles) return;
    let tsAgora = window.tsUltimoDadoReal;
    if (!tsAgora) {
        const ds = chartTemp.data.datasets;
        if (ds && ds[0] && ds[0].data && ds[0].data.length > 0) {
            for (let i = ds[0].data.length - 1; i >= 0; i--) {
                if (ds[0].data[i].y !== null) {
                    tsAgora = ds[0].data[i].x;
                    break;
                }
            }
        }
    }
    if (!tsAgora) tsAgora = Date.now();

    const janelaMs = 3 * 3600 * 1000;
    const minTs = tsAgora - janelaMs;
    const maxTs = tsAgora + janelaMs;

    [chartUmid, chartTemp, chartReles].forEach(c => {
        if (c) {
            c.options.scales.x.min = minTs;
            c.options.scales.x.max = maxTs;
            if (typeof c.zoomScale === 'function') c.zoomScale('x', { min: minTs, max: maxTs }, 'none');
            c.update('none');
        }
    });
    zoomAtivo3h = true;
    zoomAtivoFuturo = false;
    atualizarTextoBtnZoom();
}

function aplicarZoomRestoDoDia() {
    if (!chartUmid || !chartTemp || !chartReles) return;
    const tsAgora = window.tsUltimoDadoReal || Date.now();
    const minTs = tsAgora - (1 * 3600 * 1000);
    const maxTs = tsAgora + (10 * 3600 * 1000);

    [chartUmid, chartTemp, chartReles].forEach(c => {
        if (c) {
            c.options.scales.x.min = minTs;
            c.options.scales.x.max = maxTs;
            if (typeof c.zoomScale === 'function') c.zoomScale('x', { min: minTs, max: maxTs }, 'none');
            c.update('none');
        }
    });
    zoomAtivo3h = false;
    zoomAtivoFuturo = true;
    zoomManualUsuario = true;
    atualizarTextoBtnZoom();
}

function resetarZoom() {
    [chartUmid, chartTemp, chartReles].forEach(c => {
        if (c) {
            delete c.options.scales.x.min;
            delete c.options.scales.x.max;
            if (typeof c.resetZoom === 'function') c.resetZoom('none');
            c.update('none');
        }
    });
    zoomAtivo3h = false;
    zoomAtivoFuturo = false;
    atualizarTextoBtnZoom();
}

function toggleZoomRange() {
    if (zoomAtivo3h) {
        resetarZoom();
        zoomManualUsuario = true;
    } else {
        zoomManualUsuario = false;
        aplicarZoom3Horas();
    }
}

function atualizarTextoBtnZoom() {
    const btn3h = document.getElementById('btnRange3h');
    const btnFut = document.getElementById('btnZoomFuturo');
    const btnFull = document.getElementById('btnResetZoom');
    const btn7d = document.getElementById('btnRange7d');

    if (btn3h) btn3h.classList.toggle('active', limitAtual === 1440 && zoomAtivo3h);
    if (btnFut) btnFut.classList.toggle('active', zoomAtivoFuturo);
    if (btnFull) btnFull.classList.toggle('active', limitAtual === 1440 && !zoomAtivo3h && !zoomAtivoFuturo);
    if (btn7d) btn7d.classList.toggle('active', limitAtual === 10080);
}

// MOTOR METEOROLÓGICO OPEN-METEO (Campo Grande - MS) com cache de 30min
const METEO_CACHE_KEY = 'grow_meteo_cache_v1';
const METEO_COORDS = { lat: -20.478, lon: -54.582, nome: 'Campo Grande' };
window.climaLocalData = null;

function calcularTempoReles(data) {
    const ids = [
        ['rele_luz', 'tempoLuz', 'ciclosLuz'],
        ['rele_umid', 'tempoUmid', 'ciclosUmid'],
        ['rele_vento', 'tempoVento', 'ciclosVento'],
        ['rele_exaust', 'tempoExaust', 'ciclosExaust'],
        ['rele_ar', 'tempoAr', 'ciclosAr']
    ];
    const elContainer = document.getElementById('containerFiltroReles');
    const avisoCobertura = document.getElementById('avisoCoberturaReles');

    if (limitAtual === 10080) {
        if (avisoCobertura) avisoCobertura.hidden = true;
        ids.forEach(([, tId, cId]) => {
            const elT = document.getElementById(tId);
            const elC = document.getElementById(cId);
            if (elT) elT.textContent = '';
            if (elC) elC.textContent = '';
        });
        if (elContainer) elContainer.classList.add('hidden');
        return;
    }

    if (elContainer) elContainer.classList.remove('hidden');
    if (!data || data.length === 0) return;

    const resumo = resumirTelemetria(data);
    if (avisoCobertura) {
        avisoCobertura.hidden = !resumo.incompleto;
        avisoCobertura.textContent = resumo.incompleto
            ? `Parcial · ${Math.round(resumo.cobertura / 60)} min cobertos` : '';
    }
    if (elContainer) {
        elContainer.title = resumo.incompleto
            ? `Estimativa com lacunas. Cobertura observada: ${Math.round(resumo.cobertura / 60)} min.`
            : 'Estimativa entre amostras (limite de 90 s por intervalo).';
    }

    const formatarTempo = (seg) => {
        if (seg <= 0) return '0 min';
        const m = Math.round(seg / 60);
        const h = Math.floor(m / 60);
        const mRest = m % 60;
        return h > 0 ? `${h}h ${String(mRest).padStart(2, '0')}m` : `${mRest} min`;
    };

    ids.forEach(([campo, tId, cId]) => {
        const elT = document.getElementById(tId);
        const elC = document.getElementById(cId);
        const seg = resumo.segundos[campo] || 0;
        const cnt = (resumo.ciclos && resumo.ciclos[campo]) || 0;
        if (elT) elT.textContent = formatarTempo(seg);
        if (elC) {
            if (cnt > 0 && campo === 'rele_ar') {
                const med = Math.round((seg / cnt) / 60);
                elC.textContent = `${cnt}x · méd. ${med}m`;
            } else {
                elC.textContent = cnt > 0 ? `${cnt}x` : '—';
            }
        }
    });
}

function toggleDatasetReles(index, elId) {
    if (!chartReles) return;
    const isVisible = chartReles.isDatasetVisible(index);
    chartReles.setDatasetVisibility(index, !isVisible);
    chartReles.update();
    const el = document.getElementById(elId);
    if (el) el.classList.toggle('lane-card-off', isVisible);
}

let isSyncingZoom = false;
let syncZoomTimer = null;
let pendingZoomSource = null;
let lastSyncZoomAt = 0;
let chartPanning = false;

function syncZoom(sourceChart) {
    if (isSyncingZoom) return;
    pendingZoomSource = sourceChart;
    zoomManualUsuario = true;
    zoomAtivo3h = false;
    zoomAtivoFuturo = false;
    atualizarTextoBtnZoom();
    if (syncZoomTimer) return;
    const waitMs = Math.max(0, 40 - (performance.now() - lastSyncZoomAt));
    syncZoomTimer = setTimeout(() => {
        syncZoomTimer = null;
        const source = pendingZoomSource;
        pendingZoomSource = null;
        if (!source || !source.scales.x) return;
        const min = source.scales.x.min;
        const max = source.scales.x.max;
        lastSyncZoomAt = performance.now();
        isSyncingZoom = true;
        try {
            [chartUmid, chartTemp, chartReles].forEach(c => {
                if (c && c !== source) {
                    if (typeof c.zoomScale === 'function') c.zoomScale('x', { min, max }, 'none');
                    else {
                        c.options.scales.x.min = min;
                        c.options.scales.x.max = max;
                        c.update('none');
                    }
                }
            });
        } finally {
            isSyncingZoom = false;
        }
        if (pendingZoomSource) syncZoom(pendingZoomSource);
    }, waitMs);
}

const crosshairPlugin = {
    id: 'crosshair',
    afterDraw: chart => {
        const activeEls = (chart.getActiveElements && chart.getActiveElements().length)
            ? chart.getActiveElements()
            : chart.tooltip?._active;
        if (activeEls && activeEls.length) {
            const x = activeEls[0].element.x;
            const yAxis = chart.scales[Object.keys(chart.scales).find(k => k !== 'x')];
            if (!yAxis) return;
            const ctx = chart.ctx;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x, yAxis.top);
            ctx.lineTo(x, yAxis.bottom);
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
            ctx.setLineDash([4, 4]);
            ctx.stroke();
            ctx.restore();
        }
    }
};

// Sombra discreta separando o passado real da área de previsão futura
const agoraLinePlugin = {
    id: 'agoraLine',
    beforeDatasetsDraw: chart => {
        if (!window.tsUltimoDadoReal) return;
        const xAxis = chart.scales.x;
        const yAxis = chart.scales[Object.keys(chart.scales).find(k => k !== 'x')];
        if (!xAxis || !yAxis) return;
        const xPos = xAxis.getPixelForValue(window.tsUltimoDadoReal);
        if (xPos >= xAxis.right) return;
        const leftShade = Math.max(xAxis.left, xPos);
        const ctx = chart.ctx;
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.38)';
        ctx.fillRect(leftShade, yAxis.top, xAxis.right - leftShade, yAxis.bottom - yAxis.top);
        ctx.restore();
    },
    afterDraw: chart => {
        if (!window.tsUltimoDadoReal) return;
        const xAxis = chart.scales.x;
        const yAxis = chart.scales[Object.keys(chart.scales).find(k => k !== 'x')];
        if (!xAxis || !yAxis) return;
        const xPos = xAxis.getPixelForValue(window.tsUltimoDadoReal);
        if (xPos < xAxis.left || xPos > xAxis.right) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(xPos, yAxis.top);
        ctx.lineTo(xPos, yAxis.bottom);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.setLineDash([4, 3]);
        ctx.stroke();

        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('AGORA', xPos, yAxis.top + 3);
        ctx.restore();
    }
};

function encontrarIndicePorTimestamp(datasetData, targetX) {
    if (!Array.isArray(datasetData) || !datasetData.length || targetX == null) return -1;
    let lo = 0, hi = datasetData.length - 1;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (datasetData[mid].x < targetX) lo = mid + 1;
        else hi = mid;
    }
    if (lo > 0 && Math.abs(datasetData[lo - 1].x - targetX) < Math.abs(datasetData[lo].x - targetX)) {
        return lo - 1;
    }
    return lo;
}

let hoverRaf = null;
let lastHoverIdx = -1;

function atualizarInspetorGrafico(dataIndex) {
    const bar = document.getElementById('chartInspectorBar');
    if (!bar || dataIndex == null || dataIndex < 0 || !chartTemp || !chartUmid || !chartReles) return;

    const dsTemp = chartTemp.data.datasets;
    const dsUmid = chartUmid.data.datasets;
    const dsReles = chartReles.data.datasets;

    const ptTi = dsTemp[0]?.data?.[dataIndex];
    const ptTe = dsTemp[1]?.data?.[dataIndex];
    const ptTp = dsTemp[2]?.data?.[dataIndex];
    const ptTePrev = dsTemp[3]?.data?.[dataIndex];
    const ptHi = dsUmid[0]?.data?.[dataIndex];
    const ptHe = dsUmid[1]?.data?.[dataIndex];
    const ptHiPrev = dsUmid[2]?.data?.[dataIndex];
    const ptHePrev = dsUmid[3]?.data?.[dataIndex];
    const ptLuz = dsReles[0]?.data?.[dataIndex];
    const ptAr = dsReles[4]?.data?.[dataIndex];

    const ts = ptTi?.x || ptTe?.x || ptTp?.x || ptTePrev?.x || ptHi?.x || ptLuz?.x;
    if (!ts) return;

    const horaStr = new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const isGhost = !!(ptLuz?.ghost || ptAr?.ghost || (ptTi?.y == null && (ptTp?.y != null || ptTePrev?.y != null)));

    const elHora = document.getElementById('inspHora');
    const elGhost = document.getElementById('inspGhostTag');
    const elTi = document.getElementById('inspTempInt');
    const elTe = document.getElementById('inspTempExt');
    const elHi = document.getElementById('inspHumInt');
    const elHe = document.getElementById('inspHumExt');
    const elReles = document.getElementById('inspReles');

    if (elHora) elHora.textContent = horaStr;
    if (elGhost) elGhost.classList.toggle('hidden', !isGhost);

    if (elTi) {
        if (ptTi?.y != null) { elTi.textContent = Number(ptTi.y).toFixed(1) + '°'; elTi.className = 'text-orange-400'; }
        else if (ptTp?.y != null) { elTi.textContent = '~' + Number(ptTp.y).toFixed(1) + '°'; elTi.className = 'text-orange-300/80'; }
        else { elTi.textContent = '--'; elTi.className = 'text-slate-500'; }
    }
    if (elTe) {
        if (ptTe?.y != null) { elTe.textContent = Number(ptTe.y).toFixed(1) + '°'; elTe.className = 'text-rose-300'; }
        else if (ptTePrev?.y != null) { elTe.textContent = '~' + Number(ptTePrev.y).toFixed(1) + '°'; elTe.className = 'text-rose-300/70'; }
        else { elTe.textContent = '--'; elTe.className = 'text-slate-500'; }
    }
    if (elHi) {
        if (ptHi?.y != null) { elHi.textContent = Number(ptHi.y).toFixed(0) + '%'; elHi.className = 'text-sky-400'; }
        else if (ptHiPrev?.y != null) { elHi.textContent = '~' + Number(ptHiPrev.y).toFixed(0) + '%'; elHi.className = 'text-sky-300/75'; }
        else { elHi.textContent = '--'; elHi.className = 'text-slate-500'; }
    }
    if (elHe) {
        if (ptHe?.y != null) { elHe.textContent = Number(ptHe.y).toFixed(0) + '%'; elHe.className = 'text-slate-300'; }
        else if (ptHePrev?.y != null) { elHe.textContent = '~' + Number(ptHePrev.y).toFixed(0) + '%'; elHe.className = 'text-slate-400'; }
        else { elHe.textContent = '--'; elHe.className = 'text-slate-500'; }
    }

    if (elReles) {
        const relesMeta = [
            { nome: 'Luz', pt: dsReles[0]?.data?.[dataIndex], onCls: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40' },
            { nome: 'Umid', pt: dsReles[1]?.data?.[dataIndex], onCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
            { nome: 'Vento', pt: dsReles[2]?.data?.[dataIndex], onCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' },
            { nome: 'Exaust', pt: dsReles[3]?.data?.[dataIndex], onCls: 'bg-violet-500/20 text-violet-200 border-violet-400/40' },
            { nome: 'AC', pt: dsReles[4]?.data?.[dataIndex], onCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' }
        ];
        elReles.innerHTML = relesMeta.map(r => {
            const on = !!(r.pt && r.pt.y !== null && Array.isArray(r.pt.y));
            const g = !!(r.pt && r.pt.ghost);
            const cls = on ? r.onCls : 'bg-slate-800/70 text-slate-500 border-slate-700/50';
            const txt = on ? (g ? 'Prev' : 'ON') : 'OFF';
            return `<span class="px-1.5 py-0.5 rounded border ${cls}">${r.nome} ${txt}</span>`;
        }).join('');
    }
    bar.classList.remove('hidden');
}

function fecharInspetorGrafico() {
    const bar = document.getElementById('chartInspectorBar');
    if (bar) bar.classList.add('hidden');
    lastHoverIdx = -1;
    [chartUmid, chartTemp, chartReles].forEach(c => {
        if (c) {
            c.setActiveElements([]);
            if (c.tooltip && typeof c.tooltip.setActiveElements === 'function') {
                c.tooltip.setActiveElements([], { x: 0, y: 0 });
            }
            c.render();
        }
    });
}

function baseOptions(yScale) {
    const touchMode = isTouchDevice();
    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        normalized: true,
        interaction: { mode: 'index', intersect: false },
        onHover: (e, elements, chart) => {
            if (chartPanning) return;
            if (elements.length > 0) {
                const el0 = elements[0];
                const srcPt = chart.data.datasets[el0.datasetIndex]?.data?.[el0.index];
                const targetX = srcPt ? srcPt.x : null;
                const dataIndex = el0.index;
                if (dataIndex === lastHoverIdx) return;

                const now = Date.now();
                if (now - (window.lastHoverTime || 0) < 40) return;
                window.lastHoverTime = now;

                lastHoverIdx = dataIndex;
                if (hoverRaf) cancelAnimationFrame(hoverRaf);
                hoverRaf = requestAnimationFrame(() => {
                    if (touchMode) atualizarInspetorGrafico(dataIndex);
                    [chartUmid, chartTemp, chartReles].forEach(c => {
                        if (c && c !== chart) {
                            const activeElements = c.data.datasets.flatMap((dataset, i) => {
                                const idx = encontrarIndicePorTimestamp(dataset.data, targetX);
                                const point = idx >= 0 ? dataset.data[idx] : null;
                                const element = idx >= 0 ? c.getDatasetMeta(i).data[idx] : null;
                                return point && point.y != null && element
                                    ? [{ datasetIndex: i, index: idx }] : [];
                            });
                            c.setActiveElements(activeElements);
                            if (!touchMode && c.tooltip) c.tooltip.setActiveElements(activeElements, e);
                            c.render();
                        }
                    });
                });
            } else if (!touchMode) {
                if (lastHoverIdx === -1) return;
                lastHoverIdx = -1;
                if (hoverRaf) cancelAnimationFrame(hoverRaf);
                hoverRaf = requestAnimationFrame(() => {
                    [chartUmid, chartTemp, chartReles].forEach(c => {
                        if (c && c !== chart) {
                            c.setActiveElements([]);
                            if (c.tooltip) c.tooltip.setActiveElements([], e);
                            c.render();
                        }
                    });
                });
            }
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                enabled: !touchMode,
                filter: (item) => item.parsed && item.parsed.y !== null,
                backgroundColor: 'rgba(14, 22, 38, 0.96)',
                borderColor: 'rgba(148, 163, 184, 0.28)',
                borderWidth: 1,
                titleColor: '#6ee7b7',
                titleFont: { size: 11, weight: 'bold', family: 'monospace' },
                bodyColor: '#e2e8f0',
                bodyFont: { size: 11 },
                padding: 8,
                boxWidth: 8,
                boxHeight: 8,
                boxPadding: 4,
                usePointStyle: true
            },
            zoom: {
                limits: { x: { minRange: 15 * 60000 } },
                pan: {
                    enabled: true,
                    mode: 'x',
                    threshold: 10,
                    onPanStart: () => { chartPanning = true; },
                    onPan: ({ chart }) => syncZoom(chart),
                    onPanComplete: ({ chart }) => { chartPanning = false; syncZoom(chart); }
                },
                zoom: {
                    wheel: { enabled: true, speed: 0.1 },
                    pinch: { enabled: true },
                    mode: 'x',
                    onZoom: ({ chart }) => syncZoom(chart)
                }
            }
        },
        scales: {
            x: {
                type: 'time',
                time: { tooltipFormat: 'dd/MM HH:mm', displayFormats: { hour: 'HH:mm', minute: 'HH:mm', day: 'dd/MM' } },
                afterBuildTicks: (scale) => {
                    const min = scale.min;
                    const max = scale.max;
                    const rangeMs = max - min;
                    let stepMs = 5 * 60000;
                    if (rangeMs > 5 * 24 * 3600 * 1000) stepMs = 24 * 3600 * 1000;
                    else if (rangeMs > 2 * 24 * 3600 * 1000) stepMs = 12 * 3600 * 1000;
                    else if (rangeMs > 12 * 3600 * 1000) stepMs = 2 * 3600 * 1000;
                    else if (rangeMs > 6 * 3600 * 1000) stepMs = 60 * 60000;
                    else if (rangeMs > 2 * 3600 * 1000) stepMs = 15 * 60000;
                    else if (rangeMs > 3600 * 1000) stepMs = 10 * 60000;

                    const tzOffsetMs = new Date().getTimezoneOffset() * 60000;
                    const minAdjusted = min - tzOffsetMs;
                    const firstTick = Math.ceil(minAdjusted / stepMs) * stepMs + tzOffsetMs;
                    const newTicks = [];
                    for (let t = firstTick; t <= max; t += stepMs) newTicks.push({ value: t });
                    scale.ticks = newTicks;
                },
                grid: { color: 'rgba(148, 163, 184, 0.06)' },
                ticks: {
                    color: (ctx) => {
                        if (ctx.tick && ctx.tick.value && new Date(ctx.tick.value).getMinutes() === 0) return '#cbd5e1';
                        return '#64748b';
                    },
                    maxTicksLimit: (window.innerWidth < 480) ? 6 : 12,
                    font: { size: 10 }
                }
            },
            y: yScale
        }
    };
}

function initCharts() {
    const umidOpts = baseOptions({
        suggestedMin: 60,
        max: 101,
        grid: { color: 'rgba(148, 163, 184, 0.06)' },
        ticks: {
            color: '#7dd3fc',
            font: { size: 10 },
            callback: v => (v <= 100 ? Math.round(v) + '%' : '')
        }
    });
    umidOpts.plugins.tooltip.callbacks = {
        label: ctx => ` ${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)}%`
    };
    chartUmid = new Chart(document.getElementById('canvasUmid').getContext('2d'), {
        type: 'line',
        data: {
            datasets: [
                { label: 'Estufa (%)', data: [], borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.09)', borderWidth: 2.25, pointRadius: 0, tension: 0.28, fill: true },
                { label: 'Sala (%)', data: [], borderColor: '#94a3b8', backgroundColor: 'transparent', borderWidth: 1.5, pointRadius: 0, tension: 0.28, fill: false },
                { label: 'Prev. Estufa (%)', data: [], borderColor: 'rgba(56,189,248,0.65)', backgroundColor: 'transparent', borderDash: [5, 4], borderWidth: 1.75, pointRadius: 0, tension: 0.35, fill: false },
                { label: 'Prev. Sala (%)', data: [], borderColor: 'rgba(148,163,184,0.45)', backgroundColor: 'transparent', borderDash: [3, 4], borderWidth: 1.25, pointRadius: 0, tension: 0.38, fill: false }
            ]
        },
        options: umidOpts,
        plugins: [crosshairPlugin, agoraLinePlugin]
    });

    const tempOpts = baseOptions({
        grid: { color: 'rgba(148, 163, 184, 0.06)' },
        ticks: {
            color: '#fdba74',
            font: { size: 10 },
            callback: v => (Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) + '°C' : v.toFixed(1) + '°C')
        }
    });
    tempOpts.plugins.tooltip.callbacks = {
        label: ctx => ` ${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)}°C`
    };
    chartTemp = new Chart(document.getElementById('canvasTemp').getContext('2d'), {
        type: 'line',
        data: {
            datasets: [
                { label: 'Estufa (°C)', data: [], borderColor: '#f97316', backgroundColor: 'rgba(249,115,22,0.09)', borderWidth: 2.25, pointRadius: 0, tension: 0.28, fill: true },
                { label: 'Sala (°C)', data: [], borderColor: '#fb7185', backgroundColor: 'transparent', borderWidth: 1.75, pointRadius: 0, tension: 0.35, fill: false },
                { label: 'Prev. Estufa (°C)', data: [], borderColor: 'rgba(249,115,22,0.68)', backgroundColor: 'transparent', borderDash: [5, 4], borderWidth: 1.75, pointRadius: 0, tension: 0.4, fill: false },
                { label: 'Prev. Sala (°C)', data: [], borderColor: 'rgba(251,113,133,0.48)', backgroundColor: 'transparent', borderDash: [3, 4], borderWidth: 1.25, pointRadius: 0, tension: 0.42, fill: false }
            ]
        },
        options: tempOpts,
        plugins: [crosshairPlugin, agoraLinePlugin]
    });

    const relesOpts = baseOptions({
        min: -0.6,
        max: 4.6,
        grid: { color: 'rgba(148, 163, 184, 0.05)' },
        ticks: {
            stepSize: 1,
            autoSkip: false,
            color: (c) => {
                const colors = ['#a78bfa', '#34d399', '#38bdf8', '#eab308', '#22d3ee'];
                return colors[c.tick.value] || '#94a3b8';
            },
            font: { size: (window.innerWidth < 480) ? 9 : 10, weight: 'bold' },
            callback: v => ({ 0: 'Exaustor', 1: 'Vento', 2: 'Umidif.', 3: 'Luz', 4: 'Ar Cond.' }[v] || '')
        }
    });
    relesOpts.scales.x.stacked = false;
    relesOpts.scales.y.stacked = false;
    if (relesOpts.plugins && relesOpts.plugins.tooltip) {
        relesOpts.plugins.tooltip.filter = () => true;
    }

    chartReles = new Chart(document.getElementById('canvasReles').getContext('2d'), {
        type: 'bar',
        data: {
            datasets: [
                { label: 'Luz', data: [], backgroundColor: (ctx) => (ctx.raw && ctx.raw.ghost) ? 'rgba(234, 179, 8, 0.25)' : 'rgba(234, 179, 8, 0.88)', borderColor: '#eab308', borderWidth: 0, barPercentage: 1.05, categoryPercentage: 1.0, grouped: false },
                { label: 'Umidif.', data: [], backgroundColor: (ctx) => (ctx.raw && ctx.raw.ghost) ? 'rgba(56, 189, 248, 0.25)' : 'rgba(56, 189, 248, 0.88)', borderColor: '#38bdf8', borderWidth: 0, barPercentage: 1.05, categoryPercentage: 1.0, grouped: false },
                { label: 'Vento Int.', data: [], backgroundColor: (ctx) => (ctx.raw && ctx.raw.ghost) ? 'rgba(52, 211, 153, 0.25)' : 'rgba(52, 211, 153, 0.88)', borderColor: '#34d399', borderWidth: 0, barPercentage: 1.05, categoryPercentage: 1.0, grouped: false },
                { label: 'Exaustor', data: [], backgroundColor: (ctx) => (ctx.raw && ctx.raw.ghost) ? 'rgba(167, 139, 250, 0.25)' : 'rgba(167, 139, 250, 0.88)', borderColor: '#a78bfa', borderWidth: 0, barPercentage: 1.05, categoryPercentage: 1.0, grouped: false },
                { label: 'Ar Cond.', data: [], backgroundColor: (ctx) => (ctx.raw && ctx.raw.ghost) ? 'rgba(34, 211, 238, 0.25)' : 'rgba(34, 211, 238, 0.88)', borderColor: '#22d3ee', borderWidth: 0, barPercentage: 1.05, categoryPercentage: 1.0, grouped: false }
            ]
        },
        options: relesOpts,
        plugins: [crosshairPlugin, agoraLinePlugin]
    });

    chartReles.options.plugins.tooltip.callbacks = {
        label: ctx => {
            const isLigado = ctx.raw && ctx.raw.y !== null && Array.isArray(ctx.raw.y);
            const isGhost = ctx.raw && ctx.raw.ghost;
            if (isGhost) {
                const extra = (isLigado && ctx.raw.motivo) ? ` (${ctx.raw.motivo})` : '';
                return ` ${ctx.dataset.label}: ${isLigado ? 'Prev ON' + extra : 'Prev OFF'}`;
            }
            return ` ${ctx.dataset.label}: ${isLigado ? 'ON' : 'OFF'}`;
        }
    };
}
