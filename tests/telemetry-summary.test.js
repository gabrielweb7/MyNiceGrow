const test = require('node:test');
const assert = require('node:assert/strict');
const resumir = require('../js/telemetry-summary.js');

test('conta intervalos conhecidos e ignora lacunas', () => {
    const r = resumir([
        {unix_ts: 1000, rele_umid: 1},
        {unix_ts: 1060, rele_umid: 0},
        {unix_ts: 1400, rele_umid: 1}
    ], 1430);
    assert.equal(r.segundos.rele_umid, 90);
    assert.equal(r.cobertura, 90);
    assert.equal(r.incompleto, true);
});

test('limita a janela de 24 horas e ignora datas futuras', () => {
    const agora = 100000;
    const r = resumir([
        {unix_ts: agora - 86430, rele_luz: 1},
        {unix_ts: agora - 86370, rele_luz: 0},
        {unix_ts: agora + 30, rele_luz: 1}
    ], agora);
    assert.equal(r.segundos.rele_luz, 30);
});

test('ordena amostras e evita contar timestamps repetidos duas vezes', () => {
    const r = resumir([
        {unix_ts: 1060, rele_ar: 0},
        {unix_ts: 1000, rele_ar: 0},
        {unix_ts: 1000, rele_ar: 1}
    ], 1060);
    assert.equal(r.segundos.rele_ar, 60);
});
