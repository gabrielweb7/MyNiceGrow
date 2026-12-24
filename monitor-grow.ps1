param(
    [string]$BaseUrl = 'https://grow.alquimistasmagicos.com.br/api',
    [ValidateRange(1,10080)][int]$Registros = 60,
    [switch]$Continuo,
    [ValidateRange(30,3600)][int]$IntervaloSegundos = 60,
    [string]$PastaSaida = (Join-Path $PSScriptRoot 'monitor-local')
)

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $PastaSaida | Out-Null

do {
    $agora = [DateTimeOffset]::UtcNow
    $resumo = [ordered]@{ consultado_utc = $agora.ToString('o'); rotas = @{} }
    $consultas = [ordered]@{
        telemetria = "index.php?limit=$Registros&nocache=$($agora.ToUnixTimeSeconds())"
        configuracao = "index.php?get_config=1&nocache=$($agora.ToUnixTimeSeconds())"
        firmware = "fw.php?nocache=$($agora.ToUnixTimeSeconds())"
    }
    foreach ($nome in $consultas.Keys) {
        try {
            $resposta = Invoke-RestMethod -Method Get -Uri "$($BaseUrl.TrimEnd('/'))/$($consultas[$nome])" -TimeoutSec 20
            if ($nome -eq 'telemetria') {
                if ($resposta -isnot [array]) { throw 'Resposta de telemetria inválida.' }
                $linhas = @($resposta)
                $ultimo = $linhas | Select-Object -Last 1
                $idade = if ($ultimo.unix_ts) { [math]::Round(($agora.ToUnixTimeSeconds() - [long]$ultimo.unix_ts) / 60, 1) } else { $null }
                $resumo.rotas[$nome] = @{ ok = $true; quantidade = $linhas.Count; idade_min = $idade; registros = $linhas }
            } else {
                $erroApi = $resposta.error
                $resumo.rotas[$nome] = @{ ok = (($null -eq $erroApi -or [string]$erroApi -in @('', '0')) -and $resposta.status -ne 'error'); dados = $resposta }
            }
        } catch {
            $resumo.rotas[$nome] = @{ ok = $false; erro = 'Falha na consulta ou resposta inválida'; tipo = $_.Exception.GetType().Name }
        }
    }
    $arquivo = Join-Path $PastaSaida ("grow-{0}.json" -f $agora.ToString('yyyyMMdd-HHmmss-fff'))
    $resumo | ConvertTo-Json -Depth 15 | Set-Content -LiteralPath $arquivo -Encoding utf8
    Write-Host "Relatório salvo em $arquivo"
    if ($Continuo) { Start-Sleep -Seconds $IntervaloSegundos }
} while ($Continuo)
