(function (root) {
    const motivos = {
        corte_termico: 'Corte térmico',
        retorno_termico: 'Retorno após corte térmico',
        comando_manual: 'Comando manual',
        manual_ligado: 'Ligado manual',
        manual_desligado: 'Desligado manual',
        fase: 'Fase de operação',
        horario_reserva: 'Horário de reserva',
        horario: 'Horário automático',
        sensor_interno_indisponivel: 'Sensor interno indisponível',
        prioridade_exaustao: 'Prioridade da exaustão',
        nevoa_na_brisa: 'Névoa na brisa',
        pausa_brisa: 'Pausa da brisa',
        meta_umidade: 'Meta de umidade',
        ciclo_ventilacao: 'Ciclo de ventilação',
        corte_antigelo: 'Proteção antigelo',
        meta_temperatura: 'Meta de temperatura',
        sensor_referencia_indisponivel: 'Sensor de referência indisponível',
        pausa_preventiva: 'Pausa preventiva',
        tempo_maximo: 'Tempo máximo de operação',
        demanda_temperatura: 'Demanda de temperatura'
    };
    const nomesRele = {
        luz: 'Luz',
        umidificador: 'Umidificador',
        ventilador: 'Vento Int.',
        exaustor: 'Exaustor',
        ar: 'Ar Cond.'
    };
    const coresRele = {
        luz: 'text-yellow-400',
        umidificador: 'text-sky-400',
        ventilador: 'text-emerald-300',
        exaustor: 'text-violet-300',
        ar: 'text-cyan-300'
    };

    function nomeMotivo(motivo) { return motivos[motivo] || 'Motivo não informado'; }

    function configuracaoConfirmada(dados) {
        const ack = dados && dados.placa_aplicada;
        const sensor = dados && dados.config_clima && dados.config_clima.hvac && dados.config_clima.hvac.sensorAr;
        return !!ack && Number(dados.cfg_ver) > 0 && Number(ack.cfg_ver) === Number(dados.cfg_ver) && ack.sensorAr === sensor;
    }

    function atualizarConfirmacaoPlaca(dados) {
        const el = document.getElementById('confirmacaoConfigPlaca');
        const badgeStatus = document.getElementById('badgeConfigPendente');
        const ack = dados && dados.placa_aplicada;
        const coincide = configuracaoConfirmada(dados);
        if (el) {
            if (!ack) {
                el.textContent = 'Aguardando a primeira confirmação da placa.';
                el.className = 'text-[11px] text-slate-400 mt-2';
            } else {
                el.textContent = coincide
                    ? 'Configuração salva confirmada pela placa · sensor ' + ack.sensorAr + '.'
                    : 'Configuração salva aguardando confirmação da placa.';
                el.className = coincide ? 'text-[11px] text-emerald-400 mt-2' : 'text-[11px] text-amber-400 mt-2';
            }
        }
        if (badgeStatus) {
            badgeStatus.classList.toggle('hidden', !ack || coincide);
        }
    }

    async function consultarEventos(targetId = 'listaEventosReles') {
        const lista = document.getElementById(targetId);
        if (!lista) return;
        try {
            const r = await fetch('api/index.php?eventos_reles=1&nocache=' + Date.now(), { cache: 'no-store' });
            if (!r.ok) throw new Error('Consulta indisponível');
            const dados = await r.json();
            lista.replaceChildren();
            for (const e of dados.eventos || []) {
                const item = document.createElement('li');
                item.className = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80';
                const esq = document.createElement('div');
                esq.className = 'flex items-center gap-2 min-w-0';
                const releSpan = document.createElement('span');
                releSpan.className = 'font-bold ' + (coresRele[e.rele] || 'text-slate-200');
                releSpan.textContent = nomesRele[e.rele] || e.rele;
                const estSpan = document.createElement('span');
                estSpan.className = Number(e.ligado)
                    ? 'px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold'
                    : 'px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold';
                estSpan.textContent = Number(e.ligado) ? 'LIGOU' : 'DESLIGOU';
                const motSpan = document.createElement('span');
                motSpan.className = 'text-slate-300 truncate';
                motSpan.textContent = nomeMotivo(e.motivo);
                esq.append(releSpan, estSpan, motSpan);

                const hora = document.createElement('span');
                hora.className = 'font-mono text-[10px] text-slate-500 shrink-0';
                hora.textContent = Number(e.instante) > 0
                    ? new Date(Number(e.instante) * 1000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
                    : 'Sem horário da placa';
                item.append(esq, hora);
                lista.appendChild(item);
            }
            if (!lista.childElementCount) {
                const vazio = document.createElement('li');
                vazio.className = 'text-slate-500 px-2 py-2';
                vazio.textContent = 'Nenhum evento recebido ainda.';
                lista.appendChild(vazio);
            }
        } catch (e) {
            lista.textContent = 'Não foi possível consultar os eventos.';
        }
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = { nomeMotivo, configuracaoConfirmada };
    if (typeof document === 'undefined') return;
    root.atualizarConfirmacaoPlaca = atualizarConfirmacaoPlaca;
    root.configuracaoConfirmada = configuracaoConfirmada;
    root.consultarEventosReles = consultarEventos;

    document.addEventListener('DOMContentLoaded', () => {
        const painel = document.getElementById('historicoEventosReles');
        if (painel) {
            painel.addEventListener('toggle', () => { if (painel.open) consultarEventos(); });
        }
        setInterval(async () => {
            if (document.hidden) return;
            if (painel && painel.open) consultarEventos();
            const status = document.getElementById('confirmacaoConfigPlaca');
            const badge = document.getElementById('badgeConfigPendente');
            if ((status && status.getClientRects().length) || badge) {
                try {
                    const r = await fetch('api/index.php?get_config=1&nocache=' + Date.now(), { cache: 'no-store' });
                    if (r.ok) atualizarConfirmacaoPlaca(await r.json());
                } catch (e) { /* Mantém a última informação recebida. */ }
            }
        }, 15000);
    });
})(globalThis);
