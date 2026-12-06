# ABRIR en Inventor la entrega de un alumno (o una pieza concreta) sin tener que buscarla.
# La entrega se identifica con la carpeta de su correccion (-Correccion) o con la huella que guarda la web (-Hash).
# .zip, carpeta y .ipt se abren sobre una COPIA (el original no se toca); un .iam suelto se abre donde esta, con sus piezas al lado.
# Uso: abrir_pieza.ps1 (-Hash <huella> | -Correccion <carpeta>) [-Pieza <archivo>] [-Entrega <ruta>] [-SoloBuscar]
# Devuelve un objeto: ok, falta (no se encuentra la entrega), abierto (ruta), nombre, mensaje.
param([string]$Hash = '', [string]$Correccion = '', [string]$Pieza = '', [string]$Entrega = '', [switch]$SoloBuscar)
$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'entregas.ps1')

$local = Join-Path $env:LOCALAPPDATA 'ProfesorInventor'
$recuerdo = Join-Path $local 'entregas.json'
$excluir = '\\(OldVersions|Design Data)\\'

function Respuesta([bool]$ok, [string]$mensaje, [string]$abierto = '', [bool]$falta = $false) {
  [pscustomobject]@{ ok = $ok; falta = $falta; abierto = $abierto; nombre = $(if ($abierto) { Split-Path -Leaf $abierto } else { '' }); mensaje = $mensaje }
}

# --- 1. Donde esta la entrega original ---
$dirs = @()
if ($Correccion) { $dirs = @(Get-Item -LiteralPath $Correccion); $clave = ClaveDe $dirs[0].FullName }
elseif ($Hash) { $dirs = CorreccionesDeHuella $Hash; $clave = $Hash }
else { throw 'Falta -Hash o -Correccion.' }

$mapa = @{}
if (Test-Path -LiteralPath $recuerdo) {
  try { ([IO.File]::ReadAllText($recuerdo, [Text.Encoding]::UTF8) | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $mapa[$_.Name] = [string]$_.Value } } catch { }
}
$origen = ''
if ($Entrega) {
  if (-not (Test-Path -LiteralPath $Entrega)) { throw "No existe: $Entrega" }
  $origen = (Resolve-Path -LiteralPath $Entrega).Path
  $mapa[$clave] = $origen
  New-Item -ItemType Directory -Force $local | Out-Null
  [IO.File]::WriteAllText($recuerdo, (ConvertTo-Json -InputObject $mapa), (New-Object Text.UTF8Encoding $false))
} else {
  if ($mapa[$clave] -and (Test-Path -LiteralPath $mapa[$clave])) { $origen = $mapa[$clave] }
  foreach ($d in $dirs) {
    if ($origen) { break }
    $e = EntradaDe $d.FullName
    if ($e -and (Test-Path -LiteralPath $e)) { $origen = $e }
  }
}
if (-not $origen) { return (Respuesta $false 'No encuentro en este ordenador la entrega de este alumno (puede que se haya movido o borrado).' '' $true) }

$info = Get-Item -LiteralPath $origen
$ext = $info.Extension.ToLower()
if (-not $info.PSIsContainer -and $ext -notin '.zip', '.ipt', '.iam') { throw "No se abre un archivo $ext. Elige el .zip, la carpeta, el .ipt o el .iam del alumno." }

# --- 2. Copia de trabajo ---
if (-not $info.PSIsContainer -and $ext -eq '.iam') { $raiz = $info.DirectoryName; $archivos = @($info) + @(Get-ChildItem -LiteralPath $raiz -File | Where-Object { $_.Extension -match '^\.(ipt|iam)$' -and $_.FullName -ne $info.FullName }) }
else {
  $sello = $info.LastWriteTime
  if ($info.PSIsContainer) { $u = Get-ChildItem -LiteralPath $origen -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($u) { $sello = $u.LastWriteTime } }
  $raiz = Join-Path $local ('abrir\' + (HuellaEntrega $origen).Substring(0, 12) + '_' + $sello.ToString('yyyyMMddHHmmss'))
  if (-not (Test-Path -LiteralPath $raiz)) {
    $tmp = $raiz + '.' + [guid]::NewGuid().ToString('N').Substring(0, 6)
    New-Item -ItemType Directory -Force $tmp | Out-Null
    if ($info.PSIsContainer) {
      $largo = $info.FullName.TrimEnd('\').Length + 1
      foreach ($f in (Get-ChildItem -LiteralPath $origen -Recurse -File | Where-Object { $_.FullName -notmatch $excluir })) {
        $d = Join-Path $tmp $f.FullName.Substring($largo)
        New-Item -ItemType Directory -Force (Split-Path -Parent $d) | Out-Null
        Copy-Item -LiteralPath $f.FullName -Destination $d
      }
    } elseif ($ext -eq '.zip') {
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $z = [IO.Compression.ZipFile]::OpenRead($origen)
      try {
        foreach ($en in $z.Entries) {
          if (-not $en.Name -or $en.FullName -match '(^|[\\/])\.\.([\\/]|$)' -or [IO.Path]::IsPathRooted($en.FullName)) { continue }
          $d = Join-Path $tmp ($en.FullName -replace '/', '\')
          New-Item -ItemType Directory -Force (Split-Path -Parent $d) | Out-Null
          $fs = [IO.File]::Create($d); $st = $en.Open()
          try { $st.CopyTo($fs) } finally { $st.Close(); $fs.Close() }
        }
      } finally { $z.Dispose() }
    } else { Copy-Item -LiteralPath $origen -Destination $tmp }
    Rename-Item -LiteralPath $tmp -NewName (Split-Path -Leaf $raiz)
  }
  $archivos = @(Get-ChildItem -LiteralPath $raiz -Recurse -File | Where-Object { $_.Extension -match '^\.(ipt|iam)$' -and $_.FullName -notmatch $excluir })
}

# --- 3. Que archivo ---
function Normal([string]$s) { ($s.ToLowerInvariant() -replace '[^a-z0-9]', '') }
function Elegir($lista) { @($lista | Sort-Object @{ e = { $_.FullName.Split('\').Count } }, @{ e = { $_.Extension -ine '.ipt' } }, Name) | Select-Object -First 1 }

$destino = $null; $nota = ''
if ($Pieza) {
  $p = ($Pieza -split '[\\/]')[-1].Trim()
  $sin = $p -replace '(?i)\.(ipt|iam)$', ''
  $c = @($archivos | Where-Object { $_.Name -ieq $p })
  if (-not $c.Count) { $c = @($archivos | Where-Object { $_.BaseName -ieq $sin }) }
  if (-not $c.Count -and $p -match 'A\d{3}|ENTREGA') {      # en la web los nombres de alumno van cambiados por un codigo
    $patron = [Management.Automation.WildcardPattern]::Escape($p) -replace 'A\d{3}|ENTREGA', '*'
    $c = @($archivos | Where-Object { $_.Name -like $patron })
  }
  if (-not $c.Count -and $p -match '\d{2}(?:[._ -]\d{2}){2,}') {   # por el numero de plano
    $num = Normal $Matches[0]
    $c = @($archivos | Where-Object { (Normal $_.BaseName).Contains($num) })
  }
  if (-not $c.Count -and $sin.Length -ge 4) { $c = @($archivos | Where-Object { $_.BaseName.Length -ge 4 -and ((Normal $sin).Contains((Normal $_.BaseName)) -or (Normal $_.BaseName).Contains((Normal $sin))) }) }
  if ($c.Count) { $destino = Elegir $c } else { $nota = "No encuentro un archivo llamado '$p'. Se abre la carpeta de la entrega." }
} elseif ($archivos.Count -eq 1) { $destino = $archivos[0] }
else {
  $iam = @($archivos | Where-Object { $_.Extension -ieq '.iam' } | Sort-Object @{ e = { $_.FullName.Split('\').Count } }, @{ e = { $_.Length }; Descending = $true })
  if ($iam.Count) { $destino = $iam[0] }
}
$ruta = if ($destino) { $destino.FullName } else { $raiz }
if ($SoloBuscar) { return (Respuesta $true $nota $ruta) }

# --- 4. Abrir ---
if (-not $destino) { Start-Process explorer.exe -ArgumentList ('"' + $ruta + '"'); return (Respuesta $true $(if ($nota) { $nota } else { 'Se abre la carpeta de la entrega.' }) $ruta) }
# Con una correccion en marcha no se abre nada: usa Inventor por su cuenta y se pisarian
$candado = New-Object System.Threading.Mutex($false, 'Global\profesor-inventor-corregir')
$libre = $false
try { $libre = $candado.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $libre = $true }
if (-not $libre) { return (Respuesta $false 'Hay una corrección en marcha usando Inventor. Espera a que termine.') }
$candado.ReleaseMutex()
Invoke-Item -LiteralPath $ruta
Respuesta $true "Abriendo $($destino.Name) en Inventor." $ruta
