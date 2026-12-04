# Servidor local de la app PROFESOR INVENTOR: sirve la pagina (index.html) y ejecuta los scripts de la skill.
# Solo escucha en localhost y cada peticion lleva un codigo secreto que cambia cada vez que se arranca.
# Uso: doble clic en "ABRIR APP.bat" (o: powershell -ExecutionPolicy Bypass -File app\servidor.ps1 [-Puerto 8765] [-NoAbrir])
param([int]$Puerto = 8765, [switch]$NoAbrir)
$ErrorActionPreference = 'Stop'
$app = Split-Path -Parent $MyInvocation.MyCommand.Path
$raiz = Split-Path -Parent $app
$scripts = Join-Path $raiz 'scripts'
$datos = [string](@(& (Join-Path $scripts 'datos.ps1')) | Select-Object -Last 1)
$trabajosDir = Join-Path $env:TEMP 'profesor_inventor_app'
New-Item -ItemType Directory -Force $trabajosDir | Out-Null
$token = [guid]::NewGuid().ToString('N')
$jobs = [ordered]@{}
$n = 0
$utf8 = New-Object Text.UTF8Encoding $false

# Scripts que se pueden lanzar desde la pagina (nombre -> archivo)
$permitidos = @{}
foreach ($s in 'corregir', 'corregir_carpeta', 'corregir_ensamblaje', 'estudiar_carpeta', 'comparar_geometria', 'medir', 'pdf_a_png', 'recortar_cajetin', 'proyecto', 'datos') { $permitidos[$s] = Join-Path $scripts "$s.ps1" }
$permitidos['INSTALAR'] = Join-Path $raiz 'INSTALAR.ps1'

# --- Arranque del servidor (busca un puerto libre) ---
$listener = $null
for ($i = 0; $i -lt 20; $i++) {
  $p = $Puerto + $i
  $l = New-Object Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $Puerto = $p; break } catch { $l.Close() }
}
if (-not $listener) { Write-Host "No se ha podido abrir ningun puerto entre $Puerto y $($Puerto + 19)."; Read-Host 'Pulsa Enter para salir'; exit 1 }
$url = "http://localhost:$Puerto/"

function Enviar($ctx, [int]$codigo, [byte[]]$bytes, [string]$tipo) {
  $r = $ctx.Response
  $r.StatusCode = $codigo
  $r.ContentType = $tipo
  $r.Headers['Cache-Control'] = 'no-store'
  $r.Headers['X-Content-Type-Options'] = 'nosniff'
  $r.ContentLength64 = $bytes.Length
  $r.OutputStream.Write($bytes, 0, $bytes.Length)
  $r.OutputStream.Close()
}
function EnviarJson($ctx, $obj, [int]$codigo = 200) {
  $j = ConvertTo-Json -InputObject $obj -Depth 8 -Compress
  Enviar $ctx $codigo ($utf8.GetBytes($j)) 'application/json; charset=utf-8'
}
function LeerCuerpo($ctx) {
  $sr = New-Object IO.StreamReader($ctx.Request.InputStream, [Text.Encoding]::UTF8)
  $t = $sr.ReadToEnd(); $sr.Close()
  if ($t) { return ($t | ConvertFrom-Json) } else { return $null }
}
function Tipo($ruta) {
  switch ([IO.Path]::GetExtension($ruta).ToLower()) {
    '.png' { 'image/png' } '.jpg' { 'image/jpeg' } '.jpeg' { 'image/jpeg' } '.gif' { 'image/gif' } '.svg' { 'image/svg+xml' }
    '.pdf' { 'application/pdf' } default { 'text/plain; charset=utf-8' }
  }
}
function Contar($d) { if (Test-Path -LiteralPath $d) { @(Get-ChildItem -LiteralPath $d -Recurse -File -ErrorAction SilentlyContinue).Count } else { 0 } }

function Proyectos() {
  $res = @()
  $pr = Join-Path $datos 'proyectos'
  foreach ($p in @(Get-ChildItem -LiteralPath $pr -Directory -ErrorAction SilentlyContinue)) {
    $rec = ''; $fi = Join-Path $p.FullName 'ficha.md'
    if (Test-Path -LiteralPath $fi) { $rec = [string](@(Get-Content -LiteralPath $fi -Encoding UTF8 | Where-Object { $_ -match '^Se reconoce por:' }) | Select-Object -First 1) -replace '^Se reconoce por:\s*', '' }
    $h = Join-Path $p.FullName 'historial.md'; $nh = 0
    if (Test-Path -LiteralPath $h) { $nh = @(Get-Content -LiteralPath $h -Encoding UTF8 | Where-Object { $_ -match '^\| 20' }).Count }
    $planos = @(Get-ChildItem -LiteralPath (Join-Path $p.FullName 'planos') -File -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    $refDir = Join-Path $p.FullName 'referencia'
    $res += [ordered]@{
      nombre = $p.Name; ruta = $p.FullName; reconoce = $rec; correcciones = $nh
      rubrica = (Contar (Join-Path $p.FullName 'rubrica')); planos = $planos; referencia = (Contar $refDir); referenciaDir = $refDir
    }
  }
  return , $res
}

function Correcciones() {
  $res = @()
  $c = Join-Path $datos 'correcciones'
  foreach ($p in @(Get-ChildItem -LiteralPath $c -Directory -ErrorAction SilentlyContinue)) {
    foreach ($e in @(Get-ChildItem -LiteralPath $p.FullName -Directory -ErrorAction SilentlyContinue)) {
      $res += [ordered]@{ proyecto = $p.Name; entrega = $e.Name; ruta = $e.FullName; fecha = $e.LastWriteTime.ToString('yyyy-MM-dd HH:mm')
        correccion = (Test-Path -LiteralPath (Join-Path $e.FullName 'CORRECCION.md')) }
    }
  }
  return , @($res | Sort-Object { $_.fecha } -Descending)
}

function Resumen($j) {
  $fin = $j.proc.HasExited
  [ordered]@{ id = $j.id; titulo = $j.titulo; inicio = $j.inicio; terminado = $fin; codigo = $(if ($fin) { $j.proc.ExitCode } else { $null }) }
}

function Lanzar([string]$titulo, $peticion) {
  $script:n++
  $id = "t$script:n"
  $log = Join-Path $trabajosDir "$id`_$(Get-Date -Format 'yyyyMMdd_HHmmss').log"
  [IO.File]::WriteAllText($log, '', $utf8)
  $peticion['log'] = $log
  $req = [IO.Path]::ChangeExtension($log, '.json')
  [IO.File]::WriteAllText($req, (ConvertTo-Json -InputObject $peticion -Depth 6), $utf8)
  $psi = New-Object Diagnostics.ProcessStartInfo 'powershell.exe'
  $psi.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $app 'ejecutar.ps1') + '" -Peticion "' + $req + '"'
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.WorkingDirectory = $raiz
  $proc = [Diagnostics.Process]::Start($psi)
  $jobs[$id] = @{ id = $id; titulo = $titulo; log = $log; proc = $proc; inicio = (Get-Date -Format 'HH:mm:ss') }
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $id  $titulo"
  return $id
}

function Dialogo($d) {
  $ini = [string]$d.inicial
  $filtro = [string]$d.filtro
  if (-not $filtro) { $filtro = 'Todos los archivos|*.*' }
  $multi = if ($d.tipo -eq 'archivos') { '$true' } else { '$false' }
  $code = @"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
`$f = New-Object Windows.Forms.Form -Property @{ TopMost = `$true; ShowInTaskbar = `$false; Opacity = 0 }
`$f.Show(); `$f.Activate()
`$ini = '$($ini.Replace("'", "''"))'
if ('$($d.tipo)' -eq 'carpeta') {
  `$dl = New-Object Windows.Forms.FolderBrowserDialog
  `$dl.Description = 'Elige una carpeta'
  `$dl.ShowNewFolderButton = `$true
  if (`$ini -and (Test-Path -LiteralPath `$ini)) { `$dl.SelectedPath = `$ini }
  if (`$dl.ShowDialog(`$f) -eq 'OK') { `$dl.SelectedPath }
} else {
  `$dl = New-Object Windows.Forms.OpenFileDialog
  `$dl.Multiselect = $multi
  `$dl.Filter = '$($filtro.Replace("'", "''"))'
  if (`$ini -and (Test-Path -LiteralPath `$ini)) { `$dl.InitialDirectory = `$ini }
  if (`$dl.ShowDialog(`$f) -eq 'OK') { `$dl.FileNames }
}
`$f.Close()
"@
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($code))
  $psi = New-Object Diagnostics.ProcessStartInfo 'powershell.exe'
  $psi.Arguments = "-NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand $enc"
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true; $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $pr = [Diagnostics.Process]::Start($psi)
  $out = $pr.StandardOutput.ReadToEnd(); $pr.WaitForExit()
  return , @($out -split "`r?`n" | Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() })
}

function Atender($ctx) {
  $req = $ctx.Request
  $ruta = $req.Url.AbsolutePath
  # Solo se aceptan peticiones dirigidas a este ordenador (evita que otra web lo use a traves del navegador)
  $hostOk = @("localhost:$Puerto", "127.0.0.1:$Puerto") -contains $req.Headers['Host']
  if (-not $hostOk) { Enviar $ctx 403 ($utf8.GetBytes('Prohibido')) 'text/plain'; return }

  if ($ruta -eq '/' -or $ruta -eq '/index.html') {
    $html = [IO.File]::ReadAllText((Join-Path $app 'index.html'), [Text.Encoding]::UTF8).Replace('{{TOKEN}}', $token)
    Enviar $ctx 200 ($utf8.GetBytes($html)) 'text/html; charset=utf-8'; return
  }
  if (-not $ruta.StartsWith('/api/')) { Enviar $ctx 404 ($utf8.GetBytes('No existe')) 'text/plain'; return }

  $t = $req.Headers['X-Token']; if (-not $t) { $t = $req.QueryString['t'] }
  if ($t -ne $token) { EnviarJson $ctx @{ error = 'Codigo de acceso incorrecto. Recarga la pagina.' } 403; return }
  $q = $req.QueryString

  switch ($ruta) {
    '/api/estado' {
      $inv = [bool](Get-Process Inventor -ErrorAction SilentlyContinue)
      EnviarJson $ctx ([ordered]@{ datos = $datos; raiz = $raiz; temp = $trabajosDir; inventor = $inv; proyectos = (Proyectos); trabajos = @($jobs.Values | ForEach-Object { Resumen $_ }) })
    }
    '/api/correcciones' { EnviarJson $ctx @{ lista = (Correcciones) } }
    '/api/ejecutar' {
      $b = LeerCuerpo $ctx
      $s = [string]$b.script
      if (-not $permitidos.ContainsKey($s)) { EnviarJson $ctx @{ error = "Script no permitido: $s" } 400; return }
      $args2 = [ordered]@{}
      if ($b.args) { foreach ($pp in $b.args.PSObject.Properties) { if ($pp.Name -notmatch '^[A-Za-z]\w*$') { continue }; $args2[$pp.Name] = $pp.Value } }
      $id = Lanzar ([string]$b.titulo) ([ordered]@{ modo = 'script'; script = $permitidos[$s]; args = $args2 })
      EnviarJson $ctx @{ id = $id }
    }
    '/api/consola' {
      $b = LeerCuerpo $ctx
      $c = [string]$b.comando
      if (-not $c.Trim()) { EnviarJson $ctx @{ error = 'Escribe un comando' } 400; return }
      $id = Lanzar ("Consola: " + $c) ([ordered]@{ modo = 'consola'; comando = $c; dir = $raiz })
      EnviarJson $ctx @{ id = $id }
    }
    '/api/trabajo' {
      $j = $jobs[[string]$q['id']]
      if (-not $j) { EnviarJson $ctx @{ error = 'No existe ese trabajo' } 404; return }
      $desde = 0; [void][long]::TryParse([string]$q['desde'], [ref]$desde)
      $fin = $j.proc.HasExited
      $texto = ''; $hasta = $desde
      $fs = [IO.File]::Open($j.log, 'Open', 'Read', 'ReadWrite')
      try {
        if ($fs.Length -gt $desde) { $fs.Seek($desde, 'Begin') | Out-Null; $buf = New-Object byte[] ($fs.Length - $desde); $leidos = $fs.Read($buf, 0, $buf.Length); $hasta = $desde + $leidos; $texto = $utf8.GetString($buf, 0, $leidos) }
      } finally { $fs.Close() }
      $r = Resumen $j; $r['texto'] = $texto; $r['desde'] = $hasta
      if (-not $fin) { $r['terminado'] = $false }
      EnviarJson $ctx $r
    }
    '/api/parar' {
      $b = LeerCuerpo $ctx
      $j = $jobs[[string]$b.id]
      if ($j -and -not $j.proc.HasExited) { & taskkill.exe /PID $j.proc.Id /T /F | Out-Null }
      EnviarJson $ctx @{ ok = $true }
    }
    '/api/dialogo' { EnviarJson $ctx @{ rutas = (Dialogo (LeerCuerpo $ctx)) } }
    '/api/listar' {
      $d = [string]$q['ruta']
      if (-not (Test-Path -LiteralPath $d -PathType Container)) { EnviarJson $ctx @{ error = "No existe la carpeta: $d" } 404; return }
      $car = @(Get-ChildItem -LiteralPath $d -Directory -ErrorAction SilentlyContinue | ForEach-Object { [ordered]@{ nombre = $_.Name; ruta = $_.FullName } })
      $arc = @(Get-ChildItem -LiteralPath $d -File -ErrorAction SilentlyContinue | ForEach-Object { [ordered]@{ nombre = $_.Name; ruta = $_.FullName; kb = [math]::Ceiling($_.Length / 1KB); fecha = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm') } })
      EnviarJson $ctx ([ordered]@{ ruta = (Get-Item -LiteralPath $d).FullName; carpetas = $car; archivos = $arc })
    }
    '/api/archivo' {
      $f = [string]$q['ruta']
      if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { Enviar $ctx 404 ($utf8.GetBytes("No existe: $f")) 'text/plain; charset=utf-8'; return }
      if ((Get-Item -LiteralPath $f).Length -gt 50MB) { Enviar $ctx 413 ($utf8.GetBytes('Archivo demasiado grande')) 'text/plain'; return }
      Enviar $ctx 200 ([IO.File]::ReadAllBytes($f)) (Tipo $f)
    }
    '/api/abrir' {
      $b = LeerCuerpo $ctx
      $f = [string]$b.ruta
      if (Test-Path -LiteralPath $f) { Invoke-Item -LiteralPath $f; EnviarJson $ctx @{ ok = $true } } else { EnviarJson $ctx @{ error = "No existe: $f" } 404 }
    }
    default { EnviarJson $ctx @{ error = "No existe: $ruta" } 404 }
  }
}

Write-Host ""
Write-Host "  PROFESOR INVENTOR - app abierta en $url"
Write-Host "  Deja esta ventana abierta mientras uses la app. Para cerrarla: Ctrl+C o cierra la ventana."
Write-Host ""
if (-not $NoAbrir) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $tarea = $listener.GetContextAsync()
    while (-not $tarea.AsyncWaitHandle.WaitOne(300)) { }
    $ctx = $tarea.GetAwaiter().GetResult()
    try { Atender $ctx }
    catch {
      Write-Host "ERROR: $($_.Exception.Message)"
      try { EnviarJson $ctx @{ error = $_.Exception.Message } 500 } catch { }
    }
  }
} finally {
  $listener.Stop(); $listener.Close()
}
