# CORREGIR ENSAMBLAJE (un comando): lee un .iam de un alumno en solo lectura (COPIA en TEMP, Inventor oculto nuevo) y deja un informe para el profesor.
# Comprueba: pieza fija, restricciones (tipo, salud 11778 = sana, 11787 = redundante, suprimidas), grados de libertad de cada pieza, referencias perdidas,
# piezas de la carpeta que no estan en el ensamblaje, ocurrencias repetidas sin patron, posicion de cada pieza (para compararla con las cotas del plano).
# Uso: powershell -ExecutionPolicy Bypass -File corregir_ensamblaje.ps1 -Ensamblaje <ruta .iam> [-Salida <carpeta nueva>]
param([Parameter(Mandatory=$true)][string]$Ensamblaje, [string]$Salida = "")
$ErrorActionPreference = 'Stop'
Set-Location $env:TEMP
$sw = [Diagnostics.Stopwatch]::StartNew()
if (-not (Test-Path -LiteralPath $Ensamblaje) -or [IO.Path]::GetExtension($Ensamblaje).ToLower() -ne '.iam') { throw "Ensamblaje: indica la ruta de un archivo .iam" }
$Ensamblaje = (Resolve-Path -LiteralPath $Ensamblaje).Path
$interop = "C:\Program Files\Autodesk\Inventor 2026\Bin\Public Assemblies\Autodesk.Inventor.Interop.dll"
Add-Type -Path $interop
Add-Type -ReferencedAssemblies $interop -TypeDefinition @'
public static class DofAyuda {
    // GetDegreesOfFreedom tiene parametros de salida: desde PowerShell hace falta este ayudante
    public static string Get(object occ) {
        int t; int r; Inventor.ObjectsEnumerator tv; Inventor.ObjectsEnumerator rv; Inventor.Point c;
        ((Inventor.ComponentOccurrence)occ).GetDegreesOfFreedom(out t, out tv, out r, out rv, out c);
        return t + "," + r;
    }
}
'@
Add-Type -AssemblyName Microsoft.VisualBasic
$base = ([IO.Path]::GetFileNameWithoutExtension($Ensamblaje) -replace '[^A-Za-z0-9_-]', '_')
if (-not $Salida) { $Salida = Join-Path $env:TEMP ("correccion_inventor\ens_" + $base + "_" + (Get-Date -Format 'HHmmss')) }
$w = [IO.Path]::GetFullPath($Salida); if (Test-Path -LiteralPath $w) { throw "La carpeta de salida ya existe" }
New-Item -ItemType Directory $w | Out-Null
# copia de la carpeta del ensamblaje (sin OldVersions ni Design Data) para que las referencias relativas se resuelvan
$dirOrig = Split-Path -Parent $Ensamblaje; $cp = Join-Path $w 'copia'
New-Item -ItemType Directory $cp | Out-Null
foreach ($f in @(Get-ChildItem -LiteralPath $dirOrig -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\(OldVersions|Design Data)\\' -and $_.Extension -match '^\.(ipt|iam|ipj)$' })) {
  $rel = $f.FullName.Substring($dirOrig.TrimEnd('\').Length + 1); $dst = Join-Path $cp $rel; New-Item -ItemType Directory -Force (Split-Path -Parent $dst) | Out-Null; Copy-Item -LiteralPath $f.FullName $dst
}
$iamCopia = Join-Path $cp ([IO.Path]::GetFileName($Ensamblaje))
$informe = Join-Path $w 'informe_ensamblaje.md'
$L = New-Object System.Collections.ArrayList; $av = New-Object System.Collections.ArrayList
function A($t) { [void]$L.Add($t) }
function Aviso($t) { [void]$av.Add($t) }
function mm($v) { [math]::Round([double]$v * 10, 2) }

$tIni = Get-Date
$antes = @(Get-Process Inventor -ErrorAction SilentlyContinue | ForEach-Object Id)
$inv = New-Object -ComObject Inventor.Application
$nuevo = @(Get-Process Inventor -ErrorAction SilentlyContinue | Where-Object { $antes -notcontains $_.Id } | ForEach-Object Id)
if ($inv.Visible -or $nuevo.Count -ne 1 -or $inv.Documents.Count -gt 0) { Set-Content $informe "SEGURIDAD: no es una instancia nueva e invisible de Inventor; no se hace nada." -Encoding UTF8; "SEGURIDAD: no es una instancia nueva"; exit 1 }
$inv.SilentOperation = $true
$doc = $null
try {
  $t0 = Get-Date; while (-not $inv.Ready -and ((Get-Date) - $t0).TotalSeconds -lt 180) { Start-Sleep 2 }
  $nv = $inv.TransientObjects.CreateNameValueMap(); [void]$nv.Add('SkipAllUnresolvedFiles', $true)
  $doc = $inv.Documents.OpenWithOptions($iamCopia, $nv, $false)
  if ([int]$doc.DocumentType -ne 12291) { throw "No es un ensamblaje (.iam)" }
  $def = $doc.ComponentDefinition
  # analisis de redundancias de Inventor (opcion de aplicacion "Habilitar analisis de relaciones redundantes"), si la API lo permite
  $redundancia = 'no disponible por API'
  try { $inv.AssemblyOptions.EnableConstraintRedundancyAnalysis = $true; $inv.AssemblyOptions.EnableRelatedConstraintFailureAnalysis = $true; $redundancia = 'activado (opcion de aplicacion EnableConstraintRedundancyAnalysis)' } catch { $redundancia = 'no se pudo activar: ' + $_.Exception.Message }
  try { [void]$doc.Rebuild2($true) } catch { try { [void]$doc.Update2($true) } catch {} }
  A "# Informe de ensamblaje (generado por corregir_ensamblaje.ps1)"
  A "Ensamblaje del alumno: $Ensamblaje (se analizo una copia en $cp)"
  A "Analisis de relaciones redundantes de Inventor: $redundancia"
  A ""

  function Ruta-Doc($occ) { $r = '?'; try { $r = [string]$occ.ReferencedDocumentDescriptor.FullDocumentName } catch {}; if ([string]::IsNullOrWhiteSpace($r)) { $r = '?' }; return $r }
  function Hoja($p) { if ([string]::IsNullOrWhiteSpace($p)) { return '?' }; try { return (Split-Path -Leaf $p) } catch { return '?' } }
  function Analizar($d, $nivel, $prefijo) {
    $occs = @($d.Occurrences)
    A ("## " + $(if ($nivel -eq 0) { "Ensamblaje principal" } else { "Subensamblaje " + $prefijo }) + ": " + $occs.Count + " ocurrencias, " + @($d.Constraints).Count + " restricciones, " + @($d.Joints).Count + " uniones (Joints)")
    A "| Ocurrencia | Archivo | Fija | Suprimida | Restricciones | Grados de libertad (trasl,rot) | Posicion mm (x,y,z) |"
    A "|---|---|---|---|---|---|---|"
    $fijas = 0; $nombres = @{}
    foreach ($o in $occs) {
     try {
      $arch = Hoja (Ruta-Doc $o)
      if ($arch -eq '?') { $arch = '(sin archivo de pieza: cordon de soldadura o componente interno; no se corrige)' }
      $falta = $false; try { $falta = [bool]$o.ReferencedDocumentDescriptor.ReferenceMissing } catch {}
      $fija = $false; try { $fija = [bool]$o.Grounded } catch {}
      $sup = $false; try { $sup = [bool]$o.Suppressed } catch {}
      $nc = 0; try { $nc = @($o.Constraints).Count } catch {}
      $patron = $false; try { $patron = [bool]$o.IsPatternElement } catch {}
      $dof = '-'; if ($nivel -eq 0) { try { $dof = [DofAyuda]::Get($o) } catch { $dof = '?' } }
      $pos = '-'; try { $tr = $o.Transformation.Translation; $pos = [string]::Join(" ; ", @((mm $tr.X).ToString([Globalization.CultureInfo]::InvariantCulture), (mm $tr.Y).ToString([Globalization.CultureInfo]::InvariantCulture), (mm $tr.Z).ToString([Globalization.CultureInfo]::InvariantCulture))) } catch {}
      A ("| " + $o.Name + " | " + $arch + $(if ($falta) { " (FALTA EL ARCHIVO)" } else { "" }) + $(if ($patron) { " (elemento de patron)" } else { "" }) + " | " + $(if ($fija) { 'si' } else { 'no' }) + " | " + $(if ($sup) { 'si' } else { 'no' }) + " | " + $nc + " | " + $dof + " | " + $pos + " |")
      if ($fija) { $fijas++ }
      if ($falta) { Aviso ("[MAL E4] referencia perdida: " + $o.Name + " (" + $arch + ")") }
      if ($sup) { Aviso ("[SOBRA E3] ocurrencia suprimida: " + $o.Name) }
      # el arbitro son los grados de libertad (un elemento de patron no tiene restricciones propias y puede estar completamente restringido)
      if ($dof -match '^(\d),(\d)$' -and -not $fija) { if ([int]$Matches[1] + [int]$Matches[2] -gt 0 -and $nc -eq 0 -and -not $patron -and -not $sup) { Aviso ("[MAL E1] pieza libre (ni fija ni restringida): " + $o.Name) } elseif ([int]$Matches[1] + [int]$Matches[2] -gt 0) { Aviso ("[MAL E1] grados de libertad sin restringir en " + $o.Name + ": traslacion " + $Matches[1] + ", rotacion " + $Matches[2] + " (solo es correcto si el plano pide que esta pieza se mueva: mecanismo)") } }
      if ($nombres.ContainsKey($arch)) { $nombres[$arch]++ } else { $nombres[$arch] = 1 }
     } catch {
      $nom = '?'; try { $nom = [string]$o.Name } catch {}
      A ("| " + $nom + " | ? (no se pudo leer esta ocurrencia) | ? | ? | ? | ? | ? |")
      Aviso ("[DUDA] no se pudo leer la ocurrencia " + $nom + " (" + $_.Exception.Message + "); revisarla a mano en Inventor")
     }
    }
    if ($nivel -eq 0 -and $fijas -eq 0 -and $occs.Count) { Aviso "[MAL E1] ninguna pieza esta fija (Grounded): falta la pieza base" }
    if ($nivel -eq 0 -and $fijas -gt 1) { Aviso "[DUDA E4] hay $fijas piezas fijas; lo normal es una sola pieza base" }
    $pat = 0; try { $pat = @($d.OccurrencePatterns).Count } catch {}
    foreach ($k in $nombres.Keys) { if ($nombres[$k] -gt 1 -and $pat -eq 0) { Aviso ("[DUDA E4] " + $k + " aparece " + $nombres[$k] + " veces y no hay Patron de ocurrencias (el estilo del profesor usa Patron para repetidos)") } }
    A ""; A "### Restricciones"
    A "| Restriccion | Tipo | Ocurrencia 1 | Ocurrencia 2 | Salud | Suprimida |"; A "|---|---|---|---|---|---|"
    $tiposN = @{}
    foreach ($c in $d.Constraints) {
      $tipo = ([Microsoft.VisualBasic.Information]::TypeName($c) -replace 'Constraint$', '')
      $h = 0; try { $h = [int]$c.HealthStatus } catch {}
      $o1 = ''; $o2 = ''; try { $o1 = $c.OccurrenceOne.Name } catch {}; try { $o2 = $c.OccurrenceTwo.Name } catch {}
      $su = $false; try { $su = [bool]$c.Suppressed } catch {}
      $hs = switch ($h) { 11778 { 'sana (11778)' } 11787 { 'REDUNDANTE (11787)' } 11779 { 'DESACTUALIZADA (11779)' } default { 'NO SANA (' + $h + ')' } }
      A ("| " + $c.Name + " | " + $tipo + " | " + $o1 + " | " + $o2 + " | " + $hs + " | " + $(if ($su) { 'si' } else { 'no' }) + " |")
      if ($h -ne 11778) { Aviso ("[MAL E3] restriccion " + $c.Name + " (" + $tipo + ") no esta sana: " + $hs) }
      if ($su) { Aviso ("[SOBRA E3] restriccion suprimida: " + $c.Name) }
      if ($tiposN.ContainsKey($tipo)) { $tiposN[$tipo]++ } else { $tiposN[$tipo] = 1 }
    }
    A ""; A ("Tipos de restriccion usados: " + $(if ($tiposN.Count) { ($tiposN.GetEnumerator() | Sort-Object Name | ForEach-Object { $_.Key + ' x' + $_.Value }) -join ', ' } else { 'ninguno' })); A ""
    if ($nivel -lt 2) { foreach ($o in $occs) { try { if ([int]$o.DefinitionDocumentType -eq 12291 -and -not $o.Suppressed) { Analizar $o.Definition ($nivel + 1) $o.Name } } catch { Aviso ("[DUDA] no se pudo analizar el subensamblaje " + $o.Name + " (" + $_.Exception.Message + "); revisarlo a mano") } } }
  }
  Analizar $def 0 ''
  # piezas de la carpeta que no estan en el ensamblaje
  $usados = @($def.Occurrences | ForEach-Object { (Hoja (Ruta-Doc $_)).ToLower() })
  $sueltas = @(Get-ChildItem -LiteralPath $dirOrig -Filter *.ipt -File -ErrorAction SilentlyContinue | Where-Object { $usados -notcontains $_.Name.ToLower() } | ForEach-Object Name)
  if ($sueltas.Count) { Aviso ("[FALTA E4] piezas de la carpeta que NO estan en el ensamblaje (nivel principal; pueden estar en un subensamblaje): " + ($sueltas -join ', ')) }
  A "## Avisos automaticos (sin interpretar; el profesor decide la gravedad con el plano delante)"
  if ($av.Count) { foreach ($a in $av) { A "- $a" } } else { A "- ninguno" }
  A ""; A "Limites: no se comprueban las posiciones contra el plano (las compara el profesor con las cotas de posicion); la API no expone si una restriccion 'sana' es la adecuada ni el motivo de los grados de libertad que quedan."
} catch { A ("ERROR: " + $_.Exception.Message + " | linea " + $_.InvocationInfo.ScriptLineNumber) }
finally {
  try { if ($null -ne $doc) { $doc.Close($true) } } catch {}
  try { $inv.Quit() } catch {}
  try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($inv) } catch {}
  # Quit() a veces no termina el proceso: si el Inventor oculto que creo ESTE script sigue vivo a los 20 s, se cierra.
  # Solo ese (su PID): nunca uno abierto a mano ni el de otra sesion o skill.
  if ($nuevo.Count -eq 1) { $t1 = Get-Date; while ((Get-Process -Id $nuevo[0] -ErrorAction SilentlyContinue) -and ((Get-Date) - $t1).TotalSeconds -lt 20) { Start-Sleep 1 }
    try { Stop-Process -Id $nuevo[0] -Force -Confirm:$false -ErrorAction Stop } catch {} }}
Set-Content -LiteralPath $informe -Value $L -Encoding UTF8
"INFORME: $informe"
$av
"tiempo: " + [math]::Round($sw.Elapsed.TotalSeconds) + " s"
