# CORREGIR (un solo comando): carpeta, .zip, pieza .ipt o ensamblaje .iam de un alumno -> RESUMEN.md con TODO lo automatico ya marcado.
# Copias en TEMP; no toca los originales. Hace: piezas (corregir_carpeta.ps1) + cada ensamblaje (corregir_ensamblaje.ps1) + RESUMEN.md.
# Uso: powershell -ExecutionPolicy Bypass -File corregir.ps1 -Ruta <carpeta|.zip|.ipt|.iam> -Proyecto <NOMBRE> [-Plano <pdf|png>...] [-Referencia <.ipt|.iam|.zip|carpeta>...] [-SinGeometria]
# No depende de ningun ordenador concreto: los datos (proyectos aprendidos y correcciones) van a la carpeta que da datos.ps1.
param([Parameter(Mandatory=$true)][string]$Ruta, [string[]]$Plano = @(), [string[]]$Referencia = @(), [string]$Proyecto = "SIN_PROYECTO", [switch]$SinGeometria, [string]$Destino = "")
$ErrorActionPreference = 'Stop'
$datos = & (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'datos.ps1')
$Proyecto = ($Proyecto -replace '[\\/:*?"<>|]', '_').Trim(); if (-not $Proyecto) { $Proyecto = 'SIN_PROYECTO' }
if (-not $Destino) { $Destino = Join-Path $datos ("correcciones\" + $Proyecto) }
Set-Location $env:TEMP
# CANDADO: dos correcciones a la vez (otra ventana, otra sesion de Claude) se pisan en Inventor y fallan las dos.
# Si ya hay una en marcha, esta espera su turno (hasta 60 min). Si la otra murio sin soltarlo, se recoge igual.
$candado = New-Object System.Threading.Mutex($false, 'Global\profesor-inventor-corregir')
$tengo = $false
try { $tengo = $candado.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $tengo = $true }
if (-not $tengo) { Write-Host "Hay otra correccion de Inventor en marcha: espero a que termine (max. 60 min)..."
  try { $tengo = $candado.WaitOne([TimeSpan]::FromMinutes(60)) } catch [System.Threading.AbandonedMutexException] { $tengo = $true }
  if (-not $tengo) { throw "Otra correccion de Inventor lleva mas de 60 min en marcha. Esperala o cierrala y repite." } }
$sw = [Diagnostics.Stopwatch]::StartNew(); $t0 = Get-Date
Add-Type -AssemblyName System.IO.Compression.FileSystem
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path -LiteralPath $Ruta)) { throw "No existe: $Ruta" }
$Ruta = (Resolve-Path -LiteralPath $Ruta).Path
$esDir = (Get-Item -LiteralPath $Ruta).PSIsContainer
$ext = [IO.Path]::GetExtension($Ruta).ToLower()
if (-not $esDir -and $ext -notin '.zip', '.ipt', '.iam') { throw "Ruta: carpeta, .zip, .ipt o .iam" }
$base = ([IO.Path]::GetFileNameWithoutExtension($Ruta.TrimEnd('\')) -replace '[^A-Za-z0-9_-]', '_')
$W = Join-Path $env:TEMP ("correccion_inventor\" + $base + "_" + (Get-Date -Format 'HHmmss')); New-Item -ItemType Directory $W | Out-Null
$excl = '\\(OldVersions|Design Data)\\'
# modelo de referencia de la profesora: se copian sus .ipt/.zip a una carpeta de trabajo (los .iam se listan para el agente)
$dirRef = ''; $refIam = @()
foreach ($x in $Referencia) { if (-not $x -or -not (Test-Path -LiteralPath $x)) { continue }
  if (-not $dirRef) { $dirRef = Join-Path $W 'referencia'; New-Item -ItemType Directory $dirRef | Out-Null }
  $gi = Get-Item -LiteralPath $x
  $fs = if ($gi.PSIsContainer) { @(Get-ChildItem -LiteralPath $gi.FullName -Recurse -File | Where-Object { $_.FullName -notmatch $excl -and $_.Extension -match '^\.(ipt|zip|iam)$' }) } else { @($gi) }
  foreach ($f in $fs) { if ($f.Extension -ieq '.iam') { $refIam += $f.FullName; continue }; $d = Join-Path $dirRef $f.Name; $n = 2; while (Test-Path -LiteralPath $d) { $d = Join-Path $dirRef ($f.BaseName + "_$n" + $f.Extension); $n++ }; Copy-Item -LiteralPath $f.FullName $d } }

# 1) normalizar la entrada: carpeta de piezas y lista de ensamblajes
$carpeta = $null; $iams = @()
if ($esDir) { $carpeta = $Ruta }
elseif ($ext -eq '.zip') {
  $carpeta = Join-Path $W 'origen'; New-Item -ItemType Directory $carpeta | Out-Null
  $z = [IO.Compression.ZipFile]::OpenRead($Ruta)
  try { foreach ($e in $z.Entries) { if (-not $e.Name -or $e.FullName -match '(^|[\\/])\.\.([\\/]|$)' -or [IO.Path]::IsPathRooted($e.FullName)) { continue }
      $d = Join-Path $carpeta ($e.FullName -replace '/', '\'); New-Item -ItemType Directory -Force (Split-Path -Parent $d) | Out-Null
      $fs = [IO.File]::Create($d); $st = $e.Open(); $st.CopyTo($fs); $st.Close(); $fs.Close() } } finally { $z.Dispose() }
}
elseif ($ext -eq '.ipt') { $carpeta = Join-Path $W 'entrada'; New-Item -ItemType Directory $carpeta | Out-Null; Copy-Item -LiteralPath $Ruta $carpeta }
else { $iams = @($Ruta) }
if ($carpeta) {
  $iams = @(Get-ChildItem -LiteralPath $carpeta -Recurse -File -Filter *.iam -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $excl } | ForEach-Object FullName)
  $hayIpt = @(Get-ChildItem -LiteralPath $carpeta -Recurse -File -Filter *.ipt -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $excl }).Count
} else { $hayIpt = 0 }

# 2) piezas
$sal = @(); $dirPiezas = ''; $errPiezas = ''
if ($hayIpt) {
  $args2 = @{ Carpeta = $carpeta; Proyectos = $dirRef; Salida = (Join-Path $W 'piezas'); PlanoExtra = @($Plano | ForEach-Object { (Resolve-Path -LiteralPath $_).Path }) }; if ($SinGeometria) { $args2.SinGeometria = $true }
  $dirPiezas = Join-Path $W 'piezas'
  try { $sal = @(& (Join-Path $aqui 'corregir_carpeta.ps1') @args2) } catch { $errPiezas = "ERROR: corregir_carpeta.ps1 fallo: " + $_.Exception.Message }
}
# 3) ensamblajes
$ens = @(); $k = 0
foreach ($iam in $iams) { $k++
  $o = @(); $errE = ''
  try { $o = @(& (Join-Path $aqui 'corregir_ensamblaje.ps1') -Ensamblaje $iam -Salida (Join-Path $W ("ensamblaje_" + $k))) } catch { $errE = $_.Exception.Message }
  $infE = Join-Path $W ("ensamblaje_" + $k + "\informe_ensamblaje.md")
  if ($errE) { try { New-Item -ItemType Directory -Force (Split-Path -Parent $infE) | Out-Null; Add-Content -LiteralPath $infE -Value ("ERROR: el script del ensamblaje fallo: " + $errE) -Encoding UTF8 } catch {} }
  $ens += [pscustomobject]@{ Iam = $iam; Informe = $infE; Avisos = @($o | Where-Object { $_ -match '^\[' }); Error = $errE }
}

# 4) RESUMEN.md: lo que el profesor lee primero (una sola lectura)
$R = New-Object System.Collections.ArrayList
function Seccion($archivo, $desde, $hasta) { $r = @(); $on = $false; if (-not (Test-Path -LiteralPath $archivo)) { return @("- ERROR: no se genero $archivo (las piezas no se pudieron leer; mira la linea ERROR de abajo)") }; foreach ($x in (Get-Content -LiteralPath $archivo -Encoding UTF8)) { if ($x -like "$hasta*") { $on = $false }; if ($on -and $x) { $r += $x }; if ($x -like "$desde*") { $on = $true } }; return $r }
[void]$R.Add("# RESUMEN de la correccion automatica"); [void]$R.Add("Proyecto: $Proyecto | Entrada: $Ruta | carpeta de trabajo: $W")
[void]$R.Add("Modelo de referencia: " + $(if ($dirRef -or $refIam.Count) { "si (" + @(Get-ChildItem -LiteralPath $dirRef -File -ErrorAction SilentlyContinue).Count + " piezas/zip" + $(if ($refIam.Count) { "; ensamblajes: " + ($refIam -join ', ') } else { '' }) + ")" } else { "NO: se corrige solo con el plano" }))
[void]$R.Add("Etiquetas: [MAL] resta | [DUDA] no resta hasta verificarlo | [SOBRA] quitaria | [FALTA] anadiria | [NOTA] informativo. R1 a R4 = criterios de la rubrica; E1 a E4 = ensamblaje.")
if ($dirPiezas) {
  $inf = Join-Path $dirPiezas 'informe_carpeta.md'
  [void]$R.Add(""); [void]$R.Add("## Planos e inventario"); foreach ($l in (Seccion $inf '## 1.' '## 3.')) { [void]$R.Add($l) }
  [void]$R.Add(""); [void]$R.Add("## Piezas (la 'nota prelim.' es solo un RECUENTO con puntos genericos de bocetos y operaciones; NO es la nota: la nota sale de la rubrica del proyecto)"); foreach ($l in (Seccion $inf '## 3.' '## 4.')) { [void]$R.Add($l) }
  # Avisos COMPACTOS (ahorra tokens): sin coordenadas de lineas sueltas (estan en por_pieza\*.md) y los avisos del mismo tipo de una pieza en UNA linea.
  [void]$R.Add(""); [void]$R.Add("## Avisos automaticos por pieza, compactos (detalle con lineas sueltas, arbol e iProperties en $dirPiezas\por_pieza\<pieza>.md)")
  $norma = @(); $avisosTodos = New-Object System.Collections.ArrayList; $nPiezasProp = 0; $pzR1 = 0; $pzR4 = 0; $pzLimpias = @()
  foreach ($pf in (Get-ChildItem (Join-Path $dirPiezas 'por_pieza') -Filter *.md)) { $l = @(Get-Content -LiteralPath $pf.FullName -Encoding UTF8)
    if (@($l | Where-Object { $_.StartsWith('PIEZA DE NORMA') }).Count) { $norma += $pf.BaseName; continue }
    $nPiezasProp++
    $a = @($l | Where-Object { $_.StartsWith('- [') }); foreach ($x in $a) { [void]$avisosTodos.Add($x) }
    if (-not $a.Count) { $pzLimpias += $pf.BaseName; continue }
    $np = ''; foreach ($x in ($l | Where-Object { $_.StartsWith('NOTA PRELIMINAR') })) { $np = ($x -replace '^NOTA PRELIMINAR AUTOMATICA = ', '' -replace '\s*\(.*$', '') }
    [void]$R.Add("### " + $pf.BaseName + $(if ($np) { " (recuento $np)" } else { '' }))
    $r1 = @($a | Where-Object { $_ -match '^\- \[MAL R1\].*sin restringir' }); $r4h = @($a | Where-Object { $_ -match '^\- \[DUDA R4\].*Agujero' })
    if ($r1.Count) { $pzR1++; [void]$R.Add("- [MAL R1] $($r1.Count) boceto(s) sin restringir: " + (($r1 | ForEach-Object { if ($_ -match '-> (\S+):') { $Matches[1] } }) -join ', ')) }
    if ($r4h.Count) { $pzR4++; [void]$R.Add("- [DUDA R4] $($r4h.Count) circulo(s) cortado(s) con extrusion en vez de Agujero: " + (($r4h | ForEach-Object { if ($_ -match 'Op \d+ (\S+) ->') { $Matches[1] } }) -join ', ')) }
    foreach ($x in ($a | Where-Object { $r1 -notcontains $_ -and $r4h -notcontains $_ })) { [void]$R.Add(($x -replace ' Sueltas: .*$', '')) } }
  if ($pzLimpias.Count) { [void]$R.Add("### Sin avisos automaticos ($($pzLimpias.Count)): " + ($pzLimpias -join ', ')) }
  if ($norma.Count) { [void]$R.Add("### Piezas de NORMA (Centro de contenido / Generador de estructuras; no se corrigen pero SI cuentan para ver si falta alguna del plano): $($norma.Count)"); [void]$R.Add("- " + (($norma | ForEach-Object { $_ -replace ' \d{9,}$', '' } | Group-Object | ForEach-Object { "$($_.Name) x$($_.Count)" }) -join '; ')) }
}
foreach ($e in $ens) { [void]$R.Add(""); [void]$R.Add("## Ensamblaje: " + $e.Iam + " (informe completo: " + $e.Informe + ")")
  $cab = ''; if (Test-Path -LiteralPath $e.Informe) { $cab = @(Get-Content -LiteralPath $e.Informe -Encoding UTF8 | Where-Object { $_ -match '^## Ensamblaje principal:' }) | Select-Object -First 1 }; if ($cab) { [void]$R.Add("- " + ($cab -replace '^## ', '')) }
  $rep = @($e.Avisos | Where-Object { $_ -match 'aparece (\d+) veces y no hay Patron' }); $otros = @($e.Avisos | Where-Object { $rep -notcontains $_ })
  foreach ($x in $otros) { [void]$R.Add("- $x") }
  if ($rep.Count) { [void]$R.Add("- [DUDA E4] $($rep.Count) piezas repetidas colocadas sin Patron: " + (($rep | ForEach-Object { if ($_ -match '\] (\S+) aparece (\d+)') { "$($Matches[1]) x$($Matches[2])" } } | Select-Object -Unique) -join '; ')) }
  if (-not $e.Avisos.Count) { [void]$R.Add("- sin avisos automaticos") } }
# Patrones globales: lo que afecta a casi todo se dice UNA vez (el agente no lo repite pieza a pieza)
if ($dirPiezas -or $ens.Count) {
  $G = New-Object System.Collections.ArrayList
  if ($nPiezasProp) { [void]$G.Add("- Piezas propias con algun boceto sin restringir: $pzR1 de $nPiezasProp"); [void]$G.Add("- Piezas propias con circulos cortados con extrusion (en vez de Agujero): $pzR4 de $nPiezasProp") }
  $sinRestr = @($ens | Where-Object { (Test-Path -LiteralPath $_.Informe) -and ((Get-Content -LiteralPath $_.Informe -Raw -Encoding UTF8) -match '## Ensamblaje principal: \d+ ocurrencias, 0 restricciones, 0 uniones') })
  if ($ens.Count) { [void]$G.Add("- Ensamblajes con 0 restricciones y 0 uniones: $($sinRestr.Count) de $(@($ens).Count)") }
  $idx = [Math]::Max(0, $R.IndexOf("Etiquetas: [MAL] resta | [DUDA] no resta hasta verificarlo | [SOBRA] quitaria | [FALTA] anadiria | [NOTA] informativo. R1 a R4 = criterios de la rubrica; E1 a E4 = ensamblaje.") + 1)
  $R.Insert($idx, ""); $R.Insert($idx + 1, "## Patrones globales (si afectan a casi todo, se dicen UNA vez en la correccion y los agentes no los repiten)"); $j = $idx + 2; foreach ($g in $G) { $R.Insert($j, $g); $j++ }
}
# 4b) autocomprobacion: el programa verifica su propio resultado antes de entregarlo (si algo falla, lo dice; nunca entrega "todo bien" sin mirar)
$nMd = 0; $nNorma = 0; if ($dirPiezas) { $nMd = @(Get-ChildItem (Join-Path $dirPiezas 'por_pieza') -Filter *.md -ErrorAction SilentlyContinue).Count; $nNorma = @($norma | Where-Object { $_ }).Count }
$txtR = ($R -join "`n"); if (-not $avisosTodos) { $avisosTodos = @() }
$malR1 = @($avisosTodos | Where-Object { "$_".StartsWith('- [MAL R1]') -and "$_" -match 'sin restringir' })
$txtPz = ''; if ($dirPiezas) { $txtPz = (@(Get-ChildItem (Join-Path $dirPiezas 'por_pieza') -Filter *.md -ErrorAction SilentlyContinue | ForEach-Object { Get-Content -LiteralPath $_.FullName -Raw -Encoding UTF8 }) -join "`n") }
$notas = @([regex]::Matches($txtPz, 'NOTA PRELIMINAR AUTOMATICA = ([0-9]+(?:[.,][0-9]+)?) / 10') | ForEach-Object { [double]($_.Groups[1].Value -replace ',', '.') })
$vivos = @(Get-CimInstance Win32_Process -Filter "Name='Inventor.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'Embedding' -and $_.CreationDate -gt $t0 })
$sinInf = @($ens | Where-Object { -not (Test-Path -LiteralPath $_.Informe) -or ((Get-Content -LiteralPath $_.Informe -Raw -Encoding UTF8) -match 'ERROR:|SEGURIDAD:') })
if ($errPiezas) { [void]$R.Add("- $errPiezas") }
$chk = @(
  @(($nMd -eq $hayIpt), "piezas corregidas: $nMd de $hayIpt"),
  @((($txtR -notmatch 'NO SE PUDO ABRIR|no se abre|ERROR:') -and ($txtPz -notmatch 'NO SE PUDO ABRIR|no se abre') -and -not $errPiezas), 'todas las piezas se abrieron sin error'),
  @(($malR1.Count -eq @($malR1 | Where-Object { $_ -match 'Sueltas:' }).Count), "cada boceto sin restringir dice que lineas o arcos estan sueltos ($($malR1.Count) bocetos)"),
  @(($notas.Count -eq ($nMd - $nNorma) -and @($notas | Where-Object { $_ -lt 0 -or $_ -gt 10 }).Count -eq 0), "cada pieza tiene nota preliminar entre 0 y 10 ($($notas.Count) notas)"),
  @(($sinInf.Count -eq 0), "informes de ensamblaje completos y sin errores: $(@($ens).Count - $sinInf.Count) de $(@($ens).Count)" + $(if ($sinInf.Count) { " (revisar: " + (($sinInf | ForEach-Object { Split-Path -Leaf $_.Iam }) -join ', ') + ")" } else { '' })),
  @(($vivos.Count -eq 0), 'no queda ningun Inventor oculto abierto por este programa'))
[void]$R.Add(""); [void]$R.Add("## Autocomprobacion del programa (revisa su propio resultado)")
foreach ($c in $chk) { [void]$R.Add($(if ($c[0]) { "- OK: " } else { "- FALLO: " }) + $c[1]) }
if (@($chk | Where-Object { -not $_[0] }).Count) { [void]$R.Add("- ATENCION: la autocomprobacion ha fallado; no te fies de esta correccion hasta repetirla o revisar a mano lo marcado FALLO.") }
if (-not $dirPiezas -and -not $ens.Count) { [void]$R.Add("- FALLO: no habia nada que corregir (ni piezas ni ensamblajes).") }
[void]$R.Add(""); [void]$R.Add("Tiempo: " + [math]::Round($sw.Elapsed.TotalSeconds) + " s")
$res = Join-Path $W 'RESUMEN.md'
# 5) copia permanente de lo importante (sin los .ipt/.iam del alumno) en la carpeta del proyecto, para que nada se pierda al limpiar TEMP
$guardado = ''
try {
  $dd = Join-Path $Destino ($base + "_" + (Get-Date -Format 'yyyyMMdd_HHmmss')); New-Item -ItemType Directory -Force $dd | Out-Null
  if ($dirPiezas) {
    if (Test-Path (Join-Path $dirPiezas 'por_pieza')) { Copy-Item -LiteralPath (Join-Path $dirPiezas 'por_pieza') (Join-Path $dd 'por_pieza') -Recurse -Force }
    if (Test-Path (Join-Path $dirPiezas 'informe_carpeta.md')) { Copy-Item -LiteralPath (Join-Path $dirPiezas 'informe_carpeta.md') $dd -Force }
    if (Test-Path (Join-Path $dirPiezas 'planos')) { Copy-Item -LiteralPath (Join-Path $dirPiezas 'planos') (Join-Path $dd 'planos') -Recurse -Force }
  }
  foreach ($e in $ens) { if (Test-Path -LiteralPath $e.Informe) { $n = Split-Path -Leaf (Split-Path -Parent $e.Informe); New-Item -ItemType Directory -Force (Join-Path $dd $n) | Out-Null; Copy-Item -LiteralPath $e.Informe (Join-Path $dd $n) -Force } }
  $guardado = $dd
} catch { $guardado = '' }
if ($guardado) { [void]$R.Add("Copia permanente guardada en: $guardado") } else { [void]$R.Add("AVISO: no se pudo guardar la copia permanente en $Destino (los resultados siguen en $W)") }
Set-Content -LiteralPath $res -Value $R -Encoding UTF8
if ($guardado) { Copy-Item -LiteralPath $res $guardado -Force }
try { if ($tengo) { $candado.ReleaseMutex() } } catch {}
"RESUMEN: $res"
$R
