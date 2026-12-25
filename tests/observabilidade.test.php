<?php
require_once __DIR__ . '/../grow.alquimistasmagicos.com.br/api/observabilidade.php';
$evento = ['id' => '0123456789abcdef00000001', 'ts' => 1, 'rele' => 'luz', 'ligado' => 0, 'motivo' => 'corte_termico'];
if (!eventoReleValido($evento)) throw new Exception('Evento válido recusado');
foreach (['id' => 'invalido', 'rele' => 'outro', 'ligado' => 2, 'motivo' => 'desconhecido'] as $campo => $valor) {
    $invalido = $evento;
    $invalido[$campo] = $valor;
    if (eventoReleValido($invalido)) throw new Exception('Evento inválido aceito: ' . $campo);
}
echo "Validação de eventos concluída.\n";
