# CORREGIR CARPETA (un comando): prepara todo lo que el profesor necesita para corregir una carpeta de un alumno (planos + piezas).
# Trabaja SIEMPRE sobre COPIAS en TEMP; no abre ni modifica los originales. Inventor oculto y nuevo (lo comprueban los scripts de la biblioteca).
# Uso: powershell -ExecutionPolicy Bypass -File corregir_carpeta.ps1 -Carpeta <carpeta o .zip del alumno> [-Proyectos <carpeta del profesor>] [-SinGeometria]
# Deja en <TEMP>\correccion_inventor\<nombre>_<hora>\ : informe_carpeta.md, por_pieza\*.md (uno por pieza), planos\<pdf>\pag_NN.png,
#   piezas_resumen.txt, modelos_profesor_resumen.txt, comparacion\*.txt
param([Parameter(Mandatory=$true)][string]$Carpeta,
      [string]$Proyectos = "",   # carpeta con el MODELO DE REFERENCIA de la profesora (.ipt o .zip); vacia = se corrige solo con el plano
      [switch]$SinGeometria, [string]$Salida = "", [string[]]$PlanoExtra = @())   # PlanoExtra: planos (pdf/png/jpg) que el alumno no ha puesto en la carpeta
$ErrorActionPreference = 'Stop'
Set-Location $env:TEMP
$sw = [Diagnostics.Stopwatch]::StartNew()
Add-Type -AssemblyName System.IO.Compression.FileSystem
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$rub = @{ R1_POR_BOCETO = 1; R1_MAX = 4; R3_POR_OPERACION = 0.5; R3_MAX = 2 }   # puntos de la rubrica: se cambian en references\rubrica.txt
$rubF = Join-Path $aqui '..\references\rubrica.txt'; if (Test-Path -LiteralPath $rubF) { foreach ($l in (Get-Content -LiteralPath $rubF)) { if ($l -match '^\s*(\w+)\s*=\s*([0-9]+(?:[.,][0-9]+)?)') { $rub[$Matches[1]] = [double]($Matches[2] -replace ',', '.') } } }
$lib = $aqui   # estudiar_carpeta, comparar_geometria y pdf_a_png van en la misma carpeta (la skill es independiente)
foreach ($s in 'estudiar_carpeta.ps1', 'comparar_geometria.ps1', 'pdf_a_png.ps1') { if (-not (Test-Path -LiteralPath (Join-Path $lib $s))) { throw "Falta $s en $lib" } }
if (-not (Test-Path -LiteralPath $Carpeta)) { throw "No existe: $Carpeta" }
$Carpeta = (Resolve-Path -LiteralPath $Carpeta).Path
$esDir = (Get-Item -LiteralPath $Carpeta).PSIsContainer
if (-not $esDir -and $Carpeta -notmatch '\.zip$') { throw "Carpeta: indica una carpeta o un .zip" }
$base = ([IO.Path]::GetFileName($Carpeta.TrimEnd('\')) -replace '\.zip$', '' -replace '[^A-Za-z0-9_-]', '_')
if (-not $Salida) { $Salida = Join-Path $env:TEMP ("correccion_inventor\" + $base + "_" + (Get-Date -Format 'HHmmss')) }
$w = [IO.Path]::GetFullPath($Salida); if (Test-Path -LiteralPath $w) { throw "La carpeta de salida ya existe: $w" }
New-Item -ItemType Directory $w | Out-Null
$excl = '\\(OldVersions|Design Data)\\'

function Extraer-Entrada($zipRuta, $entrada, $destino) {
  $z = [IO.Compression.ZipFile]::OpenRead($zipRuta)
  try { $e = $z.Entries | Where-Object { $_.FullName -eq $entrada } | Select-Object -First 1
        if (-not $e) { return $false }
        $fs = [IO.File]::Create($destino); $st = $e.Open(); $st.CopyTo($fs); $st.Close(); $fs.Close(); return $true } finally { $z.Dispose() }
}

# 0) origen (carpeta o zip)
$origen = $Carpeta
if (-not $esDir) {
  $origen = Join-Path $w 'origen'; New-Item -ItemType Directory $origen | Out-Null
  $z = [IO.Compression.ZipFile]::OpenRead($Carpeta)
  try { foreach ($e in $z.Entries) {
      if (-not $e.Name) { continue }
      if ($e.FullName -match '(^|[\\/])\.\.([\\/]|$)' -or [IO.Path]::IsPathRooted($e.FullName)) { continue }
      $dest = Join-Path $origen ($e.FullName -replace '/', '\'); New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
      $fs = [IO.File]::Create($dest); $st = $e.Open(); $st.CopyTo($fs); $st.Close(); $fs.Close() } } finally { $z.Dispose() }
}
$origenN = $origen.TrimEnd('\') + '\'

# 1) inventario
$todos = @(Get-ChildItem -LiteralPath $origen -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $excl })
$ipts = @($todos | Where-Object { $_.Extension -ieq '.ipt' })
$pdfs = @($todos | Where-Object { $_.Extension -ieq '.pdf' })
$imgs = @($todos | Where-Object { $_.Extension -match '^\.(png|jpe?g)$' })
$idws = @($todos | Where-Object { $_.Extension -ieq '.idw' })
$iams = @($todos | Where-Object { $_.Extension -ieq '.iam' })
foreach ($x in $PlanoExtra) { if ($x -and (Test-Path -LiteralPath $x -PathType Leaf)) { $fi = Get-Item -LiteralPath $x; if ($fi.Extension -ieq '.pdf') { $pdfs += $fi } else { $imgs += $fi } } }
if (-not $ipts.Count) { throw "No hay ningun .ipt en la carpeta." }
function Rel($f) { if ($f.FullName.StartsWith($origenN, [StringComparison]::OrdinalIgnoreCase)) { $f.FullName.Substring($origenN.Length) } else { $f.FullName } }

# copias planas de las piezas (sin tocar originales)
$pz = Join-Path $w 'piezas'; New-Item -ItemType Directory $pz | Out-Null
$planas = @()
foreach ($f in $ipts) {
  $n = $f.Name; $k = 2
  if (Test-Path -LiteralPath (Join-Path $pz $n)) { $n = $f.Directory.Name + '__' + $f.Name }
  while (Test-Path -LiteralPath (Join-Path $pz $n)) { $n = [IO.Path]::GetFileNameWithoutExtension($f.Name) + "_$k.ipt"; $k++ }
  Copy-Item -LiteralPath $f.FullName (Join-Path $pz $n)
  $planas += [pscustomobject]@{ Plana = $n; Original = (Rel $f) }
}

# 2) planos PDF -> PNG
$planos = @()
foreach ($p in $pdfs) {
  $o = Join-Path $w ('planos\' + ($p.BaseName -replace '[^A-Za-z0-9_-]', '_'))
  # Planos de la profesora (fuera de la entrega): cache en <carpeta del PDF>\png\<nombre>; se convierten UNA vez y se reutilizan con cada alumno.
  $deFuera = -not $p.FullName.StartsWith($origenN, [StringComparison]::OrdinalIgnoreCase)
  if ($deFuera) { $c = Join-Path $p.DirectoryName ('png\' + ($p.BaseName -replace '[^A-Za-z0-9_-]', '_'))
    $pngC = @(Get-ChildItem -LiteralPath $c -Filter *.png -ErrorAction SilentlyContinue)
    if ($pngC.Count -and (@($pngC | Sort-Object LastWriteTime)[0].LastWriteTime -ge $p.LastWriteTime)) { $planos += [pscustomobject]@{ Pdf = (Rel $p); Dir = $c; Paginas = $pngC.Count; Error = '' }; continue }
    try { New-Item -ItemType Directory -Force $c | Out-Null; $o = $c } catch {} }
  try { $r = @(& (Join-Path $lib 'pdf_a_png.ps1') -pdf $p.FullName -out $o -ancho 2000); $np = @(Get-ChildItem $o -Filter *.png -ErrorAction SilentlyContinue).Count
        $planos += [pscustomobject]@{ Pdf = (Rel $p); Dir = $o; Paginas = $np; Error = '' } }
  catch { $planos += [pscustomobject]@{ Pdf = (Rel $p); Dir = ''; Paginas = 0; Error = $_.Exception.Message } }
}

# 3) arbol de las piezas (Inventor oculto nuevo, sobre copias)
function Leer-Estudio($carpetaPiezas, $destino) {
  $raw = Join-Path $env:TEMP ("corr_" + [Guid]::NewGuid().ToString('N') + ".txt")
  & (Join-Path $lib 'estudiar_carpeta.ps1') -src $carpetaPiezas -out $raw | Out-Null
  if (-not (Test-Path -LiteralPath $raw)) { throw "estudiar_carpeta no genero informe" }
  $l = @(Get-Content -LiteralPath $raw -Encoding UTF8); Remove-Item -LiteralPath $raw -ErrorAction SilentlyContinue
  if ($l -notcontains 'FIN') { throw "estudiar_carpeta no termino (no era una instancia nueva de Inventor o fallo): " + (($l | Select-Object -First 3) -join ' / ') }
  Set-Content -LiteralPath $destino -Value $l -Encoding UTF8
  return ,$l
}
function Bloques($lineas) {
  $h = [ordered]@{}; $cur = $null
  foreach ($l in $lineas) { if ($l -match '^PIEZA: (.+)$') { $cur = $Matches[1].Trim(); $h[$cur] = New-Object System.Collections.ArrayList; continue }
    if ($cur -and $l -notmatch '^#+$' -and $l -ne 'FIN') { [void]$h[$cur].Add($l) } }
  return $h
}
function Compactar($lineas) {
  $c = @($lineas | Where-Object { $_ -match '^\s+\d+\)|BOCETO|PLANO|^SubType|^Autor' })
  return @($c | ForEach-Object { $l = $_; if ($l -notmatch '\[(Extrude|Revolve)\]') { $l = $l -replace ' caja=.*$', '' }; ($l -replace ' [A-Za-z0-9]+=(?=( |$))', '' -replace ' (aristas|nAg)=0', '') })
}
function Tipos-Ops($lineas) { $h = @{}; foreach ($l in $lineas) { if ($l -match '^\s+\d+\)\s+.+?\s+\[(\w+)\]') { $h[$Matches[1]] = 1 + [int]$h[$Matches[1]] } }; return $h }
function Meta($b) {
  $m = @{ Autor = ''; PN = ''; Desc = ''; Mat = ''; Stock = ''; Vol = ''; Caja = '' }
  $a = @($b | Where-Object { $_ -match '^Autor=' }) | Select-Object -First 1
  if ($a) { if ($a -match 'Autor=(.*?) \| Dise') { $m.Autor = $Matches[1] }; if ($a -match 'PartNumber=(.*?) \| Desc') { $m.PN = $Matches[1] }
            if ($a -match 'Desc=(.*?) \| Material') { $m.Desc = $Matches[1] }; if ($a -match 'Material=(.*?) \| Stock') { $m.Mat = $Matches[1] }; if ($a -match 'Stock=(.*)$') { $m.Stock = $Matches[1] } }
  $v = @($b | Where-Object { $_ -match '^SubType=' }) | Select-Object -First 1
  if ($v) { if ($v -match 'Vol cm3=([-\d.,]+)') { $m.Vol = $Matches[1] }; if ($v -match 'Caja (.*)$') { $m.Caja = $Matches[1] } }
  return $m
}
function IProps($b) {   # iProperties con valor (linea IPROP de estudiar_carpeta) -> diccionario nombre=valor
  $h = [ordered]@{}; $l = @($b | Where-Object { $_ -match '^IPROP ' }) | Select-Object -First 1
  if ($l) { foreach ($x in (($l -replace '^IPROP ', '') -split ' \| ')) { if ($x -match '^([^=]+)=(.*)$') { $h[$Matches[1].Trim()] = $Matches[2].Trim() } } }
  $m = Meta $b; if ($m.Mat) { $h['Material'] = $m.Mat }
  return $h
}
function Es-Norma($b, $nombre) {   # pieza del Centro de contenido o del Generador de estructuras: no la modela el alumno, no se corrige
  if (@($b | Where-Object { $_ -match '^CONTENIDO=True' }).Count) { return $true }
  if (@($b | Where-Object { $_ -match '^\s+\d+\) Driven Length \[Client\]' }).Count) { return $true }
  return $false
}
$estP =Leer-Estudio $pz (Join-Path $w 'estudio_piezas_completo.txt')
$blP = Bloques $estP
Set-Content -LiteralPath (Join-Path $w 'piezas_resumen.txt') -Value (Compactar $estP) -Encoding UTF8

# 4) modelos del profesor (solo los que se identifican sin ambiguedad)
$loose = @(); $zent = @()
if ($Proyectos -and (Test-Path -LiteralPath $Proyectos)) {
  $loose = @(Get-ChildItem -LiteralPath $Proyectos -Recurse -File -Include *.ipt -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $excl -and -not $_.FullName.StartsWith($origenN, [StringComparison]::OrdinalIgnoreCase) -and -not $_.FullName.StartsWith($Carpeta.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) })
  foreach ($zf in @(Get-ChildItem -LiteralPath $Proyectos -Recurse -File -Include *.zip -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch $excl -and $_.FullName -ne $Carpeta })) {
    try { $z = [IO.Compression.ZipFile]::OpenRead($zf.FullName)
          foreach ($e in $z.Entries) { if ($e.Name -match '\.ipt$' -and $e.FullName -notmatch 'OldVersions|Design Data' -and $e.FullName -notmatch '(^|[\\/])\.\.([\\/]|$)' -and -not [IO.Path]::IsPathRooted($e.FullName)) { $zent += [pscustomobject]@{ Zip = $zf.FullName; Entry = $e.FullName; Name = $e.Name } } }
          $z.Dispose() } catch {}
  }
}
$refsTodas = @(@($loose | ForEach-Object { [pscustomobject]@{ Tipo = 'ipt'; Ruta = $_.FullName; Entrada = ''; Nombre = $_.Name } }) + @($zent | ForEach-Object { [pscustomobject]@{ Tipo = 'zip'; Ruta = $_.Zip; Entrada = $_.Entry; Nombre = $_.Name } }))
function Buscar-Modelo($num, $tokens) {
  $c = @()
  if ($num) {
    $pat = '^0*' + [int]$num + '(?!\d)[\s_\-.]'
    $c = @($refsTodas | Where-Object { $_.Nombre -match $pat })
    # el numero solo no basta (01_HORQUILLA y 01_CHARNELA son piezas distintas): hace falta tambien una palabra del nombre
    if ($tokens.Count) { $c = @($c | Where-Object { $x = $_; @($tokens | Where-Object { $x.Nombre.ToUpper().Contains($_) }).Count -gt 0 }) }
  }
  # sin numero (o sin acierto por numero): por las palabras del nombre; gana el que comparte mas palabras
  if (-not $c.Count -and $tokens.Count) {
    $pt = @($refsTodas | ForEach-Object { $x = $_; [pscustomobject]@{ R = $x; S = @($tokens | Where-Object { $x.Nombre.ToUpper().Contains($_) }).Count } } | Where-Object { $_.S -gt 0 })
    if ($pt.Count) { $mx = ($pt | Measure-Object S -Maximum).Maximum; $c = @($pt | Where-Object { $_.S -eq $mx } | ForEach-Object R) }
  }
  return ,$c
}
$pm = Join-Path $w 'profesor_modelos'; New-Item -ItemType Directory $pm | Out-Null
$info = @{}; $k = 0
foreach ($pl in $planas) {
  $b = $blP[$pl.Plana]; if (-not $b) { $info[$pl.Plana] = @{ Estado = 'NO SE PUDO ABRIR'; Cands = @(); Modelo = ''; Plana = '' }; continue }
  $m = Meta $b
  $num = ''; if ($m.PN -match '^\s*\d{1,3}\s*$') { $num = $m.PN.Trim() } elseif ($pl.Plana -match '^\s*0*(\d{1,3})(?!\d)[\s_\-.]') { $num = $Matches[1] }
  $toks = @((($pl.Plana -replace '\.ipt$', '') + ' ' + $m.Desc).ToUpper() -replace '[^A-Z0-9]', ' ' -split '\s+' | Where-Object { $_.Length -gt 3 } | Select-Object -Unique)
  $c = Buscar-Modelo $num $toks
  if (-not $c.Count -and $refsTodas.Count -eq 1 -and $planas.Count -eq 1) { $c = @($refsTodas) }   # una pieza y un modelo: son la pareja
  if (Es-Norma $b $pl.Plana) { $c = @() }
  $est = ''; $modelo = ''
  if ($c.Count -eq 1) {
    $k++; $dest = Join-Path $pm ("M{0:D2}_{1}" -f $k, ($c[0].Nombre -replace '[^A-Za-z0-9_.-]', '_'))
    try { if ($c[0].Tipo -eq 'ipt') { Copy-Item -LiteralPath $c[0].Ruta $dest } else { [void](Extraer-Entrada $c[0].Ruta $c[0].Entrada $dest) }
          if (Test-Path -LiteralPath $dest) { $est = 'UNICO'; $modelo = $dest } else { $est = 'NO SE PUDO COPIAR' } } catch { $est = 'NO SE PUDO COPIAR' }
  } elseif ($c.Count -gt 1) { $est = 'AMBIGUO' } elseif (Es-Norma $b $pl.Plana) { $est = 'NORMA' } elseif (-not $refsTodas.Count) { $est = 'SIN REFERENCIA' } else { $est = 'NINGUNO (ninguna pieza de referencia se parece por numero o nombre)' }
  $info[$pl.Plana] = @{ Estado = $est; Cands = $c; Modelo = $modelo; Num = $num }
}
$blM = [ordered]@{}
if (@(Get-ChildItem $pm -Filter *.ipt).Count) {
  $estM = Leer-Estudio $pm (Join-Path $w 'estudio_modelos_completo.txt')
  $blM = Bloques $estM
  Set-Content -LiteralPath (Join-Path $w 'modelos_profesor_resumen.txt') -Value (Compactar $estM) -Encoding UTF8
}

# 5) geometria contra el modelo del profesor: TODAS las piezas en UN solo arranque de Inventor
New-Item -ItemType Directory (Join-Path $w 'comparacion') | Out-Null
foreach ($pl in $planas) { $info[$pl.Plana].Geo = @() }
$pares = @(); foreach ($pl in $planas) { if ($info[$pl.Plana].Estado -eq 'UNICO' -and -not $SinGeometria) { $pares += ((Join-Path $pz $pl.Plana) + '|' + $info[$pl.Plana].Modelo + '|' + (Join-Path $w ('comparacion\' + $pl.Plana + '.txt'))) } }
if ($pares.Count) {
  try { & (Join-Path $lib 'comparar_geometria.ps1') -Pares $pares | Out-Null } catch {}
  foreach ($pl in $planas) { $o = Join-Path $w ('comparacion\' + $pl.Plana + '.txt'); if (Test-Path -LiteralPath $o) { $info[$pl.Plana].Geo = @(Get-Content -LiteralPath $o -Encoding UTF8 | Where-Object { $_ -match '^(Orientacion|Material|RESULTADO|ERROR|SEGURIDAD)' }) } }
}
# 6) un archivo por pieza + informe general
$pp = Join-Path $w 'por_pieza'; New-Item -ItemType Directory $pp | Out-Null
$filas = @(); $nl = [Environment]::NewLine
foreach ($pl in $planas) {
  $i = $info[$pl.Plana]; $b = $blP[$pl.Plana]
  if (-not $b) { $filas += "| $($pl.Original) | - | - | - | - | - | - | - | - | NO SE PUDO ABRIR | - | - |"; continue }
  $m = Meta $b; $c = Compactar $b
  if (Es-Norma $b $pl.Plana) {
    $filas += "| $($pl.Original) | $($m.PN) | $($m.Desc) | $($m.Mat) | - | - | - | - | - | NORMA | - | NORMA |"
    Set-Content -LiteralPath (Join-Path $pp (($pl.Plana -replace '\.ipt$', '') + '.md')) -Encoding UTF8 -Value @("# Pieza: $($pl.Original)", "PIEZA DE NORMA (Centro de contenido o Generador de estructuras): no la modela el alumno; no se corrige ni cuenta en la nota.", "PartNumber=$($m.PN) | Description=$($m.Desc) | Material=$($m.Mat) | Stock=$($m.Stock)", "Comprobar solo que es la que pide el plano (designacion, medida y cantidad).")
    continue
  }
  $ops =@($c | Where-Object { $_ -match '^\s+\d+\)' }); $bos = @($c | Where-Object { $_ -match '^\s+BOCETO' })
  # estados de boceto (ConstraintStatusEnum de Autodesk: 51713 completo, 51714 infra, 51715 sobre, 51716 desconocido) + comprobacion por entidad
  $noR = @($bos | Where-Object { $_ -match '\| no restringido' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $sob = @($bos | Where-Object { $_ -match '\| SOBRERRESTRINGIDO' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $des = @($bos | Where-Object { $_ -match '\| ESTADO DESCONOCIDO' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $dis = @($bos | Where-Object { $_ -match '\| DISCREPANCIA' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $fij = @($bos | Where-Object { $_ -match 'Groundx\d' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $sinUso = @($bos | Where-Object { $_ -match '\| SIN USAR' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $rota = @($ops | Where-Object { $_ -match 'SALUD=' } | ForEach-Object { if ($_ -match '^\s+\d+\) (.+?) \[') { $Matches[1] } })
  $bad = @($noR + $sob + $dis | Select-Object -Unique)   # regla del profesor: TODO debe estar restringido. Resta: infra, sobre y entidades libres aunque la API diga restringido. Solo el estado desconocido (51716) es dudoso. La Fija restringe: no es fallo
  # operaciones de mas / de menos frente al modelo del profesor (por tipo) y bocetos de mas
  $sobran = @(); $faltan = @(); $exceso = 0
  if ($i.Estado -eq 'UNICO') { $bmm = $blM[(Split-Path -Leaf $i.Modelo)]
    if ($bmm) { $tp = Tipos-Ops $c; $tm = Tipos-Ops (Compactar $bmm)
      foreach ($k in (@($tp.Keys) + @($tm.Keys) | Select-Object -Unique)) { $a1 = [int]$tp[$k]; $b1 = [int]$tm[$k]; if ($a1 -gt $b1) { $sobran += "$k (tuya $a1, profesor $b1)"; $exceso += ($a1 - $b1) } elseif ($a1 -lt $b1) { $faltan += "$k (tuya $a1, profesor $b1)" } }
      # un boceto sin usar ya se cuenta como "sin usar": no se cuenta otra vez como boceto de mas (un fallo se puntua una sola vez)
      $nbm = @((Compactar $bmm) | Where-Object { $_ -match '^\s+BOCETO' }).Count; if ($bos.Count -gt $nbm) { $sobran += "Bocetos (tuyos $($bos.Count), profesor $nbm)"; $exBoc = ($bos.Count - $nbm) - $sinUso.Count; if ($exBoc -gt 0) { $exceso += $exBoc } } elseif ($bos.Count -lt $nbm) { $faltan += "Bocetos (tuyos $($bos.Count), profesor $nbm)" } } }
  $sol = @($bos | Where-Object { $_ -match 'SOLAPES' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $rf = @($bos | Where-Object { $_ -match '\(ref\)' } | ForEach-Object { if ($_ -match 'BOCETO (\S+)') { $Matches[1] } })
  $su = @($ops | Where-Object { $_ -match 'SUPRIMIDA' } | ForEach-Object { if ($_ -match '^\s+\d+\) (.+?) \[') { $Matches[1] } })
  $sinNum = @($ops | ForEach-Object { if ($_ -match '^\s+\d+\) (.+?) \[') { $Matches[1] } } | Where-Object { $_ -and $_ -notmatch '\d$' })
  # NOTA PRELIMINAR AUTOMATICA con la rubrica del profesor (10 - R1 - R2 - R3 - R4). Aqui solo R1 y R3 (se pueden contar); R2 y R4 las pone el profesor.
  # (se calcula DESPUES de contar bocetos con fallo, suprimidas, rotas, sin usar y extra)
  # operaciones que se podian unir (heuristica, mismo plano + medida + operacion) y cotas repetidas / circulos cortados (a revisar)
  $mapaOp = @{}; foreach ($o in $ops) { if ($o -match '^\s+(\d+)\) (.+?) \[.*boceto=(\S+)') { $mapaOp[$Matches[3]] = "Op $($Matches[1]) $($Matches[2])" } }
  function Ruta-Boceto($b) { if ($mapaOp[$b]) { "$($mapaOp[$b]) -> $b" } else { "$b (sin operacion)" } }
  $grp = [ordered]@{}
  foreach ($o in $ops) { if ($o -match '^\s+\d+\) (.+?) \[(Extrude|Fillet|Chamfer|Hole)\]' -and $o -notmatch 'SUPRIMIDA') { $nm = $Matches[1]; $ty = $Matches[2]
      if ($ty -eq 'Extrude' -and $o -notmatch ' plano=') { continue }
      $o = $o -replace 'op=NuevoSolido', 'op=Unir'   # la 1.ª extrusion es "nuevo solido": cuenta como Unir
      $k = $ty; foreach ($tk in 'op', 'plano', 'dist', 'dist2', 'dir', 'empalme', 'chaflan', 'D', 'profAg') { if ($o -match (' ' + $tk + '=(\S+)')) { $k += '|' + $tk + '=' + $Matches[1] } }
      if (-not $grp.Contains($k)) { $grp[$k] = @() }; $grp[$k] += $nm } }
  $unibles = @($grp.Keys | Where-Object { @($grp[$_]).Count -ge 2 })
  # solo las EXTRUSIONES iguales restan (0 falsos avisos en las 50 piezas del profesor); empalmes, chaflanes y agujeros iguales solo se avisan (el profesor tambien los separa por aristas)
  $nUnibles = 0; foreach ($k in $unibles) { if ($k.StartsWith('Extrude')) { $nUnibles += @($grp[$k]).Count - 1 } }
  $conModelo = ($i.Estado -eq 'UNICO')   # con modelo del profesor las operaciones de mas ya se cuentan por tipo: aqui solo se avisa
  $circCortado = @($ops | Where-Object { $_ -match '\[Extrude\]' -and $_ -match 'op=Cortar' -and $_ -match 'boceto=(\S+)' } | ForEach-Object { $bn = $Matches[1]; $bl = $bos | Where-Object { $_ -match ("BOCETO " + [regex]::Escape($bn) + " ") } | Select-Object -First 1
      if ($bl -match 'lin=0 circ=[1-9]\d* arc=0') { (Ruta-Boceto $bn) } })
  $cotasRep = @($bos | ForEach-Object { if ($_ -match 'BOCETO (\S+) .*?\| cotas: (.*?) \| restr:') { $bn = $Matches[1]; $v = @($Matches[2] -split ', ' | Where-Object { $_ -and $_ -notmatch '\(ref\)' } | ForEach-Object { $_ -replace ',000', '' })
      $d = @($v | Group-Object | Where-Object { $_.Count -ge 2 } | ForEach-Object { "$($_.Name) (x$($_.Count))" }); if ($d.Count) { (Ruta-Boceto $bn) + ': ' + ($d -join ', ') } } })
  $r1 = [math]::Min([double]$rub.R1_MAX, [double]($rub.R1_POR_BOCETO * $bad.Count))
  $r3n = $su.Count + $rota.Count + $sinUso.Count + $exceso + $(if ($conModelo) { 0 } else { $nUnibles })
  $r3 = [math]::Min([double]$rub.R3_MAX, [double]($rub.R3_POR_OPERACION * $r3n))   # OJO: Min(2, 0.5) sin convertir elige la version entera y da 0
  $prelim = [math]::Round(10 - $r1 - $r3, 2)
  $av = New-Object System.Collections.ArrayList
  function Anotar-Aviso($etiqueta, $texto, $lista) { if (@($lista).Count) { [void]$av.Add("[$etiqueta] $texto " + (@($lista) -join ', ')) } }
  # etiquetas: MAL = fallo que resta | DUDA = no resta hasta verificarlo | SOBRA = quitaria | FALTA = anadiria | NOTA = informativo
  # un aviso por boceto, con su ruta "Operacion -> Boceto" y las entidades sueltas (LIBRES) para encontrarlo de un vistazo
  function Aviso-Boceto($etiqueta, $texto, $lista) { foreach ($b in $lista) { $ruta = Ruta-Boceto $b
      $lb =$bos | Where-Object { $_ -match ("BOCETO " + [regex]::Escape($b) + " ") } | Select-Object -First 1; $s = ''; if ($lb -match 'LIBRES: (.+?)( \| |$)') { $s = ' Sueltas: ' + $Matches[1] + '.' }
      [void]$av.Add("[$etiqueta] ${ruta}: $texto$s") } }
  Aviso-Boceto 'MAL R1' 'sin restringir (le falta una restriccion o cota).' $noR
  Aviso-Boceto 'MAL R1' 'sobrerrestringido (sobra una restriccion o cota).' $sob
  Aviso-Boceto 'MAL R1' 'la API dice restringido pero hay entidades libres (comprobar con Grados de libertad).' $dis
  Anotar-Aviso 'DUDA R1' 'estado desconocido (51716):' $des
  Anotar-Aviso 'NOTA' 'restriccion Fija (restringe, no es fallo; comprobar que la cota del plano esta puesta):' $fij
  foreach ($b in $rf) { [void]$av.Add("[SOBRA R1] $(Ruta-Boceto $b): tiene una cota de referencia (entre parentesis); sobra, solo deben quedar las cotas necesarias para restringir.") }
  foreach ($k in $unibles) { $n = @($grp[$k]); if ($k.StartsWith('Extrude')) { [void]$av.Add("[" + $(if ($conModelo) { 'DUDA R3' } else { 'SOBRA R3' }) + "] " + ($n -join ' y ') + ": mismo plano, misma medida y misma operacion; probablemente pueden ser UNA sola extrusion con todos los perfiles.") }
      else { [void]$av.Add("[DUDA R3] " + ($n -join ' y ') + ": misma medida; si afectan a aristas o centros que se pueden elegir a la vez, pueden ser UNA sola operacion (no resta).") } }
  foreach ($c1 in $circCortado) { [void]$av.Add("[DUDA R4] ${c1}: solo dibuja un circulo y lo corta; probablemente debia ser un Agujero (si es un agujero pasante o ciego normal).") }
  foreach ($c1 in $cotasRep) { [void]$av.Add("[DUDA R1] ${c1}: cotas con el mismo valor; si son partes iguales o simetricas, una restriccion Igual/Simetria evita acotar dos veces (solo las cotas necesarias).") }
  Anotar-Aviso 'SOBRA R3' 'operacion suprimida:' $su
  Anotar-Aviso 'MAL R3' 'operacion rota o desactualizada:' $rota
  Anotar-Aviso 'SOBRA R3' 'boceto sin usar:' $sinUso
  Anotar-Aviso 'SOBRA R3' 'de mas frente al modelo del profesor:' @($(if ($sobran.Count) { $sobran -join '; ' }))
  Anotar-Aviso 'FALTA' 'frente al modelo del profesor:' @($(if ($faltan.Count) { $faltan -join '; ' }))
  foreach ($b in $sol) { [void]$av.Add("[R4] $(Ruta-Boceto $b): hay cotas que se pisan (a menos de 4 mm); separalas.") }
  Anotar-Aviso 'LEVE' 'nombre de operacion no por defecto:' $sinNum
  if ($pl.Original -notmatch '^(.*[\\/])?[^\\/\s_]+[\s_]+[^\\/\s_]+[\s_]+[^\\/\s_]+[\s_]+[^\\/\s_]+') { [void]$av.Add("[ENTREGA] el nombre no parece APELLIDO1 APELLIDO2 NOMBRE PIEZA: " + $pl.Original) }
  if (-not $m.Desc) { [void]$av.Add("[LEVE] falta Description") }
  if (-not $m.PN) { [void]$av.Add("[LEVE] falta Part Number") }
  if (-not $m.Mat) { [void]$av.Add("[MAL R4] sin material") }
  if (-not $ops.Count) { [void]$av.Add("[MAL R3] la pieza no tiene operaciones") }
  $geoRes = '-'; $r = @($i.Geo | Where-Object { $_ -match '^RESULTADO' }) | Select-Object -First 1; if ($r) { $geoRes = ($r -replace '^RESULTADO: ', '') } elseif ($i.Geo.Count) { $geoRes = $i.Geo[0] }
  $mod = '-'; if ($i.Estado -eq 'UNICO') { $mod = 'si' } else { $mod = $i.Estado }
  $prelimTxt = $prelim.ToString([Globalization.CultureInfo]::InvariantCulture)
  $filas += "| $($pl.Original) | $($m.PN) | $($m.Desc) | $($m.Mat) | $($ops.Count) | $($bos.Count) | $($bad.Count) | $($sobran.Count) | $($sol.Count) | $mod | $geoRes | $prelimTxt |"
  $f = New-Object System.Collections.ArrayList
  [void]$f.Add("# Pieza: $($pl.Original)"); [void]$f.Add("Copia de trabajo: $(Join-Path $pz $pl.Plana)")
  [void]$f.Add("PartNumber=$($m.PN) | Description=$($m.Desc) | Material=$($m.Mat) | Stock=$($m.Stock) | Autor=$($m.Autor) | Volumen cm3=$($m.Vol) | Caja $($m.Caja)")
  [void]$f.Add(""); [void]$f.Add("NOTA PRELIMINAR AUTOMATICA = $prelimTxt / 10  (10 - R1 $($r1.ToString([Globalization.CultureInfo]::InvariantCulture)) por $($bad.Count) bocetos con fallo - R3 $($r3.ToString([Globalization.CultureInfo]::InvariantCulture)) por $r3n operaciones a revisar). Faltan R2 (precision dimensional, max -2) y R4 (diseno del arbol, max -2): los pone el profesor. Los fallos 'A VERIFICAR' / 'A REVISAR' pueden anularse si el profesor demuestra que no lo son.")
  [void]$f.Add(""); [void]$f.Add("## Arbol de la pieza (una linea por operacion y por boceto)"); foreach ($l in $c) { [void]$f.Add(($l -replace ' (plano|dir)=\S+', '')) }
  [void]$f.Add(""); [void]$f.Add("## Avisos automaticos (sin interpretar; el profesor decide la gravedad)")
  if ($av.Count) { foreach ($a in $av) { [void]$f.Add("- $a") } } else { [void]$f.Add("- ninguno") }
  [void]$f.Add(""); [void]$f.Add("## Modelo del profesor: $($i.Estado)")
  foreach ($cd in $i.Cands) { [void]$f.Add("- candidato: " + $cd.Ruta + $(if ($cd.Entrada) { " :: " + $cd.Entrada } else { "" })) }
  if ($i.Estado -eq 'UNICO') {
    $bm = $blM[(Split-Path -Leaf $i.Modelo)]; if ($bm) { [void]$f.Add("Resumen del modelo del profesor (Autor=" + (Meta $bm).Autor + "):"); foreach ($l in (Compactar $bm)) { [void]$f.Add($l) } }
    [void]$f.Add(""); [void]$f.Add("## Geometria (resta de solidos, pieza del alumno vs profesor)")
    if ($i.Geo.Count) { foreach ($l in $i.Geo) { [void]$f.Add("- $l") } } else { [void]$f.Add("- no se comparo (opcion -SinGeometria o fallo; ver comparacion\)") }
  } else { [void]$f.Add("Sin modelo del profesor identificado con seguridad: la geometria NO esta comparada; se corrige contra el plano."); }
  # iProperties: todas las del alumno, frente a las de la pieza de referencia si la hay (la referencia manda; Autor/Disenador deben ser del alumno)
  $ipA = IProps $b; $ipR = $null; if ($i.Estado -eq 'UNICO') { $bm2 = $blM[(Split-Path -Leaf $i.Modelo)]; if ($bm2) { $ipR = IProps $bm2 } }
  [void]$f.Add(""); [void]$f.Add("## iProperties (alumno" + $(if ($ipR) { " vs referencia)" } else { "; sin referencia: comparar con el plano)" }))
  if ($ipR) { [void]$f.Add("| Propiedad | Alumno | Referencia | Igual |"); [void]$f.Add("|---|---|---|---|")
    foreach ($kk in (@($ipR.Keys) + @($ipA.Keys) | Select-Object -Unique)) { $va = "$($ipA[$kk])"; $vr = "$($ipR[$kk])"; [void]$f.Add("| $kk | $(if ($va) { $va } else { '(vacio)' }) | $(if ($vr) { $vr } else { '(vacio)' }) | $(if ($va -eq $vr) { 'si' } else { 'NO' }) |") } }
  elseif ($ipA.Count) { foreach ($kk in $ipA.Keys) { [void]$f.Add("- $kk = $($ipA[$kk])") } } else { [void]$f.Add("- ninguna con valor") }
  Set-Content -LiteralPath (Join-Path $pp (($pl.Plana -replace '\.ipt$', '') + '.md')) -Value $f -Encoding UTF8
}
$inf = New-Object System.Collections.ArrayList
[void]$inf.Add("# Informe de carpeta (generado por corregir_carpeta.ps1)")
[void]$inf.Add("Carpeta del alumno: $Carpeta"); [void]$inf.Add("Carpeta de trabajo (copias): $w")
[void]$inf.Add("Modelo de referencia: " + $(if ($refsTodas.Count) { "$($refsTodas.Count) piezas en $Proyectos" } else { "ninguno (se corrige solo con el plano)" }))
[void]$inf.Add(""); [void]$inf.Add("## 1. Inventario")
[void]$inf.Add("- Piezas .ipt: $($ipts.Count) | planos PDF: $($pdfs.Count) | imagenes: $($imgs.Count) | .idw: $($idws.Count) | .iam: $($iams.Count)")
if ($idws.Count) { [void]$inf.Add("- .idw (NO se leen automaticamente; pide su PDF): " + (($idws | ForEach-Object { Rel $_ }) -join ', ')) }
foreach ($im in $imgs) { [void]$inf.Add("- imagen (puede ser un plano o un logo; mira el nombre): " + $im.FullName) }
[void]$inf.Add(""); [void]$inf.Add("## 2. Planos (PDF -> imagenes)")
if ($planos.Count) { foreach ($p in $planos) { if ($p.Error) { [void]$inf.Add("- $($p.Pdf): ERROR $($p.Error)") } else { [void]$inf.Add("- $($p.Pdf): $($p.Paginas) paginas en $($p.Dir)\pag_NN.png") } } } else { [void]$inf.Add("- no hay PDF en la carpeta (usa las imagenes o pide el plano)") }
[void]$inf.Add(""); [void]$inf.Add("## 3. Piezas")
[void]$inf.Add("| Pieza | PartNumber | Description | Material | Ops | Bocetos | Bocetos con fallo (R1) | Tipos con ops de mas (R3) | Cotas que se pisan | Modelo profesor | Geometria | Nota prelim. (R1+R3) |"); [void]$inf.Add("|---|---|---|---|---|---|---|---|---|---|---|---|")
foreach ($f in $filas) { [void]$inf.Add($f) }
[void]$inf.Add(""); [void]$inf.Add("## 4. Archivos")
[void]$inf.Add("- Un archivo por pieza: $pp\<pieza>.md (arbol, avisos, modelo del profesor, geometria)")
[void]$inf.Add("- Arbol completo (con cajas): $w\estudio_piezas_completo.txt | resumen: $w\piezas_resumen.txt")
Set-Content -LiteralPath (Join-Path $w 'informe_carpeta.md') -Value $inf -Encoding UTF8
"INFORME: " + (Join-Path $w 'informe_carpeta.md')
"POR PIEZA: $pp"
"piezas: $($ipts.Count) | planos PDF: $($pdfs.Count) | .idw: $($idws.Count)"
$filas
"tiempo: " + [math]::Round($sw.Elapsed.TotalSeconds) + " s"
