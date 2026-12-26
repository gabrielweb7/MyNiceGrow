const test = require('node:test');
const assert = require('node:assert/strict');
const {nomeMotivo, configuracaoConfirmada} = require('../js/eventos-reles');
test('motivos conhecidos e desconhecidos têm apresentação legível', () => {
    assert.equal(nomeMotivo('corte_termico'), 'Corte térmico');
    assert.equal(nomeMotivo('manual_ligado'), 'Ligado manual');
    assert.equal(nomeMotivo('manual_desligado'), 'Desligado manual');
    assert.equal(nomeMotivo('tempo_maximo'), 'Tempo máximo de operação');
    assert.equal(nomeMotivo('desconhecido'), 'Motivo não informado');
});
test('confirma apenas a versão e o sensor aplicados pela placa', () => {
    const dados = {cfg_ver: 10, config_clima: {hvac: {sensorAr: 'interno'}}, placa_aplicada: null};
    assert.equal(configuracaoConfirmada(dados), false);
    dados.placa_aplicada = {cfg_ver: 9, sensorAr: 'interno'};
    assert.equal(configuracaoConfirmada(dados), false);
    dados.placa_aplicada = {cfg_ver: 10, sensorAr: 'externo'};
    assert.equal(configuracaoConfirmada(dados), false);
    dados.placa_aplicada.sensorAr = 'interno';
    assert.equal(configuracaoConfirmada(dados), true);
});
