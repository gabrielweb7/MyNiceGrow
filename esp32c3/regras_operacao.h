#pragma once
#include <stdint.h>

// Modos do painel: 0 automático, 1 ligado manual, 2 desligado manual.
inline bool resolverSaidaManual(bool pedidoAutomatico, int modo, bool bloqueio) {
  if (bloqueio) return false;
  if (modo == 1) return true;
  if (modo == 2) return false;
  return pedidoAutomatico;
}

// Regras independentes do hardware, também usadas nos testes de regressão.
inline bool atualizarCorteLuz(bool corteAnterior, bool leituraValida, float temperatura, float limite) {
  if (!leituraValida) return corteAnterior;
  if (temperatura >= limite) return true;
  if (temperatura <= limite - 1.0f) return false;
  return corteAnterior;
}

inline bool descansoArConcluido(unsigned long agora, unsigned long desligamento,
                                unsigned long intervaloConfigurado) {
  const unsigned long minimo = 180000UL;
  const unsigned long intervalo = intervaloConfigurado > minimo ? intervaloConfigurado : minimo;
  return (uint32_t)((uint32_t)agora - (uint32_t)desligamento) >= intervalo;
}

// Acima de (tempMax + deltaEmerg), limita o descanso ao valor dinamico configurado
// (descansoEmergMs), mantendo sempre o piso fisico de seguranca do compressor (3 min).
// deltaEmerg <= 0 desativa o modo de emergencia termica.
inline unsigned long intervaloDescansoArEfetivo(unsigned long intervaloConfigurado,
                                                bool sensorRefOk,
                                                float tempRef,
                                                float tempMax,
                                                float deltaEmerg,
                                                unsigned long descansoEmergMs) {
  const unsigned long minimo = 180000UL;
  const unsigned long base = intervaloConfigurado > minimo ? intervaloConfigurado : minimo;
  if (sensorRefOk && deltaEmerg > 0.0f && tempRef >= (tempMax + deltaEmerg)) {
    const unsigned long emergencia = descansoEmergMs > minimo ? descansoEmergMs : minimo;
    return base < emergencia ? base : emergencia;
  }
  return base;
}

inline bool horarioNoturnoLuz(int hora) {
  return hora >= 0 && hora < 24 && (hora >= 20 || hora < 8);
}

inline bool umidificadorNoCiclo(bool etapaBrisa, bool nevoaHabilitada, bool exaustao) {
  return etapaBrisa && nevoaHabilitada && !exaustao;
}

inline unsigned long duracaoLigadoAr(unsigned long agora, unsigned long partida, bool ligado) {
  return ligado ? (uint32_t)((uint32_t)agora - (uint32_t)partida) : 0UL;
}

inline bool corteImediatoAr(bool sensorInternoOk, bool desligamentoManual, bool antigelo) {
  return !sensorInternoOk || desligamentoManual || antigelo;
}
