# COPIA independiente de la skill del profesor (la otra skill tiene la suya, en su propia carpeta). Si arreglas un fallo aqui, arreglalo tambien alli.
# Compara la GEOMETRIA de piezas .ipt restando los solidos en los dos sentidos (A-B y B-A) en UN solo Inventor OCULTO nuevo (copias en TEMP; no abre los originales).
# A = pieza del alumno, B = modelo de referencia de la profesora. Si no coinciden, prueba las 24 orientaciones de 90 grados alineando el centro de la caja
# (una pieza dibujada en otro plano se compara bien) y dice DONDE queda la diferencia.
# Uso 1 pieza : comparar_geometria.ps1 -a <tu.ipt> -b <profesor.ipt> [-out <.txt en TEMP>]
# Uso varias  : comparar_geometria.ps1 -Pares @("A.ipt|B.ipt|salida1.txt","A2.ipt|B2.ipt|salida2.txt")   (un solo arranque de Inventor para todas)
param([string]$a = "", [string]$b = "", [string[]]$Pares = @(), [double]$umbralMm3 = 0.5, [switch]$SinAlinear, [string]$out = "$env:TEMP\tolva_out\comparacion.txt")
$ErrorActionPreference = 'Stop'
Set-Location $env:TEMP
$sw = [Diagnostics.Stopwatch]::StartNew()
$raiz = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
$lista = @(); if ($a -and $b) { $lista += ,@($a, $b, $out) }
foreach ($p in $Pares) { $x = $p -split '\|'; if ($x.Count -ne 3) { throw "Par mal formado (A|B|salida): $p" }; $lista += ,@($x[0], $x[1], $x[2]) }
if (-not $lista.Count) { throw 'Indica -a y -b, o -Pares "A|B|salida.txt"' }
foreach ($par in $lista) { $o = [IO.Path]::GetFullPath($par[2]); if (-not $o.StartsWith($raiz, [StringComparison]::OrdinalIgnoreCase) -or $o -notmatch '\.txt$') { throw 'El informe solo puede ser un .txt dentro de TEMP.' }; New-Item -ItemType Directory -Force (Split-Path -Parent $o) | Out-Null }
$interop = "C:\Program Files\Autodesk\Inventor 2026\Bin\Public Assemblies\Autodesk.Inventor.Interop.dll"; [void][Reflection.Assembly]::LoadFrom($interop)
$tIni = Get-Date
$antes = @(Get-Process Inventor -ErrorAction SilentlyContinue | ForEach-Object Id)
$inv = New-Object -ComObject Inventor.Application
$nuevo = @(Get-Process Inventor -ErrorAction SilentlyContinue | Where-Object { $antes -notcontains $_.Id } | ForEach-Object Id)
if ($inv.Visible -or $nuevo.Count -ne 1 -or $inv.Documents.Count -gt 0) { "SEGURIDAD: no es una instancia nueva"; exit 1 }
$cand = @(Get-CimInstance Win32_Process -Filter "Name='Inventor.exe'" | Where-Object { $nuevo -contains [int]$_.ProcessId -and $_.CommandLine -match 'Embedding' })
if ($cand.Count -ne 1) { "SEGURIDAD: no se demuestra la propiedad de la instancia; no se cierra"; exit 1 }
$inv.SilentOperation = $true
function Vol($body) { [double]([System.__ComObject].InvokeMember("Volume", [Reflection.BindingFlags]::GetProperty, $null, $body, @([double]0.0001))) * 1000 }
function Caja($bx) { "X[" + [math]::Round($bx.MinPoint.X*10,1) + "," + [math]::Round($bx.MaxPoint.X*10,1) + "] Y[" + [math]::Round($bx.MinPoint.Y*10,1) + "," + [math]::Round($bx.MaxPoint.Y*10,1) + "] Z[" + [math]::Round($bx.MinPoint.Z*10,1) + "," + [math]::Round($bx.MaxPoint.Z*10,1) + "]" }

function Comparar-Par($pa, $pb, $outf) {
  $outf = [IO.Path]::GetFullPath($outf); "" | Out-File $outf -Encoding utf8
  function L($t) { $t | Out-File $outf -Append -Encoding utf8 }
  $t0 = Get-Date; $tmp = Join-Path $env:TEMP ("cmp_" + [Guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $tmp | Out-Null
  $docA = $null; $docB = $null; $resultado = "ERROR"
  try {
    Copy-Item -LiteralPath $pa (Join-Path $tmp "A.ipt"); Copy-Item -LiteralPath $pb (Join-Path $tmp "B.ipt")
    $docA = $inv.Documents.Open((Join-Path $tmp "A.ipt"), $false); $docB = $inv.Documents.Open((Join-Path $tmp "B.ipt"), $false)
    $bA = $docA.ComponentDefinition.SurfaceBodies; $bB = $docB.ComponentDefinition.SurfaceBodies
    L ("A (tu pieza): " + $pa + "  cuerpos=" + $bA.Count + "  volumen=" + [math]::Round($docA.ComponentDefinition.MassProperties.Volume * 1000, 1) + " mm3")
    L ("B (profesor): " + $pb + "  cuerpos=" + $bB.Count + "  volumen=" + [math]::Round($docB.ComponentDefinition.MassProperties.Volume * 1000, 1) + " mm3")
    if ($bA.Count -ne 1 -or $bB.Count -ne 1) { throw "Solo se comparan piezas de un cuerpo." }
    $tb = $inv.TransientBRep; $tg = $inv.TransientGeometry
    $dif = [int][Inventor.BooleanTypeEnum]::kBooleanTypeDifference
    $bodyA = $bA.Item(1); $bodyB = $bB.Item(1)
    $rbA = $docA.ComponentDefinition.RangeBox; $rbB = $docB.ComponentDefinition.RangeBox
    $cA = @((($rbA.MinPoint.X + $rbA.MaxPoint.X) / 2), (($rbA.MinPoint.Y + $rbA.MaxPoint.Y) / 2), (($rbA.MinPoint.Z + $rbA.MaxPoint.Z) / 2))
    $cB = @((($rbB.MinPoint.X + $rbB.MaxPoint.X) / 2), (($rbB.MinPoint.Y + $rbB.MaxPoint.Y) / 2), (($rbB.MinPoint.Z + $rbB.MaxPoint.Z) / 2))
    # Restas con B opcionalmente girado: perm/sg definen R (R*v)_i = sg_i * v[perm_i]; B' = cA + R*(p - cB)
    function Restas($perm, $sg) {
      $x1 = $tb.Copy($bodyA); $y1 = $tb.Copy($bodyB); $x2 = $tb.Copy($bodyA); $y2 = $tb.Copy($bodyB)
      if ($perm) {
        $RcB = @(($sg[0] * $cB[$perm[0]]), ($sg[1] * $cB[$perm[1]]), ($sg[2] * $cB[$perm[2]]))
        $o = $tg.CreatePoint(($cA[0] - $RcB[0]), ($cA[1] - $RcB[1]), ($cA[2] - $RcB[2]))
        $ax = @(); foreach ($j in 0..2) { $ax += ,@($(if ($perm[0] -eq $j) { $sg[0] } else { 0 }), $(if ($perm[1] -eq $j) { $sg[1] } else { 0 }), $(if ($perm[2] -eq $j) { $sg[2] } else { 0 })) }
        $m = $tg.CreateMatrix(); $m.SetCoordinateSystem($o, $tg.CreateVector($ax[0][0], $ax[0][1], $ax[0][2]), $tg.CreateVector($ax[1][0], $ax[1][1], $ax[1][2]), $tg.CreateVector($ax[2][0], $ax[2][1], $ax[2][2]))
        $tb.Transform($y1, $m); $tb.Transform($y2, $m)
      }
      $vAB = 0.0; $boxAB = $null; try { $tb.DoBoolean($x1, $y1, $dif); $vAB = Vol $x1; $boxAB = $x1.RangeBox } catch {}
      $vBA = 0.0; $boxBA = $null; try { $tb.DoBoolean($y2, $x2, $dif); $vBA = Vol $y2; $boxBA = $y2.RangeBox } catch {}
      return [pscustomobject]@{ AB = [math]::Abs($vAB); BA = [math]::Abs($vBA); BoxAB = $boxAB; BoxBA = $boxBA }
    }
    $r0 = Restas $null $null; $mejor = $r0; $desc = "misma orientacion y origen que el modelo del profesor"
    if (($r0.AB + $r0.BA) -ge $umbralMm3 -and -not $SinAlinear) {
      $perms = @(@(0,1,2), @(0,2,1), @(1,0,2), @(1,2,0), @(2,0,1), @(2,1,0)); $par = @(1,-1,-1,1,1,-1)
      $mejorPerm = $null; $mejorSg = $null
      for ($pi2 = 0; $pi2 -lt 6; $pi2++) { for ($s = 0; $s -lt 8; $s++) {
        $sg = @((1 - 2 * ($s -band 1)), (1 - 2 * (($s -shr 1) -band 1)), (1 - 2 * (($s -shr 2) -band 1)))
        if (($par[$pi2] * $sg[0] * $sg[1] * $sg[2]) -ne 1) { continue }
        $r = Restas $perms[$pi2] $sg
        if (($r.AB + $r.BA) -lt ($mejor.AB + $mejor.BA)) { $mejor = $r; $mejorPerm = $perms[$pi2]; $mejorSg = $sg }
      } }
      if ($mejorPerm) { $desc = "tu pieza esta en OTRA ORIENTACION/ORIGEN: se alineo girandola (eje X'=" + $mejorSg[0] + "*eje" + $mejorPerm[0] + ", Y'=" + $mejorSg[1] + "*eje" + $mejorPerm[1] + ", Z'=" + $mejorSg[2] + "*eje" + $mejorPerm[2] + " con 0=X,1=Y,2=Z) y centrando las cajas envolventes" }
    }
    L ("Orientacion: " + $desc)
    L ("Material que SOBRA en tu pieza (esta en la tuya y no en la del profesor): " + [math]::Round($mejor.AB, 3) + " mm3" + $(if ($mejor.BoxAB -and $mejor.AB -gt 0.001) { "  caja " + (Caja $mejor.BoxAB) } else { "" }))
    L ("Material que FALTA en tu pieza (esta en la del profesor y no en la tuya): " + [math]::Round($mejor.BA, 3) + " mm3" + $(if ($mejor.BoxBA -and $mejor.BA -gt 0.001) { "  caja " + (Caja $mejor.BoxBA) } else { "" }))
    L ("(coordenadas de las cajas: sistema de TU pieza, en mm)")
    $igual = (($mejor.AB + $mejor.BA) -lt $umbralMm3)
    $resultado = $(if ($igual) { "GEOMETRIA IGUAL (diferencia < " + $umbralMm3 + " mm3 en los dos sentidos)" } else { "GEOMETRIA DISTINTA (sobra " + [math]::Round($mejor.AB,2) + " mm3, falta " + [math]::Round($mejor.BA,2) + " mm3)" })
  } catch { L ("ERROR: " + $_.Exception.Message + " | linea " + $_.InvocationInfo.ScriptLineNumber) }
  finally {
    foreach ($d in @($docA, $docB)) { try { if ($null -ne $d) { $d.Close($true) } } catch {} }
    try { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue } catch {}
  }
  L ("RESULTADO: " + $resultado); L ("Duracion: " + [math]::Round(((Get-Date) - $t0).TotalSeconds) + " s")
  return $resultado
}

try { foreach ($par in $lista) { $r = Comparar-Par $par[0] $par[1] $par[2]; (Split-Path -Leaf $par[0]) + " -> " + $r } }
finally { try { $inv.Quit() } catch {}; try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($inv) } catch {}
  # si la instancia que creo ESTE script (su PID) no ha salido a los 20 s, se cierra; nunca otra
  $t1 = Get-Date; while ((Get-Process -Id $nuevo[0] -ErrorAction SilentlyContinue) -and ((Get-Date) - $t1).TotalSeconds -lt 20) { Start-Sleep 1 }
  try { Stop-Process -Id $nuevo[0] -Force -Confirm:$false -ErrorAction Stop } catch {} }
"Duracion total: " + [math]::Round($sw.Elapsed.TotalSeconds) + " s"
