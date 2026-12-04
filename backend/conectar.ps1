# Conecta ESTE PC (el que tiene Inventor) con tu cuenta de Supabase, para que la app coja trabajos de la nube y suba los resultados.
# - Pide tu correo y contrasena una vez. La contrasena no se guarda: se guarda la sesion, cifrada con tu usuario de Windows,
#   en %LOCALAPPDATA%\ProfesorInventor\nube.json (otro usuario u otro PC no la pueden usar).
# - Registra el PC en la tabla dispositivos.
# Uso:
#   powershell -ExecutionPolicy Bypass -File backend\conectar.ps1               conectar
#   powershell -ExecutionPolicy Bypass -File backend\conectar.ps1 -Desconectar  desconectar (borra la sesion y marca el PC como revocado)
param([switch]$Desconectar, [string]$Correo = '')
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8 = New-Object Text.UTF8Encoding $false
. (Join-Path $aqui 'comun.ps1')

if ($Desconectar) {
  $s = LeerSesion
  if (-not $s) { Write-Host 'Este PC no estaba conectado.'; exit 0 }
  try {
    if ($s.dispositivo_id) { Nube 'PATCH' "rest/v1/dispositivos?id=eq.$($s.dispositivo_id)" @{ revocado = $true } | Out-Null }
    Nube 'POST' 'auth/v1/logout' $null | Out-Null
  } catch { Write-Host "AVISO: no se ha podido avisar a Supabase ($($_.Exception.Message)). Se borra igualmente la sesion de este PC." }
  Remove-Item -LiteralPath $sesionArchivo -Force
  Write-Host 'PC desconectado de la nube. Cierra y vuelve a abrir la app.'
  exit 0
}

$r = PedirContrasena $Correo
$s = [pscustomobject]@{ correo = $r.correo; conectado = (Get-Date).ToString('o'); dispositivo = $env:COMPUTERNAME; dispositivo_id = ''; refresh = ''; acceso = ''; caduca = '' }
GuardarTokens $s $r

# Version de Inventor (si esta instalado)
$ver = $null
try {
  $k = Get-ChildItem 'HKLM:\SOFTWARE\Autodesk\Inventor' -ErrorAction Stop | Where-Object { $_.PSChildName -match '^RegistryVersion' } | Sort-Object PSChildName | Select-Object -Last 1
  if ($k) { $ver = $k.PSChildName -replace '^RegistryVersion', '' }
} catch { }

# El mismo PC no se registra dos veces
$ya = @(Nube 'GET' ("rest/v1/dispositivos?select=id&revocado=eq.false&nombre=eq." + [uri]::EscapeDataString($env:COMPUTERNAME)) $null)
if ($ya.Count) { $id = $ya[0].id }
else { $id = (@(Nube 'POST' 'rest/v1/dispositivos' @{ nombre = $env:COMPUTERNAME; version_inventor = $ver } 'return=representation'))[0].id }
[void](Nube 'POST' 'rest/v1/rpc/latido' @{ p_dispositivo = $id; p_version = $ver } 'return=representation')
$s.dispositivo_id = $id
GuardarSesion $s
Write-Host "Conectado como $($r.correo). Este PC ($env:COMPUTERNAME) ya puede coger trabajos de la nube."
Write-Host 'Si la app esta abierta, cierrala y vuelve a abrirla.'
