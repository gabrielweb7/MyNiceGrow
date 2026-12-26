<?php
date_default_timezone_set('America/Sao_Paulo');
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

$candidatos_cfg = [
    __DIR__ . '/../config.local.php',
    __DIR__ . '/../config.php',
    __DIR__ . '/../../config.local.php',
    __DIR__ . '/../../config.php'
];
foreach ($candidatos_cfg as $c) {
    if (file_exists($c)) {
        require_once $c;
        if (defined('DB_HOST')) break;
    }
}
if (!defined('DB_HOST')) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Configuracao do servidor ausente']);
    exit;
}

$conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);
if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Falha na conexão com o banco']);
    exit;
}
$conn->set_charset('utf8mb4');

$dias = isset($_GET['dias']) ? (int)$_GET['dias'] : 30;
if ($dias < 1) $dias = 1;
if ($dias > 365) $dias = 365;

// Lê config_clima cedo para aplicar tOffsetExt e sensorAr em todas as métricas
$configClima = null;
$resCfg = $conn->query("SELECT valor FROM config_sistema WHERE chave = 'clima'");
if ($resCfg && $rowCfg = $resCfg->fetch_assoc()) {
    $configClima = json_decode($rowCfg['valor'], true);
}
$tOffsetExt = (isset($configClima['hvac']['tOffsetExt']) && is_numeric($configClima['hvac']['tOffsetExt']))
    ? max(-5.0, min(5.0, (float)$configClima['hvac']['tOffsetExt'])) : -0.2;
$sensorAr = (isset($configClima['hvac']['sensorAr']) && $configClima['hvac']['sensorAr'] === 'externo') ? 'externo' : 'interno';

$desde = date('Y-m-d H:i:s', time() - ($dias * 86400));

// 1. Resumo geral do período
$sqlResumo = "
    SELECT
        COUNT(*) AS total_registros,
        MIN(timestamp) AS min_ts,
        MAX(timestamp) AS max_ts,
        ROUND(AVG(CASE WHEN temp_int > -20 AND temp_int < 80 THEN temp_int END), 2) AS media_temp_int,
        ROUND(MIN(CASE WHEN temp_int > -20 THEN temp_int END), 2) AS min_temp_int,
        ROUND(MAX(CASE WHEN temp_int < 80 THEN temp_int END), 2) AS max_temp_int,
        ROUND(AVG(CASE WHEN hum_int > 0 AND hum_int <= 100 THEN hum_int END), 2) AS media_hum_int,
        ROUND(MIN(CASE WHEN hum_int > 0 THEN hum_int END), 2) AS min_hum_int,
        ROUND(AVG(CASE WHEN temp_ext > -20 AND temp_ext < 80 THEN temp_ext + ? END), 2) AS media_temp_ext,
        ROUND(AVG(CASE WHEN hum_ext > 0 THEN hum_ext END), 2) AS media_hum_ext,
        SUM(CASE WHEN rele_luz = 1 THEN 1 ELSE 0 END) AS min_luz,
        SUM(CASE WHEN rele_umid = 1 THEN 1 ELSE 0 END) AS min_umid,
        SUM(CASE WHEN rele_vento = 1 THEN 1 ELSE 0 END) AS min_vento,
        SUM(CASE WHEN rele_exaust = 1 THEN 1 ELSE 0 END) AS min_exaust,
        SUM(CASE WHEN rele_ar = 1 THEN 1 ELSE 0 END) AS min_ar,
        SUM(CASE WHEN hum_int >= 95 THEN 1 ELSE 0 END) AS reg_hum_95,
        SUM(CASE WHEN temp_int <= 28.0 AND temp_int >= 20.0 THEN 1 ELSE 0 END) AS reg_temp_ideal,
        SUM(CASE WHEN temp_int >= 30.0 THEN 1 ELSE 0 END) AS reg_calor_critico,
        SUM(CASE WHEN temp_int <= 24.0 AND temp_int > -20 THEN 1 ELSE 0 END) AS reg_frio_critico,
        SUM(CASE WHEN temp_ext IS NULL OR temp_ext <= -30 THEN 1 ELSE 0 END) AS reg_ext_offline
    FROM telemetria
    WHERE timestamp >= ?
";
$stmt = $conn->prepare($sqlResumo);
$stmt->bind_param('ds', $tOffsetExt, $desde);
$stmt->execute();
$resumo = $stmt->get_result()->fetch_assoc();
$stmt->close();

// 1b. Comparativo rápido: últimas 24h vs 24h anteriores
$agoraTs = time();
$h24 = date('Y-m-d H:i:s', $agoraTs - 86400);
$h48 = date('Y-m-d H:i:s', $agoraTs - 172800);
$sqlComp = "
    SELECT
        ROUND(AVG(CASE WHEN timestamp >= ? AND temp_int > -20 THEN temp_int END), 2) AS hoje_temp,
        ROUND(AVG(CASE WHEN timestamp < ? AND temp_int > -20 THEN temp_int END), 2) AS ontem_temp,
        ROUND(AVG(CASE WHEN timestamp >= ? AND hum_int > 0 THEN hum_int END), 1) AS hoje_hum,
        ROUND(AVG(CASE WHEN timestamp < ? AND hum_int > 0 THEN hum_int END), 1) AS ontem_hum,
        SUM(CASE WHEN timestamp >= ? AND rele_ar = 1 THEN 1 ELSE 0 END) AS hoje_min_ar,
        SUM(CASE WHEN timestamp < ? AND rele_ar = 1 THEN 1 ELSE 0 END) AS ontem_min_ar
    FROM telemetria
    WHERE timestamp >= ?
";
$stmt = $conn->prepare($sqlComp);
$stmt->bind_param('sssssss', $h24, $h24, $h24, $h24, $h24, $h24, $h48);
$stmt->execute();
$hojeVsOntem = $stmt->get_result()->fetch_assoc();
$stmt->close();

// 2. Agregação diária
$sqlDiario = "
    SELECT
        DATE(timestamp) AS dia,
        COUNT(*) AS registros,
        ROUND(AVG(temp_int), 2) AS temp_int_med,
        ROUND(MIN(temp_int), 2) AS temp_int_min,
        ROUND(MAX(temp_int), 2) AS temp_int_max,
        ROUND(AVG(CASE WHEN temp_ext > -20 THEN temp_ext + ? END), 2) AS temp_ext_med,
        ROUND(AVG(hum_int), 2) AS hum_int_med,
        SUM(CASE WHEN rele_ar = 1 THEN 1 ELSE 0 END) AS min_ar,
        SUM(CASE WHEN rele_exaust = 1 THEN 1 ELSE 0 END) AS min_exaust,
        SUM(CASE WHEN rele_umid = 1 THEN 1 ELSE 0 END) AS min_umid,
        SUM(CASE WHEN rele_luz = 1 THEN 1 ELSE 0 END) AS min_luz
    FROM telemetria
    WHERE timestamp >= ?
    GROUP BY DATE(timestamp)
    ORDER BY dia ASC
";
$stmt = $conn->prepare($sqlDiario);
$stmt->bind_param('ds', $tOffsetExt, $desde);
$stmt->execute();
$diario = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

// 3. Heatmap 24h x 7 dias da semana (1=Dom .. 7=Sab)
$sqlHeat = "
    SELECT
        DAYOFWEEK(timestamp) AS dow,
        HOUR(timestamp) AS hora,
        ROUND(AVG(temp_int), 2) AS temp_int_med,
        ROUND(AVG(CASE WHEN temp_ext > -20 THEN temp_ext + ? END), 2) AS temp_ext_med,
        ROUND(100.0 * AVG(rele_ar), 1) AS pct_ar
    FROM telemetria
    WHERE timestamp >= ?
    GROUP BY DAYOFWEEK(timestamp), HOUR(timestamp)
    ORDER BY dow ASC, hora ASC
";
$stmt = $conn->prepare($sqlHeat);
$stmt->bind_param('ds', $tOffsetExt, $desde);
$stmt->execute();
$heatmap = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

// 4. Dispersão Quarto x Estufa (amostragem horária, Luz ON vs OFF)
$sqlScatter = "
    SELECT
        DATE_FORMAT(timestamp, '%Y-%m-%d %H:00:00') AS hora_slot,
        ROUND(AVG(CASE WHEN temp_ext > -20 THEN temp_ext + ? END), 2) AS temp_ext,
        ROUND(AVG(temp_int), 2) AS temp_int,
        ROUND(AVG(hum_int), 1) AS hum_int,
        MAX(rele_luz) AS luz_on
    FROM telemetria
    WHERE timestamp >= ? AND temp_ext > -20 AND temp_int > -20
    GROUP BY hora_slot
    ORDER BY hora_slot ASC
    LIMIT 720
";
$stmt = $conn->prepare($sqlScatter);
$stmt->bind_param('ds', $tOffsetExt, $desde);
$stmt->execute();
$scatter = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

// 5. Time-lapse 3D (últimas 24h em blocos de 5 minutos, até 288 pontos)
$desde24h = date('Y-m-d H:i:s', time() - 86400);
$sqlTimelapse = "
    SELECT
        FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(timestamp) / 300) * 300) AS slot,
        ROUND(AVG(temp_int), 2) AS temp_int,
        ROUND(AVG(hum_int), 1) AS hum_int,
        ROUND(AVG(CASE WHEN temp_ext > -20 THEN temp_ext + ? END), 2) AS temp_ext,
        ROUND(AVG(hum_ext), 1) AS hum_ext,
        MAX(rele_luz) AS rele_luz,
        MAX(rele_umid) AS rele_umid,
        MAX(rele_vento) AS rele_vento,
        MAX(rele_exaust) AS rele_exaust,
        MAX(rele_ar) AS rele_ar
    FROM telemetria
    WHERE timestamp >= ?
    GROUP BY FLOOR(UNIX_TIMESTAMP(timestamp) / 300)
    ORDER BY slot ASC
    LIMIT 300
";
$stmt = $conn->prepare($sqlTimelapse);
$stmt->bind_param('ds', $tOffsetExt, $desde24h);
$stmt->execute();
$timelapse = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

// 6. Segurança & Detecção de Anomalias (últimas 72h) + último registro + config_clima
$desde72h = date('Y-m-d H:i:s', time() - (3 * 86400));
$sqlGaps = "
    SELECT UNIX_TIMESTAMP(timestamp) AS ts, timestamp, temp_int, hum_int, temp_ext, rele_ar, rele_luz, rele_umid, rele_exaust, rele_vento, fase
    FROM telemetria
    WHERE timestamp >= ?
    ORDER BY timestamp ASC
";
$stmt = $conn->prepare($sqlGaps);
$stmt->bind_param('s', $desde72h);
$stmt->execute();
$rows72h = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

$gaps = [];
$anomalias = [];
$ciclosCurtosDetalhes = [];
$maiorGapMin = 0;
$ciclosAc72h = 0;
$ciclosCurtosAc = 0;
$prevTs = null;
$prevHum = null;
$prevAr = 0;
$arInicioTs = null;
$arInicioTemp = null;
$picoAtivo = false;
$humBaixaAtiva = false;

foreach ($rows72h as $r) {
    $ts = (int)$r['ts'];
    $tInt = (float)$r['temp_int'];
    $hInt = (float)$r['hum_int'];
    $faseStr = (string)$r['fase'];
    $faseIdx = (stripos($faseStr, 'Pinag') !== false) ? '1' : ((stripos($faseStr, 'Frutific') !== false) ? '2' : '0');
    $tMaxFase = ($configClima && isset($configClima[$faseIdx]['tX'])) ? (float)$configClima[$faseIdx]['tX'] : 28.0;

    if ($prevTs !== null) {
        $diff = $ts - $prevTs;
        if ($diff > 180) {
            $minGap = round($diff / 60, 1);
            if ($minGap > $maiorGapMin) $maiorGapMin = $minGap;
            $gaps[] = [
                'inicio' => date('d/m H:i', $prevTs),
                'fim' => date('d/m H:i', $ts),
                'minutos' => $minGap
            ];
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'conexao',
                'severidade' => ($minGap >= 15) ? 'critico' : 'atencao',
                'titulo' => "Queda de telemetria ({$minGap} min)",
                'detalhe' => "Sem sinal entre " . date('H:i', $prevTs) . " e " . date('H:i', $ts) . "."
            ];
        }
        if ($prevHum !== null && $diff <= 360 && ($prevHum - $hInt) >= 8.0) {
            $queda = round($prevHum - $hInt, 1);
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'umidade',
                'severidade' => 'atencao',
                'titulo' => "Queda brusca de umidade (-{$queda}%)",
                'detalhe' => "Caiu de " . round($prevHum, 1) . "% para " . round($hInt, 1) . "% rapidamente."
            ];
        }
    }

    if ($faseIdx !== '0' && $tInt >= ($tMaxFase + 0.5)) {
        if (!$picoAtivo) {
            $picoAtivo = true;
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'termica',
                'severidade' => ($tInt >= $tMaxFase + 1.2) ? 'critico' : 'atencao',
                'titulo' => "Pico térmico acima da meta ({$tInt}°C)",
                'detalhe' => "Superou o limite de {$tMaxFase}°C na fase {$faseStr}."
            ];
        }
    } else if ($tInt < $tMaxFase) {
        $picoAtivo = false;
    }

    if ($faseIdx !== '0' && $hInt > 0 && $hInt < 85.0) {
        if (!$humBaixaAtiva) {
            $humBaixaAtiva = true;
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'umidade',
                'severidade' => ($hInt < 80.0) ? 'critico' : 'atencao',
                'titulo' => "Umidade crítica abaixo de 85% ({$hInt}%)",
                'detalhe' => "Risco de ressecamento do micélio/cogumelos na fase {$faseStr}."
            ];
        }
    } else if ($hInt >= 88.0) {
        $humBaixaAtiva = false;
    }

    $ar = (int)$r['rele_ar'];
    $tRefAr = ($sensorAr === 'externo' && $r['temp_ext'] !== null && is_numeric($r['temp_ext']))
        ? ((float)$r['temp_ext'] + $tOffsetExt) : $tInt;
    if ($ar === 1 && $prevAr === 0) {
        $ciclosAc72h++;
        $arInicioTs = $ts;
        $arInicioTemp = $tRefAr;
    } elseif ($ar === 0 && $prevAr === 1 && $arInicioTs !== null) {
        $durSec = $ts - $arInicioTs;
        if ($durSec < 300) {
            $ciclosCurtosAc++;
            $durMin = round($durSec / 60, 1);
            $ciclosCurtosDetalhes[] = [
                'inicio' => date('d/m H:i', $arInicioTs),
                'fim' => date('H:i', $ts),
                'duracao_min' => $durMin,
                'temp_inicio' => round($arInicioTemp, 1),
                'temp_fim' => round($tRefAr, 1),
                'fase' => $faseStr
            ];
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'ac',
                'severidade' => 'atencao',
                'titulo' => "Ciclo curto de AC ({$durMin} min)",
                'detalhe' => "Compressor desligou rápido demais."
            ];
        } elseif ($arInicioTemp !== null && ($arInicioTemp - $tRefAr) < 0.2) {
            $durMin = round($durSec / 60, 1);
            $lblSensor = ($sensorAr === 'externo') ? 'quarto' : 'estufa';
            $anomalias[] = [
                'ts' => $ts,
                'hora' => date('d/m H:i', $ts),
                'tipo' => 'ac',
                'severidade' => 'critico',
                'titulo' => "AC sem queda térmica ({$durMin} min)",
                'detalhe' => "Sensor {$lblSensor}: ligou em " . round($arInicioTemp, 1) . "°C e terminou em " . round($tRefAr, 1) . "°C."
            ];
        }
        $arInicioTs = null;
        $arInicioTemp = null;
    }
    $prevAr = $ar;
    $prevHum = $hInt;
    $prevTs = $ts;
}

$ultimo = count($rows72h) > 0 ? $rows72h[count($rows72h) - 1] : null;
if ($ultimo === null) {
    $resUlt = $conn->query("SELECT UNIX_TIMESTAMP(timestamp) AS ts, timestamp, temp_int, hum_int, temp_ext, rele_ar, rele_luz, rele_umid, rele_exaust, rele_vento, fase FROM telemetria ORDER BY timestamp DESC, id DESC LIMIT 1");
    if ($resUlt) $ultimo = $resUlt->fetch_assoc() ?: null;
}
if ($ultimo && $ultimo['temp_ext'] !== null && is_numeric($ultimo['temp_ext'])) {
    $ultimo['temp_ext'] = round((float)$ultimo['temp_ext'] + $tOffsetExt, 2);
}
$anomaliasRecentes = array_slice(array_reverse($anomalias), 0, 30);

// Detalhes das ocorrências de Sensor Quarto Offline no período
$sqlExtOff = "
    SELECT timestamp, temp_ext, temp_int, fase
    FROM telemetria
    WHERE timestamp >= ? AND temp_ext IS NULL
    ORDER BY timestamp DESC
    LIMIT 25
";
$stmt = $conn->prepare($sqlExtOff);
$stmt->bind_param('s', $desde);
$stmt->execute();
$detalhesExtOffline = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

// Episódios agrupados de Picos Críticos (>= 30°C) no período
$sqlCalor = "
    SELECT UNIX_TIMESTAMP(timestamp) AS ts, temp_int, fase
    FROM telemetria
    WHERE timestamp >= ? AND temp_int >= 30.0
    ORDER BY timestamp ASC
";
$stmt = $conn->prepare($sqlCalor);
$stmt->bind_param('s', $desde);
$stmt->execute();
$rowsCalor = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

$detalhesCalorCritico = [];
$epIni = null; $epFim = null; $epMax = 0; $epMin = 0; $epFase = '';
foreach ($rowsCalor as $rc) {
    $tsC = (int)$rc['ts'];
    $tC = (float)$rc['temp_int'];
    if ($epIni === null) {
        $epIni = $tsC; $epFim = $tsC; $epMax = $tC; $epMin = 1; $epFase = $rc['fase'];
    } elseif (($tsC - $epFim) <= 180) {
        $epFim = $tsC;
        $epMin++;
        if ($tC > $epMax) $epMax = $tC;
    } else {
        $detalhesCalorCritico[] = [
            'inicio' => date('d/m H:i', $epIni),
            'fim' => date('d/m H:i', $epFim),
            'minutos' => max(1, (int)round(($epFim - $epIni) / 60) ?: $epMin),
            'max_temp' => round($epMax, 1),
            'fase' => $epFase
        ];
        $epIni = $tsC; $epFim = $tsC; $epMax = $tC; $epMin = 1; $epFase = $rc['fase'];
    }
}
if ($epIni !== null) {
    $detalhesCalorCritico[] = [
        'inicio' => date('d/m H:i', $epIni),
        'fim' => date('d/m H:i', $epFim),
        'minutos' => max(1, (int)round(($epFim - $epIni) / 60) ?: $epMin),
        'max_temp' => round($epMax, 1),
        'fase' => $epFase
    ];
}

$conn->close();

echo json_encode([
    'status' => 'ok',
    'dias' => $dias,
    'resumo' => $resumo,
    'hoje_vs_ontem' => $hojeVsOntem,
    'diario' => $diario,
    'heatmap' => $heatmap,
    'scatter' => $scatter,
    'timelapse' => $timelapse,
    'anomalias' => [
        'total_72h' => count($anomalias),
        'criticas_72h' => count(array_filter($anomalias, fn($a) => $a['severidade'] === 'critico')),
        'itens' => $anomaliasRecentes
    ],
    'seguranca' => [
        'total_gaps_72h' => count($gaps),
        'maior_gap_min' => $maiorGapMin,
        'ultimos_gaps' => array_slice(array_reverse($gaps), 0, 10),
        'ciclos_ac_72h' => $ciclosAc72h,
        'ciclos_curtos_ac_72h' => $ciclosCurtosAc,
        'detalhes_ciclos_curtos_ac' => array_reverse($ciclosCurtosDetalhes),
        'detalhes_ext_offline' => $detalhesExtOffline,
        'detalhes_calor_critico' => array_slice(array_reverse($detalhesCalorCritico), 0, 20),
        'ultimo' => $ultimo,
        'config_clima' => $configClima
    ]
]);

