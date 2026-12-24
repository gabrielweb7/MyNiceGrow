// Diagnóstico somente de leitura do painel.
(function (root) {
    function avaliarLeitura(valor) {
        return valor !== null && valor !== undefined && String(valor).trim() !== '' && Number.isFinite(Number(valor));
    }
    function diagnosticar(dados, agora = Date.now() / 1000) {
        const linhas = Array.isArray(dados) ? dados.filter(d => d && typeof d === 'object') : [];
        const ultimo = linhas[linhas.length - 1];
        const ts = ultimo ? Number(ultimo.unix_ts) : NaN;
        const idade = Number.isFinite(ts) && ts > 0 && ts <= agora + 60 ? Math.max(0, agora - ts) : null;
        const tempos = linhas.map(d => Number(d.unix_ts)).filter(t => Number.isFinite(t) && t > 0 && t <= agora).sort((a,b) => a-b);
        let lacunas = 0;
        for (let i = 1; i < tempos.length; i++) if (tempos[i] - tempos[i-1] > 90) lacunas++;
        return { idade, lacunas, amostras: linhas.length, interno: !!ultimo && avaliarLeitura(ultimo.temp_int),
            externo: !!ultimo && avaliarLeitura(ultimo.temp_ext), umidade: !!ultimo && avaliarLeitura(ultimo.hum_int) };
    }
    function atualizarDiagnostico(dados) {
        const alvo = document.getElementById('diagnosticoDados');
        if (!alvo) return;
        const d = diagnosticar(dados);
        const itens = {
            diagIdade: d.idade === null ? 'Horário indisponível' : d.idade > 180 ? 'Leitura desatualizada' : 'Leitura recente',
            diagInterno: d.interno ? 'Valor disponível' : 'Sem valor',
            diagExterno: d.externo ? 'Valor disponível' : 'Sem valor',
            diagUmidade: d.umidade ? 'Valor disponível' : 'Sem valor',
            diagLacunas: `${d.lacunas} intervalo(s) acima de 90 s · ${d.amostras} amostras`
        };
        for (const [id, texto] of Object.entries(itens)) {
            const el = document.getElementById(id);
            if (el && el.textContent !== texto) el.textContent = texto;
        }
    }
    const chaveHistorico = 'painel_historico_observado_v1';
    let memoriaHistorico = { referencia: null, datas: [] };
    function carregarHistorico() {
        try {
            const salvo = JSON.parse(localStorage.getItem(chaveHistorico) || 'null');
            if (salvo && typeof salvo.referencia === 'string' && Array.isArray(salvo.datas)) {
                memoriaHistorico = { referencia: salvo.referencia, datas: salvo.datas.filter(d => typeof d === 'string').slice(0, 50) };
            }
        } catch (e) { /* Mantém o histórico em memória se o armazenamento estiver indisponível. */ }
    }
    function exibirHistorico() {
        const lista = document.getElementById('diagHistoricoConfig');
        if (!lista) return;
        if (!memoriaHistorico.datas.length) {
            const item = document.createElement('li');
            item.textContent = 'Nenhuma alteração observada';
            lista.replaceChildren(item);
            return;
        }
        lista.replaceChildren(...memoriaHistorico.datas.map(data => {
            const item = document.createElement('li');
            item.textContent = 'Alteração observada em ' + data;
            return item;
        }));
    }
    function registrarConfigObservada(config) {
        if (!config || typeof config !== 'object') return;
        const serial = JSON.stringify(config);
        carregarHistorico();
        if (memoriaHistorico.referencia !== null && memoriaHistorico.referencia !== serial) {
            memoriaHistorico.datas.unshift(new Date().toLocaleString('pt-BR'));
            memoriaHistorico.datas = memoriaHistorico.datas.slice(0, 50);
        }
        memoriaHistorico.referencia = serial;
        try { localStorage.setItem(chaveHistorico, JSON.stringify(memoriaHistorico)); } catch (e) {}
        exibirHistorico();
    }
    if (typeof document !== 'undefined') {
        carregarHistorico();
        document.addEventListener('DOMContentLoaded', exibirHistorico, { once: true });
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = diagnosticar;
    else { root.atualizarDiagnostico = atualizarDiagnostico; root.registrarConfigObservada = registrarConfigObservada; }
})(globalThis);
