# INFORME PARA EL ALUMNO: convierte CORRECCION.md en un PDF limpio, listo para subir a cada alumno.
# Quita lo que es solo para la profesora (dudas sin comprobar, tabla de la clase, rutas) y los nombres de otros alumnos.
# Uso: informe_alumno.ps1 -Correccion <carpeta>            un alumno
#      informe_alumno.ps1 -Proyecto <NOMBRE> -Todas        todos los corregidos del proyecto
#      informe_alumno.ps1 -Hash <huella>                   el que pide la web
#   Opciones: -Alumno <nombre>  -Salida <carpeta>
# Deja los PDF en <datos>\para_alumnos\<proyecto>\ y devuelve un objeto por informe: pdf, alumno, aviso.
param([string]$Correccion = '', [string]$Hash = '', [string]$Proyecto = '', [switch]$Todas, [string]$Alumno = '', [string]$Salida = '')
$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'entregas.ps1')
$utf8 = New-Object Text.UTF8Encoding $false

$rojo = [char]::ConvertFromUtf32(0x1F534); $naranja = [char]::ConvertFromUtf32(0x1F7E0); $amarillo = [char]::ConvertFromUtf32(0x1F7E1)
$duda = [string][char]0x26A0
$marcaFallo = "^\s*(?:[-*]\s+|\d+[.)]\s+)?($rojo|$naranja|$amarillo)\s*(.*)$"
$emojis = '[\uD800-\uDBFF][\uDC00-\uDFFF]|[☀-➿]️?|️'

# ---------------- Que correcciones ----------------
$carpetas = @()
if ($Correccion) {
  $g = Get-Item -LiteralPath $Correccion
  $carpetas = @($(if ($g.PSIsContainer) { $g.FullName } else { $g.DirectoryName }))
} elseif ($Hash) {
  $c = @(CorreccionesDeHuella $Hash | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'CORRECCION.md') })
  if ($c.Count) { $carpetas = @($c[0].FullName) }
} elseif ($Todas -and $Proyecto) {
  $vistas = @{}
  foreach ($c in (CarpetasCorreccion $Proyecto)) {
    if (-not (Test-Path -LiteralPath (Join-Path $c.FullName 'CORRECCION.md'))) { continue }
    $k = ClaveDe $c.FullName
    if (-not $vistas.ContainsKey($k)) { $vistas[$k] = 1; $carpetas += $c.FullName }
  }
} else { throw 'Indica -Correccion <carpeta>, o -Proyecto <nombre> -Todas.' }
$carpetas = @($carpetas | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'CORRECCION.md') })
if (-not $carpetas.Count) { throw 'Todavía no hay una corrección escrita (CORRECCION.md) para esta entrega.' }

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $edge) { throw 'Hace falta Microsoft Edge o Chrome para crear el PDF.' }

# ---------------- Nombres de alumnos (para que no se cuele el de otro) ----------------
$nombres = @()
$csv = Join-Path $datos 'alumnos_codigos.csv'
if (Test-Path -LiteralPath $csv) { $nombres += @(Import-Csv -LiteralPath $csv -Delimiter ';' -Encoding UTF8 | ForEach-Object { @($_.nombre) + @($_.variantes -split '\|') }) }
foreach ($h in @(Get-ChildItem -Path (Join-Path $datos 'proyectos\*\historial.md') -ErrorAction SilentlyContinue)) {
  foreach ($l in (Get-Content -LiteralPath $h.FullName -Encoding UTF8)) { if ($l -match '^\|\s*\d{4}-\d\d-\d\d[^|]*\|[^|]*\|\s*([^|(]+)') { $nombres += $Matches[1] } }
}
# solo nombres compuestos ("Nombre Apellido"): una palabra suelta podria ser una palabra normal
$nombres = @($nombres | ForEach-Object { "$_".Trim() } | Where-Object { $_.Length -ge 6 -and $_ -match '[ ,_]' } | Sort-Object Length -Descending -Unique)

# ---------------- Texto -> HTML ----------------
function Esc([string]$s) { $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;') }
function Limpio([string]$s) { (($s -replace $emojis, '') -replace '[A-Za-z]:\\[^()|]*\\', '').Trim() }
function Linea([string]$s) { ((Esc (Limpio $s)) -replace '\*\*([^*]+)\*\*', '<b>$1</b>') -replace '\*\*|`', '' }

function Convertir([string[]]$lineas) {
  $d = @{ titulo = ''; nota = ''; porque = ''; resumen = ''; secciones = New-Object Collections.ArrayList }
  $sec = $null; $fallo = $null; $saltar = $false
  foreach ($cruda in $lineas) {
    $l = $cruda.TrimEnd()
    if ($l -match '^#\s+(.*)$' -and -not $d.titulo) { $d.titulo = $Matches[1].Trim(); continue }
    if ($l -match '^##\s+(.*)$') {
      $fallo = $null; $saltar = $false
      $t = (Limpio $Matches[1]) -replace '^\d+\.\s*', '' -replace '\s*\(.*$', ''
      if ($t -match '(?i)duda|comprobar|tabla|clase|l.mite|para la profesora|intern') { $sec = $null; $saltar = $true; continue }
      if ($t -match '(?i)qu. tiene que hacer') { $t = "Qu$([char]0xE9) tienes que hacer" }
      $sec = @{ titulo = $t; bloques = New-Object Collections.ArrayList; tareas = ($t -match '(?i)que hacer|tienes que') }
      [void]$d.secciones.Add($sec); continue
    }
    if (-not $sec) {
      if (-not $saltar) {
        $x = $l -replace '\*\*', ''
        if ($x -match '(?i)^NOTA[^:]*:\s*(.*)$') {
          $trozos = $Matches[1] -split "\s+[$([char]0x2014)$([char]0x2013)-]\s+", 2
          $d.nota = Limpio $trozos[0]; if ($trozos.Count -gt 1) { $d.porque = Limpio $trozos[1] }
        } elseif ($x -match '(?i)^Resumen:\s*(.*)$') { $d.resumen = Limpio (($Matches[1] -replace "\s*.\s*$duda.*$", '') -replace "\s*.?\s*\d+\s+dudas?.*$", '') }
        elseif ($x -match '(?i)^Por qu.[^:]*:\s*(.*)$') { $d.porque = Limpio $Matches[1] }
      }
      continue
    }
    if (-not $l.Trim()) { $fallo = $null; $saltar = $false; continue }
    if ($l -match '^\s*\|' -or $l -match '^\s*[_*]*(?i:l.mites)' -or $l -match '^\s*(-{3,}|\*{3,})\s*$') { $fallo = $null; continue }
    if ($l -match '^###\s+(.*)$') { $fallo = $null; $saltar = $false; [void]$sec.bloques.Add(@{ tipo = 'pieza'; texto = ($Matches[1] -replace '\s*\(p.g[^)]*\)', '') }); continue }
    if ($l -match "^\s*(?:[-*]\s+|\d+[.)]\s+)?$duda") { $fallo = $null; $saltar = $true; continue }   # dudas: no van al alumno
    if (-not $sec.tareas -and $l -match $marcaFallo) {
      $saltar = $false
      $color = $Matches[1]
      $fallo = @{ tipo = 'fallo'; gravedad = $(if ($color -eq $rojo) { 'Grave' } elseif ($color -eq $naranja) { 'Medio' } else { 'Leve' }); texto = $Matches[2]; extra = New-Object Collections.ArrayList }
      [void]$sec.bloques.Add($fallo); continue
    }
    if ($saltar -and $l -match '^\s+') { continue }
    $saltar = $false
    if ($sec.tareas) {
      if ($l -match '^\s*(?:\d+[.)]|[-*])\s+(.*)$') { [void]$sec.bloques.Add(@{ tipo = 'tarea'; texto = $Matches[1] }) }
      elseif ($l -match '^\s+' -and $sec.bloques.Count) { $sec.bloques[$sec.bloques.Count - 1].texto += ' ' + $l.Trim() }
      continue
    }
    if ($fallo -and $l -match '^\s+') {
      foreach ($parte in ($l.Trim() -replace '^[-*]\s+', '' -split "\s+$([char]0x00B7)\s+(?=\**(?:D.nde|C.mo|Arreglo|Qu. pasa))")) { if ($parte.Trim()) { [void]$fallo.extra.Add($parte.Trim()) } }
      continue
    }
    $fallo = $null
    [void]$sec.bloques.Add(@{ tipo = 'texto'; texto = ($l.Trim() -replace '^[-*]\s+', '') })
  }
  $d
}

function PintarFallo($f) {
  $s = "<div class=`"fallo $($f.gravedad.ToLower())`"><span class=`"g`">$($f.gravedad)</span><div><p class=`"t`">$(Linea $f.texto)</p>"
  foreach ($x in $f.extra) {
    $t = Linea $x
    $t = [regex]::Replace($t, '^(?:<b>)?((?:D.nde verlo|D.nde|C.mo arreglarlo|Arreglo|Qu. pasa)\s*:)(?:</b>)?', '<b>$1</b>')
    $s += "<p>$t</p>"
  }
  $s + '</div></div>'
}

$estilo = @'
@page { size: A4; margin: 16mm 15mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.45 "Segoe UI", Arial, sans-serif; color: #16202e; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2px solid #0066e8; padding-bottom: 10px; }
h1 { font-size: 17pt; margin: 0 0 4px; }
header p { margin: 0; color: #4b5868; }
.nota { text-align: right; white-space: nowrap; }
.nota b { font-size: 24pt; line-height: 1; }
.nota span { display: block; color: #4b5868; font-size: 9pt; }
.porque { margin: 10px 0 0; }
.resumen { margin: 4px 0 0; color: #4b5868; }
h2 { font-size: 12pt; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d5dbe3; break-after: avoid; }
h3 { font-size: 10.5pt; margin: 12px 0 4px; break-after: avoid; }
p { margin: 0 0 3px; }
.fallo { display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px solid #e8ecf1; break-inside: avoid; }
.fallo .g { flex: 0 0 52px; font-size: 8.5pt; font-weight: 600; text-align: center; border: 1px solid; border-radius: 3px; height: 18px; line-height: 16px; }
.grave .g { color: #b42318; } .medio .g { color: #b25000; } .leve .g { color: #7a5b00; }
.fallo .t { font-weight: 600; }
ol { margin: 0; padding-left: 20px; }
li { margin-bottom: 4px; break-inside: avoid; }
'@

# ---------------- Un PDF por correccion ----------------
$hechos = @{}
foreach ($dir in $carpetas) {
  $doc = [IO.File]::ReadAllText((Join-Path $dir 'CORRECCION.md'), [Text.Encoding]::UTF8)
  $d = Convertir ($doc -split "`r?`n")
  if (-not @($d.secciones | Where-Object { $_.bloques.Count }).Count) { throw "No reconozco el formato de CORRECCION.md en $dir (mira references\criterios.md)." }
  $proy = Split-Path -Leaf (Split-Path -Parent $dir)
  $partes = @($d.titulo -split "\s+[$([char]0x2014)$([char]0x2013)]\s+" | ForEach-Object { $_.Trim() })
  if ($partes.Count -ge 2) { $proy = $partes[0] }
  $quien = $Alumno; $clase = ''; $fecha = ''
  if ($partes.Count -ge 2) { if ($partes[1] -match '^(.*?)\s*\(([^)]*)\)\s*$') { if (-not $quien) { $quien = $Matches[1] }; $clase = $Matches[2] } elseif (-not $quien) { $quien = $partes[1] } }
  if ($partes.Count -ge 3) { $fecha = $partes[2] }
  if ($fecha -match '^(\d{4})-(\d\d)-(\d\d)') { $fecha = "$($Matches[3])/$($Matches[2])/$($Matches[1])" }
  if (-not $quien) { $quien = (Split-Path -Leaf $dir) -replace '_\d{8}_\d{6}$', '' }
  $quien = Limpio $quien

  $b = New-Object Text.StringBuilder
  [void]$b.Append("<!DOCTYPE html><html lang=`"es`"><head><meta charset=`"utf-8`"><title>$(Esc "Corrección - $quien")</title><style>$estilo</style></head><body>")
  $datosCab = @((Esc $proy), (Esc $clase), (Esc $fecha) | Where-Object { $_ }) -join ' &middot; '
  [void]$b.Append("<header><div><h1>$(Esc $quien)</h1><p>Correcci&oacute;n &middot; $datosCab</p></div>")
  if ($d.nota -match '^\d') { $n = ($d.nota -replace '\s*/\s*10.*$', ''); [void]$b.Append("<div class=`"nota`"><b>$(Esc $n)</b><span>sobre 10</span></div>") }
  elseif ($d.nota) { [void]$b.Append("<div class=`"nota`"><span>$(Esc $d.nota)</span></div>") }
  [void]$b.Append('</header>')
  if ($d.porque) { [void]$b.Append("<p class=`"porque`">$(Linea ($d.porque.Substring(0, 1).ToUpper() + $d.porque.Substring(1)))</p>") }
  if ($d.resumen) { [void]$b.Append("<p class=`"resumen`">$(Linea $d.resumen)</p>") }
  foreach ($s in $d.secciones) {
    if (-not $s.bloques.Count) { continue }
    [void]$b.Append("<h2>$(Linea $s.titulo)</h2>")
    $lista = $false; $pieza = ''
    foreach ($x in $s.bloques) {
      if ($x.tipo -eq 'tarea') { if (-not $lista) { [void]$b.Append('<ol>'); $lista = $true }; [void]$b.Append("<li>$(Linea $x.texto)</li>") }
      elseif ($x.tipo -eq 'pieza') { $pieza = "<h3>$(Linea $x.texto)</h3>" }   # solo se escribe si la pieza tiene algo para el alumno
      else {
        if ($pieza) { [void]$b.Append($pieza); $pieza = '' }
        if ($x.tipo -eq 'fallo') { [void]$b.Append((PintarFallo $x)) } else { [void]$b.Append("<p>$(Linea $x.texto)</p>") }
      }
    }
    if ($lista) { [void]$b.Append('</ol>') }
  }
  [void]$b.Append('</body></html>')
  $html = $b.ToString()

  $aviso = ''
  foreach ($n in $nombres) {
    if ($quien.IndexOf($n, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or $n.IndexOf($quien, [StringComparison]::OrdinalIgnoreCase) -ge 0) { continue }
    $re = '(?i)(?<![\p{L}\p{N}])' + [regex]::Escape((Esc $n)) + '(?![\p{L}\p{N}])'
    if ($html -match $re) { $html = $html -replace $re, 'otro alumno'; $aviso = 'Se ha quitado el nombre de otro alumno que salía en la corrección: revísalo antes de subirlo.' }
  }

  $dest = if ($Salida) { $Salida } else { Join-Path $datos ('para_alumnos\' + (($proy -replace '[\\/:*?"<>|]', '_').Trim())) }
  New-Item -ItemType Directory -Force $dest | Out-Null
  $base = (($quien -replace '[\\/:*?"<>|]', '_').Trim().TrimEnd('.')); if (-not $base) { $base = 'alumno' }
  $nom = $base; $k = 2; while ($hechos.ContainsKey("$dest|$nom")) { $nom = "$base ($k)"; $k++ }; $hechos["$dest|$nom"] = 1
  $pdf = Join-Path $dest "$nom.pdf"

  $tmp = Join-Path $env:TEMP ('profesor_inventor_pdf\' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force $tmp | Out-Null
  $fHtml = Join-Path $tmp 'informe.html'; $fPdf = Join-Path $tmp 'informe.pdf'
  [IO.File]::WriteAllText($fHtml, $html, $utf8)
  $arg = @('--headless', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', "--user-data-dir=`"$tmp\perfil`"", "--print-to-pdf=`"$fPdf`"", "`"$(([Uri]$fHtml).AbsoluteUri)`"")
  $proc = Start-Process -FilePath $edge -ArgumentList $arg -PassThru -WindowStyle Hidden
  if (-not $proc.WaitForExit(90000)) { $proc.Kill(); throw 'El navegador no ha terminado de crear el PDF.' }
  for ($i = 0; $i -lt 40 -and -not (Test-Path -LiteralPath $fPdf); $i++) { Start-Sleep -Milliseconds 250 }
  if (-not (Test-Path -LiteralPath $fPdf)) { throw 'No se ha podido crear el PDF.' }
  try { Copy-Item -LiteralPath $fPdf -Destination $pdf -Force } catch { throw "No se puede escribir $pdf. Si lo tienes abierto, ciérralo." }
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  [pscustomobject]@{ pdf = $pdf; alumno = $quien; aviso = $aviso }
}
