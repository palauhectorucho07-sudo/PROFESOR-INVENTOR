# Ejecuta UN trabajo pedido desde la app (un script de la skill o un comando de la consola) y va escribiendo su salida en un .log.
# Lo lanza servidor.ps1; no hace falta usarlo a mano. La peticion llega en un .json para no tener problemas de comillas ni de rutas con espacios.
param([Parameter(Mandatory)][string]$Peticion)
$ErrorActionPreference = 'Continue'
$p = [IO.File]::ReadAllText($Peticion, [Text.Encoding]::UTF8) | ConvertFrom-Json
$log = [string]$p.log
$utf8 = New-Object Text.UTF8Encoding $false
function Escribir([string]$t) { [IO.File]::AppendAllText($log, $t + "`r`n", $utf8) }
# Pasa errores y avisos a una linea corta; el resto sale como en la consola (las tablas, juntas)
filter Texto {
  if ($_ -is [Management.Automation.ErrorRecord]) { $script:huboError = $true; "ERROR: " + $_.Exception.Message }
  elseif ($_ -is [Management.Automation.WarningRecord]) { "AVISO: " + $_.Message }
  elseif ($_ -is [Management.Automation.InformationRecord]) { [string]$_.MessageData }
  else { $_ }
}
$codigo = 0
try {
  if ($p.modo -eq 'consola') {
    Set-Location -LiteralPath ([string]$p.dir)
    Escribir ("PS> " + $p.comando)
    & ([scriptblock]::Create([string]$p.comando)) *>&1 | Texto | Out-String -Stream -Width 220 | ForEach-Object { Escribir $_ }
    if ($script:huboError) { $codigo = 1 }
  } else {
    $h = @{}
    if ($p.args) {
      foreach ($pp in $p.args.PSObject.Properties) {
        $v = $pp.Value
        if ($null -eq $v) { continue }
        if ($v -is [bool]) { if ($v) { $h[$pp.Name] = [switch]$true }; continue }
        if ($v -is [array]) { $a = [string[]]@($v | Where-Object { "$_".Trim() } | ForEach-Object { [string]$_ }); if ($a.Count) { $h[$pp.Name] = $a }; continue }
        if ("$v".Trim() -eq '') { continue }
        $h[$pp.Name] = $v
      }
    }
    Escribir ("> " + (Split-Path -Leaf $p.script) + " " + (($h.GetEnumerator() | ForEach-Object { "-" + $_.Key + " " + $(if ($_.Value -is [array]) { ($_.Value -join ', ') } elseif ($_.Value -is [switch]) { '' } else { $_.Value }) }) -join ' '))
    Escribir ""
    & ([string]$p.script) @h *>&1 | Texto | Out-String -Stream -Width 220 | ForEach-Object { Escribir $_ }
    if ($LASTEXITCODE) { $codigo = $LASTEXITCODE }
  }
} catch {
  Escribir ("ERROR: " + $_.Exception.Message)
  $codigo = 1
}
# Marca de fin con el codigo: asi el servidor sabe como acabo aunque se haya cerrado y vuelto a abrir mientras tanto
[IO.File]::WriteAllText($Peticion + '.fin', [string]$codigo)
exit $codigo
