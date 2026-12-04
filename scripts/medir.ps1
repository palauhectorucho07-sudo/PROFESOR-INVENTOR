# Mide dentro de Inventor lo que el informe automatico no dice, para resolver dudas sin adivinar.
# Abre COPIAS (descomprime antes el .zip en una carpeta temporal) y no guarda nada.
# Uso: powershell -ExecutionPolicy Bypass -File medir.ps1 -Dir <carpeta> -Piezas CB_01,CB_02 [-Ensamblajes CB_00] [-Aristas] -Out <salida.txt>
# Por pieza: caja, volumen, iProperties, caras cilindricas (radio, eje, extension), otras caras curvas,
#   caras de cada Chaflan/Empalme, separaciones de Patron rectangular, parametros (largo de Rosca, etc.)
#   y arcos de cada boceto en 3D. Con -Aristas, tambien las aristas rectas de mas de 100 mm.
# Por ensamblaje: iProperties, subconjuntos (rigido/flexible) e interferencias entre todas sus piezas.
param([Parameter(Mandatory)][string]$Dir, [string[]]$Piezas = @(), [string[]]$Ensamblajes = @(), [switch]$Aristas, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Continue'
$Piezas = @($Piezas | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() -replace '\.(ipt|iam)$', '' } | Where-Object { $_ })        # con -File llega "a,b" como un solo texto
$Ensamblajes = @($Ensamblajes | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() -replace '\.(ipt|iam)$', '' } | Where-Object { $_ })
if (Get-Process Inventor -ErrorAction SilentlyContinue) { "ERROR: Inventor ya esta abierto. Cierralo (o espera a que acabe corregir.ps1) y repite."; exit 1 }
$L = New-Object System.Collections.Generic.List[string]
function W($s) { $L.Add($s) }
function F($v) { [math]::Round($v * 10, 2) }                       # cm -> mm
function P3($p) { "(" + (F $p.X) + "; " + (F $p.Y) + "; " + (F $p.Z) + ")" }
function Caja($b) { (P3 $b.MinPoint) + "-" + (P3 $b.MaxPoint) }
$NOMBRES = 'Part Number','Description','Material','Stock Number','Title','Project','Comments','Author','Designer'

function Props($doc) {
  $v = @{}
  foreach ($ps in $doc.PropertySets) { foreach ($p in $ps) { if ($NOMBRES -contains $p.Name) { try { $v[$p.Name] = [string]$p.Value } catch {} } } }
  W ("   iProps: " + (($NOMBRES | ForEach-Object { "$_=[" + $v[$_] + "]" }) -join ' '))
}

function Caras($titulo, $feats) {
  foreach ($f in $feats) {
    $n = 0; $ar = 0; $cajas = @()
    foreach ($c in $f.Faces) { $n++; $ar += $c.Evaluator.Area * 100; $cajas += (Caja $c.Evaluator.RangeBox) }
    W ("   " + $f.Name + ": " + $n + " caras, " + [math]::Round($ar, 1) + " mm2")
    foreach ($k in $cajas) { W ("      cara " + $k) }
  }
}

function Pieza($nombre) {
  W ""; W "=== PIEZA $nombre"
  try {
    $doc = $inv.Documents.Open((Join-Path $Dir "$nombre.ipt"), $false)
    $def = $doc.ComponentDefinition
    W ("   caja " + (Caja $def.RangeBox) + " | volumen " + [math]::Round($def.MassProperties.Volume, 3) + " cm3")
    Props $doc
    $vistos = @{}
    foreach ($b in $def.SurfaceBodies) {
      foreach ($c in $b.Faces) {
        $t = $c.SurfaceType
        if ($t -eq 5890) { continue }                                 # cara plana
        if ($t -eq 5891) {                                           # cilindro
          $g = $c.Geometry; $a = $g.AxisVector
          $k = "   cil R=" + (F $g.Radius) + " dir(" + [math]::Round($a.X,2) + "," + [math]::Round($a.Y,2) + "," + [math]::Round($a.Z,2) + ") " + (Caja $c.Evaluator.RangeBox)
        } else { $k = "   cara curva tipo $t " + (Caja $c.Evaluator.RangeBox) }
        if (-not $vistos.ContainsKey($k)) { $vistos[$k] = 1; W $k }
      }
      if ($Aristas) {
        foreach ($e in $b.Edges) {
          try { if ($e.GeometryType -eq 5124) { $a = $e.StartVertex.Point; $z = $e.StopVertex.Point; $len = $a.DistanceTo($z) * 10; if ($len -gt 100) { W ("   arista " + [math]::Round($len, 2) + " de " + (P3 $a) + " a " + (P3 $z)) } } } catch {}
        }
      }
    }
    Caras 'Chaflan' $def.Features.ChamferFeatures
    Caras 'Empalme' $def.Features.FilletFeatures
    foreach ($f in $def.Features.RectangularPatternFeatures) { try { W ("   " + $f.Name + ": X " + $f.XCount.Value + " a " + (F $f.XSpacing.Value) + " | Y " + $f.YCount.Value + " a " + (F $f.YSpacing.Value)) } catch {} }
    foreach ($f in $def.Features.ThreadFeatures) { $s = "   " + $f.Name; try { $s += " " + $f.ThreadInfo.ThreadDesignation } catch {}; W ($s + " (largo: ver parametros)") }
    W ("   parametros: " + ((@($def.Parameters.ModelParameters) | ForEach-Object { $_.Name + "=" + $_.Expression }) -join ' | '))
    foreach ($sk in $def.Sketches) {
      $arcos = @($sk.SketchArcs | ForEach-Object { try { "R" + (F $_.Radius) + "@" + (P3 $_.CenterSketchPoint.Geometry3d) } catch {} })
      W ("   " + $sk.Name + ": " + $sk.SketchLines.Count + " lineas, " + $sk.SketchArcs.Count + " arcos, " + $sk.SketchCircles.Count + " circulos" + $(if ($arcos.Count) { " | arcos " + ($arcos -join ' ') } else { "" }))
    }
    $doc.Close($true)
  } catch { W "   ERROR: $_" }
}

function Ensamblaje($nombre) {
  W ""; W "=== ENSAMBLAJE $nombre"
  try {
    $doc = $inv.Documents.Open((Join-Path $Dir "$nombre.iam"), $false)
    Props $doc
    $def = $doc.ComponentDefinition
    $col = $inv.TransientObjects.CreateObjectCollection()
    foreach ($o in $def.Occurrences) {
      [void]$col.Add($o)
      try { if ($o.DefinitionDocumentType -eq 12291) { W ("   subconjunto " + $o.Name + " flexible=" + $o.Flexible + " " + (Caja $o.RangeBox)) } } catch {}
    }
    try {
      $res = $def.AnalyzeInterference($col)
      W ("   INTERFERENCIAS: " + $res.Count)
      foreach ($r in $res) { W ("      " + $r.OccurrenceOne.Name + " <-> " + $r.OccurrenceTwo.Name + " | " + [math]::Round($r.Volume * 1000, 1) + " mm3") }
    } catch { W "   interferencias: ERROR $_" }
    $doc.Close($true)
  } catch { W "   ERROR: $_" }
}

$inv = $null
try {
  $inv = New-Object -ComObject Inventor.Application
  $inv.Visible = $false; $inv.SilentOperation = $true
  foreach ($p in $Piezas) { Pieza $p }
  foreach ($a in $Ensamblajes) { Ensamblaje $a }
} finally {
  if ($inv) { try { $inv.Quit() } catch {}; [void][Runtime.InteropServices.Marshal]::ReleaseComObject($inv) }
  $L | Out-File -FilePath $Out -Encoding utf8
  "Hecho: $($L.Count) lineas en $Out"
}
