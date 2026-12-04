# COPIA independiente de la otra skill (cada una va en su carpeta). Un fallo del arbol/bocetos se arregla en las dos; "plano=/dir=" (detector de operaciones que se podian unir) es solo de esta copia.
# Lee (trabaja sobre una COPIA en TEMP, sin guardar) el arbol paso a paso de todas las .ipt de una carpeta con un Inventor oculto nuevo.
param([Parameter(Mandatory=$true)][string]$src, [string]$out = "$env:TEMP\tolva_out\estudio.txt")
function Copia-Temp([string]$p) { $d = Join-Path $env:TEMP ('lectura_' + [Guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $d | Out-Null; $c = Join-Path $d ([IO.Path]::GetFileName($p)); Copy-Item -LiteralPath $p $c; return $c }   # abrir invisible NO es solo lectura: se trabaja sobre una copia
$out = [IO.Path]::GetFullPath($out); if (-not ($out.StartsWith(([IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'), [StringComparison]::OrdinalIgnoreCase)) -or $out -notmatch '\.txt$') { throw 'SEGURIDAD: el informe solo puede ser un .txt dentro de TEMP' }
Add-Type -AssemblyName Microsoft.VisualBasic
"" | Out-File $out -Encoding utf8
function L($t) { $t | Out-File $out -Append -Encoding utf8 }
function C($b) { "Z[" + [math]::Round($b.MinPoint.Z*10,2) + "," + [math]::Round($b.MaxPoint.Z*10,2) + "] X[" + [math]::Round($b.MinPoint.X*10,2) + "," + [math]::Round($b.MaxPoint.X*10,2) + "] Y[" + [math]::Round($b.MinPoint.Y*10,2) + "," + [math]::Round($b.MaxPoint.Y*10,2) + "]" }
function Pt($p) { "(" + [math]::Round($p.X*10,1) + "," + [math]::Round($p.Y*10,1) + ")" }
function Suelta($e) {   # descripcion corta (mm) de una entidad del boceto que no esta restringida
  try { switch ([Microsoft.VisualBasic.Information]::TypeName($e)) {
    'SketchLine'   { $a = $e.StartSketchPoint.Geometry; $b = $e.EndSketchPoint.Geometry; $o = if ([math]::Abs($a.Y-$b.Y) -lt 1e-6) { 'horizontal ' } elseif ([math]::Abs($a.X-$b.X) -lt 1e-6) { 'vertical ' } else { '' }; return ("linea " + $o + (Pt $a) + "-" + (Pt $b)) }
    'SketchArc'    { return ("arco r=" + [math]::Round($e.Radius*10,1) + " centro " + (Pt $e.CenterSketchPoint.Geometry)) }
    'SketchCircle' { return ("circulo r=" + [math]::Round($e.Radius*10,1) + " centro " + (Pt $e.CenterSketchPoint.Geometry)) }
    'SketchPoint'  { return ("punto " + (Pt $e.Geometry)) }
    default        { return [Microsoft.VisualBasic.Information]::TypeName($e) } } } catch { return "entidad" }
}
$tipos = @{ 83910656="Extrusion"; 83914240="Revolucion"; 83909120="Chaflan"; 83911680="Empalme"; 83912192="Agujero"; 83919104="Rosca"; 83917312="PatronCircular"; 83918080="PatronRect"; 83913984="Simetria"; 83910912="Vaciado" }
$tIni = Get-Date
$antes = @(Get-Process Inventor -ErrorAction SilentlyContinue | ForEach-Object Id)
$inv = New-Object -ComObject Inventor.Application
$nuevo = @(Get-Process Inventor -ErrorAction SilentlyContinue | Where-Object { $antes -notcontains $_.Id } | ForEach-Object Id)
if ($inv.Visible -or $nuevo.Count -ne 1 -or $inv.Documents.Count -gt 0) { L "SEGURIDAD"; exit }
$inv.SilentOperation = $true
$t0 = Get-Date; while (-not $inv.Ready -and ((Get-Date) - $t0).TotalSeconds -lt 180) { Start-Sleep 2 }
foreach ($file in (Get-ChildItem $src -Filter *.ipt -File)) {
  L "######################################################"
  L ("PIEZA: " + $file.Name)
  try {
    $doc = $inv.Documents.OpenWithOptions((Copia-Temp $file.FullName), $null, $false)
  } catch { try { $doc = $inv.Documents.Open((Copia-Temp $file.FullName), $false) } catch { L ("  no se abre: " + $_.Exception.Message); continue } }
  try {
    $def = $doc.ComponentDefinition
    $dt = $doc.PropertySets.Item("Design Tracking Properties"); $su = $doc.PropertySets.Item("Inventor Summary Information")
    L ("Autor=" + $su.Item("Author").Value + " | Diseñador=" + $dt.Item("Designer").Value + " | PartNumber=" + $dt.Item("Part Number").Value + " | Desc=" + $dt.Item("Description").Value + " | Material=" + $doc.ActiveMaterial.DisplayName + " | Stock=" + $dt.Item("Stock Number").Value)
    L ("SubType=" + $doc.SubType + " | Vol cm3=" + [math]::Round($def.MassProperties.Volume,3) + " | Caja " + (C $def.RangeBox))
    # TODAS las iProperties con valor (Resumen, Documento, Proyecto/Estado y Personalizadas) para compararlas con la pieza de referencia
    $ip = @(); foreach ($psn in @("Inventor Summary Information", "Inventor Document Summary Information", "Design Tracking Properties", "Inventor User Defined Properties")) {
      try { foreach ($pr in $doc.PropertySets.Item($psn)) { try { $v = $pr.Value; if ($null -ne $v -and ($v -is [string] -or $v -is [ValueType]) -and -not ($v -is [DateTime]) -and "$v".Trim() -and $pr.Name -notmatch 'Thumbnail|Icon|Time|Date|Template|Revision Id|SubType|Design Status|Flat Pattern|Identifier|Revit|Sheet Metal|Weld|Categories|Appearance|Material$|Mass|Density|Volume|Area|Cost$' ) { $ip += ($pr.Name + "=" + ("$v" -replace '[\r\n|]+', ' ').Trim()) } } catch {} } } catch {} }
    L ("IPROP " + ($ip -join " | "))
    $cc = $false; try { $cc = [bool]$def.IsContentMember } catch {}; L ("CONTENIDO=" + $cc)
    foreach ($wp in $def.WorkPlanes) { if ($wp.IsCoordinateSystemElement) { continue }; $s = ""; try { $s = " desfase=" + $wp.Definition.Offset.Expression } catch {}; L ("  PLANO " + $wp.Name + " def=" + $wp.DefinitionType + $s) }
    foreach ($wa in $def.WorkAxes) { if ($wa.IsCoordinateSystemElement) { continue }; L ("  EJE " + $wa.Name + " def=" + $wa.DefinitionType) }
    $paso = 0
    foreach ($f in $def.Features) {
      $paso++
      $t = [Microsoft.VisualBasic.Information]::TypeName($f) -replace 'Feature$',''
      $s = "  " + $paso + ") " + $f.Name + " [" + $t + "]"
      if ($f.Suppressed) { $s += " SUPRIMIDA" }
      try { $s += " op=" + @{20481="Unir";20482="Cortar";20483="Intersecar";20485="NuevoSolido"}[[int]$f.Operation] } catch {}
      try { $sk = $f.Profile.Parent; $s += " boceto=" + $sk.Name } catch {}
      try { $s += " dist=" + $f.Definition.Extent.Distance.Expression } catch {}
      try { $s += " dist2=" + $f.Definition.ExtentTwo.Distance.Expression } catch {}
      try { $s += " ext=" + $f.ExtentType } catch {}
      # plano del boceto (normal@distancia, mm) y sentido: sirven para detectar dos extrusiones que podian ser una (SOLO EN ESTA COPIA)
      try { if ($t -eq 'Extrude') { $g = $f.Profile.Parent.PlanarEntityGeometry; $nv = $g.Normal; $rp = $g.RootPoint; $sg = 1; foreach ($cc in @($nv.X, $nv.Y, $nv.Z)) { if ([math]::Abs($cc) -gt 1e-6) { if ($cc -lt 0) { $sg = -1 }; break } }
          $s += " plano=" + [math]::Round($sg*$nv.X,3) + "," + [math]::Round($sg*$nv.Y,3) + "," + [math]::Round($sg*$nv.Z,3) + "@" + [math]::Round($sg*($nv.X*$rp.X + $nv.Y*$rp.Y + $nv.Z*$rp.Z)*10,2); $s += " dir=" + [int]$f.Definition.Direction } } catch {}
      try { $s += " ang=" + $f.Definition.Extent.Angle.Expression } catch {}
      try { $s += " D=" + $f.HoleDiameter.Expression } catch {}
      try { if ($f.CSinkDiameter) { $s += " avell=" + $f.CSinkDiameter.Expression + "x" + $f.CSinkAngle.Expression } } catch {}
      try { if ($f.CBoreDiameter) { $s += " cajeado=" + $f.CBoreDiameter.Expression + "x" + $f.CBoreDepth.Expression } } catch {}
      try { if ($f.Tapped) { $s += " ROSCA=" + $f.TapInfo.ThreadDesignation + " clase=" + $f.TapInfo.Class + " completa=" + $f.TapInfo.FullThreadDepth; try { $s += " prof=" + $f.TapInfo.ThreadDepth.Expression } catch {} } } catch {}
      try { $s += " profAg=" + $f.Extent.Distance.Expression } catch {}
      try { $s += " puntaAg=" + $f.BottomTipAngle.Expression } catch {}
      try { $s += " nAg=" + $f.HoleCenterPoints.Count } catch {}
      try { $s += " chaflan=" + $f.Definition.Distance.Expression + " aristas=" + $f.Definition.ChamferedEdges.Count } catch { try { $s += " chaflan=" + $f.Definition.Distance.Expression } catch {} }
      try { $s += " empalme=" + $f.EdgeSetItem(1).Radius.Expression } catch { try { $s += " empalme=" + $f.FilletDefinition.EdgeSetItem(1).Radius.Expression } catch {} }
      try { $s += " cantidad=" + $f.Count.Expression + " angulo=" + $f.Angle.Expression } catch {}
      try { $s += " rosca=" + $f.ThreadInfo.ThreadDesignation + " completa=" + $f.FullDepth } catch {}
      try { $s += " caja=" + (C $f.RangeBox) } catch {}
      try { if ([int]$f.HealthStatus -ne 11778) { $s += " SALUD=" + [int]$f.HealthStatus } } catch {}   # 11778 = al dia; otro valor = operacion rota o desactualizada
      L $s
    }
    foreach ($sk in $def.Sketches) {
      $pl = ""; try { $pl = $sk.PlanarEntity.Name } catch { try { $pl = "cara" } catch {} }
      if (-not $pl) { $pl = "cara" }
      $dims = @(); foreach ($d in $sk.DimensionConstraints) { $dims += ($d.Parameter.Expression + $(if ($d.Driven) {"(ref)"} else {""})) }
      $gc = @{}; foreach ($g in $sk.GeometricConstraints) { $k = "$($g.Type)"; $gc[$k] = 1 + [int]$gc[$k] }
      $nproy = 0; foreach ($e in $sk.SketchEntities) { try { if ($e.Reference) { $nproy++ } } catch {} }
      $ncons = 0; foreach ($e in $sk.SketchLines) { if ($e.Construction) { $ncons++ } }; foreach ($e in $sk.SketchCircles) { if ($e.Construction) { $ncons++ } }
      # solapes: textos de cota a menos de 4 mm entre si
      $tp = @(); foreach ($d in $sk.DimensionConstraints) { try { $tp += ,@($d.TextPoint.X, $d.TextPoint.Y, $d.Parameter.Expression) } catch {} }
      $sol = @(); for ($a = 0; $a -lt $tp.Count; $a++) { for ($b = $a + 1; $b -lt $tp.Count; $b++) { $dd = [math]::Sqrt([math]::Pow($tp[$a][0]-$tp[$b][0],2) + [math]::Pow($tp[$a][1]-$tp[$b][1],2)) * 10; if ($dd -lt 4) { $sol += ($tp[$a][2] + "~" + $tp[$b][2]) } } }
      # estado del boceto (docs Autodesk ConstraintStatusEnum): 51713 completo | 51714 infrarrestringido | 51715 sobrerrestringido | 51716 desconocido.
      # La API a veces miente (bug conocido INVGEN-52646: dice "completo" con puntos libres), asi que ademas se mira CADA entidad y CADA punto no proyectado.
      $cs = 0; try { $cs = [int]$sk.ConstraintStatus } catch {}
      $entNo = 0; $libres = @(); foreach ($coll in @($sk.SketchLines, $sk.SketchCircles, $sk.SketchArcs, $sk.SketchEllipses, $sk.SketchSplines, $sk.SketchPoints)) { foreach ($e in $coll) { try { if (-not $e.Reference -and [int]$e.ConstraintStatus -ne 51713) { $entNo++; $libres += (Suelta $e) } } catch {} } }
      $ls = @($libres | Where-Object { $_ -notmatch '^punto' }); if (-not $ls.Count) { $ls = $libres }   # los puntos sueltos son extremos de las lineas/arcos ya listados
      $estSk = switch ($cs) { 51713 { "RESTRINGIDO" } 51714 { "no restringido" } 51715 { "SOBRERRESTRINGIDO" } default { "ESTADO DESCONOCIDO" } }
      if ($cs -eq 51713 -and $entNo -gt 0) { $estSk = "DISCREPANCIA (la API dice restringido pero hay " + $entNo + " entidades o puntos libres)" } elseif ($entNo -gt 0) { $estSk += " (" + $entNo + " entidades o puntos libres)" }
      $sinUso = $false; try { if (-not $sk.Consumed) { $sinUso = $true } } catch {}
      # tipos de restricciones geometricas por nombre
      $gn = @{}; foreach ($g in $sk.GeometricConstraints) { $k = ([Microsoft.VisualBasic.Information]::TypeName($g) -replace 'Constraint$',''); $gn[$k] = 1 + [int]$gn[$k] }
      L ("  BOCETO " + $sk.Name + " en " + $pl + " | " + $estSk + " | lin=" + $sk.SketchLines.Count + " circ=" + $sk.SketchCircles.Count + " arc=" + $sk.SketchArcs.Count + " proy=" + $nproy + " constr=" + $ncons + $(if ($ls.Count) { " | LIBRES: " + ($ls -join "; ") } else { "" }) + " | cotas: " + ($dims -join ", ") + " | restr: " + (($gn.GetEnumerator() | % { $_.Key + "x" + $_.Value }) -join " ") + $(if ($sol.Count) { " | SOLAPES: " + ($sol -join "; ") } else { "" }) + $(if ($sinUso) { " | SIN USAR" } else { "" }))
    }
  } catch { L ("  ERROR: " + $_.Exception.Message) }
  try { $doc.Close($true) } catch {}
}
try { $inv.Quit() } catch {}
try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($inv) } catch {}
# si el Inventor oculto que creo ESTE script no se ha cerrado a los 20 s, se cierra (solo ese)
$t1 = Get-Date; while ((Get-Process -Id $nuevo[0] -ErrorAction SilentlyContinue) -and ((Get-Date) - $t1).TotalSeconds -lt 20) { Start-Sleep 1 }
try { Stop-Process -Id $nuevo[0] -Force -Confirm:$false -ErrorAction Stop } catch {}L "FIN"
