<?php
date_default_timezone_set('America/Sao_Paulo');
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

function lerTxtStatus($nome, $padrao = '') {
    $locais = [
        __DIR__ . '/' . $nome,
        __DIR__ . '/../grow.alquimistasmagicos.com.br/api/' . $nome,
        __DIR__ . '/../../grow.alquimistasmagicos.com.br/api/' . $nome,
        __DIR__ . '/../api/' . $nome
    ];
    foreach ($locais as $l) {
        if (file_exists($l)) {
            $c = trim(@file_get_contents($l));
            if ($c !== '') return $c;
        }
    }
    return $padrao;
}

$fwPlaca = lerTxtStatus("fw_status.txt", "0");
$board = lerTxtStatus("board_model.txt", "ESP32-C3");
$pastaBin = (stripos($board, 'C3') !== false) ? "esp32.esp32.esp32c3" : "esp32.esp32.esp32s3";
$candidatos_bin = [
    __DIR__ . "/../build/" . $pastaBin . "/esp32c3.ino.bin",
    __DIR__ . "/../../build/" . $pastaBin . "/esp32c3.ino.bin",
    __DIR__ . "/../grow.alquimistasmagicos.com.br/build/" . $pastaBin . "/esp32c3.ino.bin"
];
$binPath = null;
$maiorMtime = 0;
foreach ($candidatos_bin as $c) {
    if (file_exists($c)) {
        $mt = (int)@filemtime($c);
        if ($mt > $maiorMtime) {
            $maiorMtime = $mt;
            $binPath = $c;
        }
    }
}
$fwNuvem = $binPath ? (string)filemtime($binPath) : "0";
if ((int)$fwPlaca > time() + 300 && (int)$fwNuvem > 0) {
    $fwPlaca = $fwNuvem;
}
$fwError = lerTxtStatus("fw_error.txt", "0");

function lerVersaoFirmwareNuvem() {
    $candidatos = [
        __DIR__ . '/../build/version.json',
        __DIR__ . '/../../build/version.json',
        __DIR__ . '/../grow.alquimistasmagicos.com.br/build/version.json'
    ];
    foreach ($candidatos as $arquivo) {
        if (!is_file($arquivo)) continue;
        $rawJson = preg_replace('/^\xEF\xBB\xBF/', '', (string)@file_get_contents($arquivo));
        $dados = json_decode($rawJson, true);
        if (!is_array($dados) || empty($dados['versao'])) continue;
        if (preg_match('/^v?(\\d+)$/i', trim((string)$dados['versao']), $m)) return 'v' . $m[1];
    }
    return '--';
}

$gitHash = 'Desconhecido';
foreach ([__DIR__ . '/../.git', __DIR__ . '/../../.git'] as $gitDir) {
    $headFile = $gitDir . '/HEAD';
    if (!is_file($headFile)) continue;
    $head = trim((string)@file_get_contents($headFile));
    if (strpos($head, 'ref: ') === 0) {
        $ref = trim(substr($head, 5));
        $refFile = $gitDir . '/' . $ref;
        if (is_file($refFile)) {
            $hash = trim((string)@file_get_contents($refFile));
            if ($hash !== '') { $gitHash = substr($hash, 0, 7); break; }
        }
        $packed = $gitDir . '/packed-refs';
        if (is_file($packed)) {
            foreach (@file($packed, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
                if ($line[0] === '#' || $line[0] === '^') continue;
                $parts = explode(' ', $line, 2);
                if (count($parts) === 2 && trim($parts[1]) === $ref) { $gitHash = substr(trim($parts[0]), 0, 7); break 2; }
            }
        }
    } elseif (preg_match('/^[0-9a-f]{7,40}$/i', $head)) {
        $gitHash = substr($head, 0, 7);
        break;
    }
}

$modoLuz = (int)lerTxtStatus("modo_luz.txt", "0");
$modoUmid = (int)lerTxtStatus("modo_umid.txt", "0");
$modoVento = (int)lerTxtStatus("modo_vento.txt", "0");
$modoExaust = (int)lerTxtStatus("modo_exaust.txt", "0");
$modoAr = (int)lerTxtStatus("modo_ar.txt", "0");
$modoVentoExt = (int)lerTxtStatus("modo_vento_ext.txt", "0");
$vFirmware = lerTxtStatus("vFirmware.txt", "--");
$canRollback = (int)lerTxtStatus("can_rollback.txt", "0");

$vFirmwareNuvem = $binPath ? lerVersaoFirmwareNuvem() : '--';

echo json_encode([
    "placa" => $fwPlaca,
    "nuvem" => $fwNuvem,
    "error" => $fwError,
    "gitHash" => $gitHash,
    "modoLuz" => $modoLuz,
    "modoUmid" => $modoUmid,
    "modoVento" => $modoVento,
    "modoExaust" => $modoExaust,
    "modoAr" => $modoAr,
    "modoVentoExt" => $modoVentoExt,
    "vFirmware" => $vFirmware,
    "board" => $board,
    "canRollback" => $canRollback,
    "vFirmwareNuvem" => $vFirmwareNuvem
]);


