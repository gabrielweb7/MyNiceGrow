#include <cassert>
#include "../regras_operacao.h"

int main() {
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
}
