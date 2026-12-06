# Funciones comunes para localizar la entrega de un alumno a partir de sus correcciones guardadas.
# La web identifica cada entrega con una huella (SHA-256 de su ruta original en minusculas), la misma que usa backend\comun.ps1.
# Se carga con:  . scripts\entregas.ps1
$datos = [string](@(& (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'datos.ps1')) | Select-Object -Last 1)

function HuellaEntrega([string]$s) {
  $b = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($s.ToLowerInvariant()))
  -join ($b | ForEach-Object { $_.ToString('x2') })
}
function EntradaDe([string]$dir) {
  $f = Join-Path $dir 'RESUMEN.md'
  if (-not (Test-Path -LiteralPath $f)) { return '' }
  if ([IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) -match 'Entrada:\s*([^|\r\n]+)') { return $Matches[1].Trim() }
  ''
}
function ClaveDe([string]$dir) { $e = EntradaDe $dir; HuellaEntrega $(if ($e) { $e } else { Split-Path -Leaf $dir }) }
# Carpetas de correccion (de un proyecto o de todos), de la mas nueva a la mas antigua
function CarpetasCorreccion([string]$proyecto = '') {
  $base = Join-Path $datos 'correcciones'
  $proyectos = if ($proyecto) { @(Get-Item -LiteralPath (Join-Path $base $proyecto) -ErrorAction SilentlyContinue) } else { @(Get-ChildItem -LiteralPath $base -Directory -ErrorAction SilentlyContinue) }
  $todas = foreach ($p in $proyectos) { Get-ChildItem -LiteralPath $p.FullName -Directory -ErrorAction SilentlyContinue }
  @($todas | Sort-Object { if ($_.Name -match '_(\d{8}_\d{6})$') { $Matches[1] } else { $_.LastWriteTime.ToString('yyyyMMdd_HHmmss') } } -Descending)
}
function CorreccionesDeHuella([string]$hash) {
  if ($hash -notmatch '^[0-9a-f]{64}$') { throw 'Identificador de entrega no valido.' }
  @(CarpetasCorreccion | Where-Object { (ClaveDe $_.FullName) -eq $hash })
}
