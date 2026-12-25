#include <cassert>
#include "../regras_operacao.h"

int main() {
  assert(resolverSaidaManual(false, 1, false));
  assert(resolverSaidaManual(true, 1, false));
  assert(!resolverSaidaManual(true, 2, false));
  assert(!resolverSaidaManual(false, 1, true));
  assert(resolverSaidaManual(true, 0, false));
  assert(!resolverSaidaManual(false, 0, false));
  assert(!resolverSaidaManual(true, 0, true));
  assert(horarioNoturnoLuz(20) && horarioNoturnoLuz(23) && horarioNoturnoLuz(0) && horarioNoturnoLuz(7));
  assert(!horarioNoturnoLuz(8) && !horarioNoturnoLuz(19) && !horarioNoturnoLuz(-1) && !horarioNoturnoLuz(24));
  assert(!atualizarCorteLuz(false, true, 32.9f, 33.0f));
  assert(atualizarCorteLuz(false, true, 33.0f, 33.0f));
  assert(atualizarCorteLuz(true, true, 32.5f, 33.0f));
  assert(!atualizarCorteLuz(true, true, 32.0f, 33.0f));
  assert(atualizarCorteLuz(true, false, 20.0f, 33.0f));
  assert(!descansoArConcluido(3599999UL, 0, 3600000UL));
  assert(descansoArConcluido(3600000UL, 0, 3600000UL));
  assert(!descansoArConcluido(179999UL, 0, 0));
  assert(descansoArConcluido(180000UL, 0, 0));
  assert(umidificadorNoCiclo(true, true, false));
  assert(!umidificadorNoCiclo(false, true, false));
  assert(!umidificadorNoCiclo(true, false, false));
  assert(!umidificadorNoCiclo(true, true, true));
  assert(duracaoLigadoAr(600000UL, 300000UL, true) == 300000UL);
  assert(duracaoLigadoAr(600000UL, 300000UL, false) == 0UL);
  assert(duracaoLigadoAr(100UL, 0UL, true) == 100UL);
  assert(duracaoLigadoAr(100UL, 0xfffffff0UL, true) == 116UL);
  assert(corteImediatoAr(false, false, false));
  assert(corteImediatoAr(true, false, true));
  assert(!corteImediatoAr(true, false, false));
}
