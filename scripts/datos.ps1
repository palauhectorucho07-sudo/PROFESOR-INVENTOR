# Devuelve (y crea si falta) la CARPETA DE DATOS de la skill: proyectos aprendidos (rubrica, planos, referencia, errores) y correcciones.
# No depende de ningun ordenador concreto. Orden: variable de entorno PROFESOR_INVENTOR_DATOS > archivo ruta_datos.txt junto a la skill > Documentos\PROFESOR INVENTOR
$skill = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$d = $env:PROFESOR_INVENTOR_DATOS
$cfg = Join-Path $skill 'ruta_datos.txt'
if (-not $d -and (Test-Path -LiteralPath $cfg)) { $d = (Get-Content -LiteralPath $cfg -Encoding UTF8 | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith('#') } | Select-Object -First 1); if ($d) { $d = $d.Trim().Trim('"') } }
if (-not $d) { $d = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'PROFESOR INVENTOR' }
foreach ($s in '', 'proyectos', 'correcciones') { $x = Join-Path $d $s; if (-not (Test-Path -LiteralPath $x)) { New-Item -ItemType Directory -Force $x | Out-Null } }
$g = Join-Path $d 'errores_generales.md'
if (-not (Test-Path -LiteralPath $g)) { Copy-Item -LiteralPath (Join-Path $skill 'plantillas\errores_generales.md') $g }
$c = Join-Path $d 'criterios_profesora.md'
if (-not (Test-Path -LiteralPath $c)) { Copy-Item -LiteralPath (Join-Path $skill 'plantillas\criterios_profesora.md') $c }
(Resolve-Path -LiteralPath $d).Path
