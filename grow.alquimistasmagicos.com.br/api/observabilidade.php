<?php
// Registro de mudanças dos relés e confirmação da versão aplicada pela placa.
function eventoReleValido($e): bool {
    return is_array($e) && isset($e['id'], $e['rele'], $e['ligado'], $e['motivo'])
        && is_string($e['id']) && preg_match('/^[0-9a-f]{24}$/D', $e['id'])
        && in_array($e['rele'], ['luz','umidificador','ventilador','exaustor','ar'], true)
        && in_array($e['ligado'], [0,1], true) && is_string($e['motivo'])
        && in_array($e['motivo'], ['corte_termico','retorno_termico','comando_manual','manual_ligado','manual_desligado','fase','horario_reserva','horario',
            'sensor_interno_indisponivel','prioridade_exaustao','nevoa_na_brisa','meta_umidade',
            'ciclo_ventilacao','pausa_brisa','corte_antigelo','meta_temperatura','sensor_referencia_indisponivel',
            'pausa_preventiva','tempo_maximo','demanda_temperatura'], true);
}

function garantirTabelaEventos(mysqli $conn): void {
    $conn->query("CREATE TABLE IF NOT EXISTS eventos_reles (
        id CHAR(24) PRIMARY KEY, ordem BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE, instante BIGINT UNSIGNED NOT NULL,
        rele VARCHAR(24) NOT NULL, ligado TINYINT NOT NULL, motivo VARCHAR(48) NOT NULL,
        INDEX idx_instante (instante)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function registrarObservabilidade(mysqli $conn, array $row): int {
    if (isset($row['cfgAplicada'], $row['sensorArAplicado']) && (int)$row['cfgAplicada'] > 0
        && in_array($row['sensorArAplicado'], ['interno','externo'], true)) {
        $valor = json_encode(['cfg_ver' => (int)$row['cfgAplicada'], 'sensorAr' => $row['sensorArAplicado']]);
        $agora = time();
        $stmt = $conn->prepare("INSERT INTO config_sistema (chave,valor,atualizado_em) VALUES ('placa_aplicada',?,?)
            ON DUPLICATE KEY UPDATE atualizado_em=IF(valor <> VALUES(valor),VALUES(atualizado_em),atualizado_em), valor=VALUES(valor)");
        $stmt->bind_param('si', $valor, $agora);
        $stmt->execute();
        $stmt->close();
    }
    $eventos = $row['eventos'] ?? [];
    if (!is_array($eventos) || !$eventos || count($eventos) > 24) return 0;
    $validos = [];
    foreach ($eventos as $e) {
        if (eventoReleValido($e)) $validos[] = $e;
        else error_log('Evento de rele ignorado (formato ou motivo invalido).');
    }
    if (!$validos) return count($eventos);
    garantirTabelaEventos($conn);
    $stmt = $conn->prepare("INSERT INTO eventos_reles (id,instante,rele,ligado,motivo) VALUES (?,?,?,?,?)
        ON DUPLICATE KEY UPDATE id=VALUES(id)");
    $conn->begin_transaction();
    try {
        foreach ($validos as $e) {
            $id = $e['id']; $ts = max(0, (int)($e['ts'] ?? 0));
            $rele = $e['rele']; $ligado = $e['ligado']; $motivo = $e['motivo'];
            $stmt->bind_param('sisis', $id, $ts, $rele, $ligado, $motivo);
            $stmt->execute();
        }
        $conn->commit();
    } catch (Throwable $e) {
        $conn->rollback();
        throw $e;
    } finally { $stmt->close(); }
    if (mt_rand(1, 100) === 1) {
        $limite = time() - 30 * 86400;
        $conn->query("DELETE FROM eventos_reles WHERE instante > 0 AND instante < $limite");
    }
    return count($eventos);
}
