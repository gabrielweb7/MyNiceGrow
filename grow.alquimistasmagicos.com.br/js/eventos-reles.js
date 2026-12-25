(function (root) {
    const motivos = {
        corte_termico: 'Corte térmico', retorno_termico: 'Retorno após corte térmico', comando_manual: 'Comando manual', fase: 'Fase de operação',
        horario_reserva: 'Horário de reserva', horario: 'Horário automático',
        sensor_interno_indisponivel: 'Sensor interno indisponível', prioridade_exaustao: 'Prioridade da exaustão',
        nevoa_na_brisa: 'Névoa na brisa', pausa_brisa: 'Pausa da brisa', meta_umidade: 'Meta de umidade', ciclo_ventilacao: 'Ciclo de ventilação',
        corte_antigelo: 'Proteção antigelo', meta_temperatura: 'Meta de temperatura',
        sensor_referencia_indisponivel: 'Sensor de referência indisponível', pausa_preventiva: 'Pausa preventiva',
        tempo_maximo: 'Tempo máximo de operação', demanda_temperatura: 'Demanda de temperatura'
    };
    function nomeMotivo(motivo) { return motivos[motivo] || 'Motivo não informado'; }
    function configuracaoConfirmada(dados) {
        const ack = dados && dados.placa_aplicada;
        const sensor = dados && dados.config_clima && dados.config_clima.hvac && dados.config_clima.hvac.sensorAr;
        return !!ack && Number(dados.cfg_ver) > 0 && Number(ack.cfg_ver) === Number(dados.cfg_ver) && ack.sensorAr === sensor;
    }
    function atualizarConfirmacaoPlaca(dados) {
        const el = document.getElementById('confirmacaoConfigPlaca');
        if (!el) return;
        const ack = dados && dados.placa_aplicada;
        if (!ack) { el.textContent = 'Aguardando a primeira confirmação da placa.'; return; }
        const coincide = configuracaoConfirmada(dados);
        el.textContent = coincide ? 'Última configuração salva confirmada pela placa · sensor ' + ack.sensorAr + '.'
            : 'Configuração salva aguardando confirmação da placa.';
    }
    async function consultarEventos() {
        const lista = document.getElementById('listaEventosReles');
        if (!lista) return;
        try {
            const r = await fetch('api/index.php?eventos_reles=1&nocache=' + Date.now(), {cache: 'no-store'});
            if (!r.ok) throw new Error('Consulta indisponível');
            const dados = await r.json();
            lista.replaceChildren();
            for (const e of dados.eventos || []) {
                const item = document.createElement('li');
                const hora = Number(e.instante) > 0 ? new Date(Number(e.instante) * 1000).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'}) : 'Sem horário da placa';
                item.textContent = `${hora} · ${e.rele} · ${Number(e.ligado) ? 'Ligou' : 'Desligou'} · ${nomeMotivo(e.motivo)}`;
                lista.appendChild(item);
            }
            if (!lista.childElementCount) lista.textContent = 'Nenhum evento recebido ainda.';
        } catch (e) { lista.textContent = 'Não foi possível consultar os eventos.'; }
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = {nomeMotivo, configuracaoConfirmada};
    if (typeof document === 'undefined') return;
    root.atualizarConfirmacaoPlaca = atualizarConfirmacaoPlaca;
    document.addEventListener('DOMContentLoaded', () => {
        const painel = document.getElementById('historicoEventosReles');
        if (painel) painel.addEventListener('toggle', () => { if (painel.open) consultarEventos(); });
        setInterval(async () => {
            const status = document.getElementById('confirmacaoConfigPlaca');
            if (!status || !status.getClientRects().length) return;
            try {
                const r = await fetch('api/index.php?get_config=1&nocache=' + Date.now(), {cache: 'no-store'});
                if (r.ok) atualizarConfirmacaoPlaca(await r.json());
            } catch (e) { /* Mantém a última informação recebida. */ }
        }, 15000);
    });
})(globalThis);
