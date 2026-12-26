// Resumo único de amostras (24h). Lacunas acima de 90 s não são contadas como tempo ligado.
(function (root) {
    function resumirTelemetria(data, agora = Date.now() / 1000) {
        const inicio = agora - 86400;
        const campos = ['rele_luz', 'rele_umid', 'rele_vento', 'rele_exaust', 'rele_ar'];
        const segundos = Object.fromEntries(campos.map(c => [c, 0]));
        const ciclos = Object.fromEntries(campos.map(c => [c, 0]));
        const pontos = (Array.isArray(data) ? data : []).map(d => ({
            d, ts: Number(d.unix_ts) || Date.parse(String(d.timestamp || '').replace(' ', 'T')) / 1000
        })).filter(p => Number.isFinite(p.ts) && p.ts > 0 && p.ts <= agora)
          .sort((a, b) => a.ts - b.ts);
        let cobertura = 0;
        for (let i = 0; i < pontos.length; i++) {
            const p = pontos[i];
            const proximo = i + 1 < pontos.length ? pontos[i + 1].ts : agora;
            const delta = proximo - p.ts;
            if (delta <= 0 || (i + 1 < pontos.length && delta > 90)) continue;
            const fim = Math.min(proximo, p.ts + (i + 1 < pontos.length ? 90 : 60), agora);
            const duracao = Math.max(0, fim - Math.max(inicio, p.ts));
            if (duracao <= 0) continue;
            cobertura += duracao;
            for (const campo of campos) {
                const on = Number(p.d[campo]) === 1;
                if (on) segundos[campo] += duracao;
                if (on && p.ts >= inicio) {
                    const prevOn = i > 0 && (p.ts - pontos[i - 1].ts <= 90) && Number(pontos[i - 1].d[campo]) === 1;
                    if (!prevOn) ciclos[campo]++;
                }
            }
        }
        return { segundos, ciclos, cobertura, incompleto: cobertura < 86400 - 90 };
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = resumirTelemetria;
    else root.resumirTelemetria = resumirTelemetria;
})(globalThis);
