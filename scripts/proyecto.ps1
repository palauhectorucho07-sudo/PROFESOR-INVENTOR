# PROYECTO: crea o completa la carpeta de un proyecto en la carpeta de datos, y guarda en ella la rubrica, los planos y el modelo de referencia.
# Asi el siguiente alumno del mismo proyecto se corrige con lo mismo (mismo criterio) sin volver a pedirlo.
# Uso: powershell -ExecutionPolicy Bypass -File proyecto.ps1 -Nombre <PROYECTO> [-Rubrica <archivos>] [-Plano <archivos>] [-Referencia <archivos o carpetas>] [-Listar]
#   -Listar: lista los proyectos ya conocidos con lo que tiene cada uno (para reconocer el proyecto de una entrega nueva).
param([string]$Nombre = "", [string[]]$Rubrica = @(), [string[]]$Plano = @(), [string[]]$Referencia = @(), [switch]$Listar)
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$datos = & (Join-Path $aqui 'datos.ps1')
$raiz = Join-Path $datos 'proyectos'
function Cuenta($d) { if (Test-Path -LiteralPath $d) { @(Get-ChildItem -LiteralPath $d -Recurse -File).Count } else { 0 } }
if ($Listar) {
  "CARPETA DE DATOS: $datos"
  $ps = @(Get-ChildItem -LiteralPath $raiz -Directory -ErrorAction SilentlyContinue)
  if (-not $ps.Count) { "No hay ningun proyecto guardado todavia." ; return }
  foreach ($p in $ps) {
    $rec = ''; $fi = Join-Path $p.FullName 'ficha.md'; if (Test-Path -LiteralPath $fi) { $rec = (@(Get-Content -LiteralPath $fi -Encoding UTF8 | Where-Object { $_ -match '^Se reconoce por:' }) | Select-Object -First 1) }
    $h = Join-Path $p.FullName 'historial.md'; $nh = 0; if (Test-Path -LiteralPath $h) { $nh = @(Get-Content -LiteralPath $h -Encoding UTF8 | Where-Object { $_ -match '^\| 20' }).Count }
    "- $($p.Name) | rubrica: $(Cuenta (Join-Path $p.FullName 'rubrica')) archivos | planos: $(Cuenta (Join-Path $p.FullName 'planos')) | referencia: $(Cuenta (Join-Path $p.FullName 'referencia')) | correcciones hechas: $nh | $rec"
  }
  return
}
$Nombre = ($Nombre -replace '[\\/:*?"<>|]', '_').Trim().ToUpper()
if (-not $Nombre) { throw "Falta -Nombre (nombre del proyecto, p. ej. TOLVA DE CARGA)" }
$p = Join-Path $raiz $Nombre
$nuevo = -not (Test-Path -LiteralPath $p)
foreach ($s in '', 'rubrica', 'planos', 'referencia') { $x = Join-Path $p $s; if (-not (Test-Path -LiteralPath $x)) { New-Item -ItemType Directory -Force $x | Out-Null } }
$pl = Join-Path (Split-Path -Parent $aqui) 'plantillas'
foreach ($t in 'ficha.md', 'rubrica.md', 'medidas.md', 'errores.md', 'historial.md') { $d = Join-Path $p $t; if (-not (Test-Path -LiteralPath $d)) { (Get-Content -LiteralPath (Join-Path $pl ("proyecto_" + $t)) -Raw -Encoding UTF8).Replace('{PROYECTO}', $Nombre) | Set-Content -LiteralPath $d -Encoding UTF8 } }
function Guardar($lista, $sub) {
  foreach ($x in $lista) { if (-not $x) { continue }; if (-not (Test-Path -LiteralPath $x)) { "AVISO: no existe $x"; continue }
    $gi = Get-Item -LiteralPath $x; $dest = Join-Path $p $sub
    if ($gi.PSIsContainer) { Copy-Item -LiteralPath $gi.FullName (Join-Path $dest $gi.Name) -Recurse -Force; "guardado en ${sub}: $($gi.Name)\ (carpeta)" }
    else { Copy-Item -LiteralPath $gi.FullName (Join-Path $dest $gi.Name) -Force; "guardado en ${sub}: $($gi.Name)" } }
}
Guardar $Rubrica 'rubrica'; Guardar $Plano 'planos'; Guardar $Referencia 'referencia'
"PROYECTO: $p" + $(if ($nuevo) { " (NUEVO)" } else { " (ya existia)" })
"rubrica: $(Cuenta (Join-Path $p 'rubrica')) archivos | planos: $(Cuenta (Join-Path $p 'planos')) | referencia: $(Cuenta (Join-Path $p 'referencia'))"
