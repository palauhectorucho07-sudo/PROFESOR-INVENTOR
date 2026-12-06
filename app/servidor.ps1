# Servidor local de la app PROFESOR INVENTOR: sirve la pagina (index.html) y ejecuta los scripts de la skill.
# Solo escucha en localhost y cada peticion lleva un codigo secreto que cambia cada vez que se arranca.
# Uso: doble clic en "ABRIR APP.bat" (o: powershell -ExecutionPolicy Bypass -File app\servidor.ps1 [-Puerto 8765] [-NoAbrir] [-Consola])
#   -Consola: activa la pagina Consola (ejecuta cualquier comando de PowerShell). Desactivada si no se pide.
param([int]$Puerto = 8765, [switch]$NoAbrir, [switch]$Consola)
$ErrorActionPreference = 'Stop'
$app = Split-Path -Parent $MyInvocation.MyCommand.Path
$raiz = Split-Path -Parent $app
$scripts = Join-Path $raiz 'scripts'
$datos = [string](@(& (Join-Path $scripts 'datos.ps1')) | Select-Object -Last 1)
$trabajosDir = Join-Path $env:TEMP 'profesor_inventor_app'          # donde dejan su resultado las herramientas por defecto
$estadoDir = Join-Path $env:LOCALAPPDATA 'ProfesorInventor'          # lista de trabajos, logs y registro de la consola
$logsDir = Join-Path $estadoDir 'trabajos'
foreach ($d in $trabajosDir, $logsDir) { New-Item -ItemType Directory -Force $d | Out-Null }
$estadoArchivo = Join-Path $estadoDir 'trabajos.json'
$registroConsola = Join-Path $estadoDir 'consola.log'
$token = [guid]::NewGuid().ToString('N')
$tokenWeb = [guid]::NewGuid().ToString('N')      # el de la web servida desde aqui: solo sirve para abrir piezas y crear informes
$paraWeb = '/api/abrir-pieza', '/api/informe'
$utf8 = New-Object Text.UTF8Encoding $false
$jobs = [ordered]@{}     # id -> trabajo (se guarda en trabajos.json)
$procs = @{}             # id -> proceso, solo los lanzados en esta sesion
$n = 0
$finales = 'ok', 'error', 'parado', 'interrumpido'

# Scripts que se pueden lanzar desde la pagina (nombre -> archivo) y cuales usan Inventor (van de uno en uno)
$permitidos = @{}
foreach ($s in 'corregir', 'corregir_carpeta', 'corregir_ensamblaje', 'estudiar_carpeta', 'comparar_geometria', 'medir', 'pdf_a_png', 'recortar_cajetin', 'proyecto', 'datos') { $permitidos[$s] = Join-Path $scripts "$s.ps1" }
$permitidos['INSTALAR'] = Join-Path $raiz 'INSTALAR.ps1'
$conInventor = 'corregir', 'corregir_carpeta', 'corregir_ensamblaje', 'estudiar_carpeta', 'comparar_geometria', 'medir'

# --- Rutas que la pagina puede leer, listar y abrir ---
# Fijas: datos, la skill y las carpetas de trabajo. Ademas, lo que se elige en la ventana de elegir y donde guardan su resultado los trabajos.
$raices = New-Object 'Collections.Generic.List[string]'
foreach ($r in $datos, $raiz, $trabajosDir, $estadoDir, (Join-Path $env:TEMP 'correccion_inventor'), (Join-Path $env:TEMP 'tolva_out')) { if ($r) { $raices.Add([IO.Path]::GetFullPath($r).TrimEnd('\')) } }
$extra = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$extensionesAbrir = '.md', '.txt', '.log', '.csv', '.json', '.png', '.jpg', '.jpeg', '.gif', '.pdf', '.ipt', '.iam', '.idw', '.dwg', '.ipj', '.zip', '.docx', '.doc', '.xlsx', '.xls'
function Completa([string]$r) {
  if (-not $r) { return $null }
  try { $f = [IO.Path]::GetFullPath($r).TrimEnd('\') } catch { return $null }
  if ($f -match '^\\\\' -or $f.IndexOf(':', 2) -ge 0) { return $null }   # ni rutas de red ni flujos alternativos
  return $f
}
function Autorizar([string]$r) { $f = Completa $r; if ($f) { [void]$extra.Add($f) } }
function Permitida([string]$r) {
  $f = Completa $r; if (-not $f) { return $false }
  foreach ($b in @($raices) + @($extra)) {
    if ($f.Equals($b, [StringComparison]::OrdinalIgnoreCase) -or $f.StartsWith($b + '\', [StringComparison]::OrdinalIgnoreCase)) { return $true }
  }
  return $false
}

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
    '.png' { 'image/png' } '.jpg' { 'image/jpeg' } '.jpeg' { 'image/jpeg' } '.gif' { 'image/gif' }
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

# ---------------- Trabajos: guardados en disco, con cola para Inventor ----------------
# Estados: cola -> marcha -> ok | error | parado | interrumpido (el proceso desaparecio sin terminar)
function Ahora { (Get-Date).ToString('s') }
function Hora([string]$s) {
  if (-not $s) { return '' }
  $d = [datetime]$s
  if ($d.Date -eq (Get-Date).Date) { $d.ToString('HH:mm:ss') } else { $d.ToString('dd/MM HH:mm') }
}
function Guardar { [IO.File]::WriteAllText($estadoArchivo, (ConvertTo-Json -InputObject @($jobs.Values) -Depth 6), $utf8) }

function Cargar {
  $limite = (Get-Date).AddDays(-30)
  Get-ChildItem -LiteralPath $logsDir -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $limite } | Remove-Item -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path -LiteralPath $estadoArchivo)) { return }
  try { $lista = [IO.File]::ReadAllText($estadoArchivo, [Text.Encoding]::UTF8) | ConvertFrom-Json }
  catch { Write-Host "AVISO: no se ha podido leer la lista de trabajos ($estadoArchivo). Se empieza vacia."; return }
  foreach ($o in @($lista)) {
    if (-not $o) { continue }
    $h = @{}; foreach ($p in $o.PSObject.Properties) { $h[$p.Name] = $p.Value }
    if ($finales -contains $h.estado -and [datetime]$h.creado -lt $limite) { continue }
    $h.salidas = @($h.salidas | Where-Object { $_ })
    $jobs[[string]$h.id] = $h
    foreach ($s in $h.salidas) { Autorizar $s }
    $num = 0; if ([int]::TryParse(([string]$h.id -replace '^t', ''), [ref]$num) -and $num -gt $script:n) { $script:n = $num }
  }
}

function Vivo($j) {
  $p = $procs[$j.id]
  if ($p) { return -not $p.HasExited }
  if (-not $j.pid) { return $false }
  try {
    $q = Get-Process -Id $j.pid -ErrorAction Stop
    return ($q.StartTime.ToString('s') -eq [string]$j.pidInicio)    # el mismo numero puede ser ya otro programa
  } catch { return $false }
}

function Arrancar($j) {
  $psi = New-Object Diagnostics.ProcessStartInfo 'powershell.exe'
  $psi.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $app 'ejecutar.ps1') + '" -Peticion "' + $j.req + '"'
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.WorkingDirectory = $raiz
  $p = [Diagnostics.Process]::Start($psi)
  $procs[$j.id] = $p
  $j.pid = $p.Id
  try { $j.pidInicio = $p.StartTime.ToString('s') } catch { $j.pidInicio = '' }
  $j.inicio = Ahora
  $j.estado = 'marcha'
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $($j.id)  $($j.titulo)"
}

function InventorOcupado { @($jobs.Values | Where-Object { $_.estado -eq 'marcha' -and $_.inventor }).Count -gt 0 }

# Mira como van los trabajos en marcha y arranca los de la cola que puedan empezar
function Revisar {
  $cambio = $false
  foreach ($j in @($jobs.Values | Where-Object { $_.estado -eq 'marcha' })) {
    $fin = $j.req + '.fin'
    if (Test-Path -LiteralPath $fin) {
      $c = 1; [void][int]::TryParse(([IO.File]::ReadAllText($fin)).Trim(), [ref]$c)
      $j.codigo = $c; $j.estado = $(if ($c -eq 0) { 'ok' } else { 'error' }); $j.fin = Ahora; $cambio = $true
      $procs.Remove($j.id)
    } elseif (-not (Vivo $j)) {
      if (Test-Path -LiteralPath $fin) { continue }      # acaba de terminar: se recoge en la siguiente vuelta
      $j.estado = 'interrumpido'; $j.fin = Ahora; $cambio = $true
      [IO.File]::AppendAllText($j.log, "`r`nINTERRUMPIDO: el proceso se cerro sin terminar.`r`n", $utf8)
      $procs.Remove($j.id)
    }
  }
  $ocupado = InventorOcupado
  foreach ($j in @($jobs.Values | Where-Object { $_.estado -eq 'cola' })) {
    if ($j.inventor) { if ($ocupado) { continue }; $ocupado = $true }
    Arrancar $j; $cambio = $true
  }
  if ($cambio) { Guardar }
}

function Crear([string]$titulo, [string]$nombre, $peticion, [string[]]$salidas) {
  $script:n++
  $id = "t$script:n"
  $base = Join-Path $logsDir ("$id`_" + (Get-Date -Format 'yyyyMMdd_HHmmss'))
  $peticion['log'] = "$base.log"
  [IO.File]::WriteAllText("$base.json", (ConvertTo-Json -InputObject $peticion -Depth 6), $utf8)
  $inv = $conInventor -contains $nombre
  $msg = ''; if ($inv -and (InventorOcupado)) { $msg = "EN COLA: empieza cuando acabe el trabajo de Inventor que esta en marcha.`r`n`r`n" }
  [IO.File]::WriteAllText("$base.log", $msg, $utf8)
  $j = @{ id = $id; titulo = $titulo; script = $nombre; inventor = $inv; estado = 'cola'; creado = (Ahora); inicio = ''; fin = ''
    codigo = $null; log = "$base.log"; req = "$base.json"; pid = 0; pidInicio = ''; salidas = @($salidas | Where-Object { $_ }) }
  $jobs[$id] = $j
  foreach ($s in $j.salidas) { Autorizar $s }
  Revisar
  Guardar
  return $id
}

function Parar($j) {
  if ($finales -contains $j.estado) { return 'Ese trabajo ya habia terminado.' }
  if ($j.estado -eq 'cola') {
    $j.estado = 'parado'; $j.fin = Ahora; Guardar
    [IO.File]::AppendAllText($j.log, "PARADO: se ha quitado de la cola sin empezar.`r`n", $utf8)
    return 'Quitado de la cola.'
  }
  if (Vivo $j) { & taskkill.exe /PID $j.pid /T /F | Out-Null }
  # Inventor lo abre COM fuera del arbol de procesos: se cierra el Inventor INVISIBLE que empezo despues que este trabajo.
  # Un Inventor con ventana (el que usa la persona) no se toca nunca.
  $cerrados = 0
  if ($j.inventor -and $j.inicio) {
    $desde = ([datetime]$j.inicio).AddSeconds(-2)
    foreach ($p in @(Get-Process Inventor -ErrorAction SilentlyContinue)) {
      try { if ($p.StartTime -ge $desde -and $p.MainWindowHandle -eq [IntPtr]::Zero) { Stop-Process -Id $p.Id -Force; $cerrados++ } } catch { }
    }
  }
  $j.estado = 'parado'; $j.fin = Ahora; $procs.Remove($j.id); Guardar
  $txt = 'Parado.'; if ($cerrados) { $txt += " Se ha cerrado el Inventor invisible que habia abierto ($cerrados)." }
  [IO.File]::AppendAllText($j.log, "`r`nPARADO desde la app. $txt`r`n", $utf8)
  return $txt
}

function Resumen($j) {
  $pos = 0
  if ($j.estado -eq 'cola' -and $j.inventor) { $pos = 1 + @($jobs.Values | Where-Object { $_.estado -eq 'cola' -and $_.inventor -and [string]$_.creado -lt [string]$j.creado }).Count }
  $ini = $j.inicio; if (-not $ini) { $ini = $j.creado }
  [ordered]@{ id = $j.id; titulo = $j.titulo; estado = $j.estado; inicio = (Hora $ini); terminado = ($finales -contains $j.estado); codigo = $j.codigo; posicion = $pos; inventor = [bool]$j.inventor; nube = [bool]$j.nube }
}

function Dialogo($d) {
  $ini = [string]$d.inicial
  $filtro = [string]$d.filtro
  if (-not $filtro) { $filtro = 'Todos los archivos|*.*' }
  $multi = if ($d.tipo -eq 'archivos') { '$true' } else { '$false' }
  $tipo = if ($d.tipo -eq 'carpeta') { 'carpeta' } else { 'archivo' }
  $code = @"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
`$f = New-Object Windows.Forms.Form -Property @{ TopMost = `$true; ShowInTaskbar = `$false; Opacity = 0 }
`$f.Show(); `$f.Activate()
`$ini = '$($ini.Replace("'", "''"))'
if ('$tipo' -eq 'carpeta') {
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
  $rutas = @($out -split "`r?`n" | Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() })
  foreach ($r in $rutas) { Autorizar $r }      # lo que elige la persona se puede ver y abrir despues
  return , $rutas
}

function NoPermitida($ctx, $f) { EnviarJson $ctx @{ error = "La app no puede abrir esa ruta: $f. Solo la carpeta de datos, la skill, las carpetas de trabajo y lo que elijas con los botones Archivo o Carpeta." } 403 }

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
  # Aspecto compartido con la web: son archivos fijos, sin datos ni codigo de acceso
  if ($ruta -eq '/ui.css' -or $ruta -eq '/cx.css' -or $ruta -eq '/correccion.js') {
    $tipo = if ($ruta.EndsWith('.css')) { 'text/css; charset=utf-8' } else { 'application/javascript; charset=utf-8' }
    Enviar $ctx 200 ([IO.File]::ReadAllBytes((Join-Path $raiz ('docs\app\' + $ruta.Substring(1))))) $tipo; return
  }
  # La web «Mis correcciones» servida desde este PC: asi puede abrir las piezas en Inventor
  if ($ruta -eq '/web') { $ctx.Response.Redirect('/web/'); $ctx.Response.Close(); return }
  if ($ruta.StartsWith('/web/')) {
    $hoja = $ruta.Substring(5); if (-not $hoja) { $hoja = 'index.html' }
    $f = Join-Path $raiz ('docs\app\' + $hoja)
    if ($hoja -notmatch '^[A-Za-z0-9_-]+\.(html|js|css|woff2)$' -or -not (Test-Path -LiteralPath $f -PathType Leaf)) { Enviar $ctx 404 ($utf8.GetBytes('No existe')) 'text/plain'; return }
    if ($hoja -eq 'index.html') {
      $html = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8).Replace('<meta charset="utf-8">', '<meta charset="utf-8">' + "<meta name=`"pi-pc`" content=`"$tokenWeb`">").Replace('connect-src ', "connect-src 'self' ")
      Enviar $ctx 200 ($utf8.GetBytes($html)) 'text/html; charset=utf-8'; return
    }
    $tipo = switch ([IO.Path]::GetExtension($f)) { '.css' { 'text/css; charset=utf-8' } '.js' { 'application/javascript; charset=utf-8' } '.woff2' { 'font/woff2' } default { 'text/html; charset=utf-8' } }
    Enviar $ctx 200 ([IO.File]::ReadAllBytes($f)) $tipo; return
  }
  if (-not $ruta.StartsWith('/api/')) { Enviar $ctx 404 ($utf8.GetBytes('No existe')) 'text/plain'; return }

  $t = $req.Headers['X-Token']; if (-not $t) { $t = $req.QueryString['t'] }
  if ($t -ne $token -and -not ($t -eq $tokenWeb -and $paraWeb -contains $ruta)) { EnviarJson $ctx @{ error = 'Codigo de acceso incorrecto. Recarga la pagina.' } 403; return }
  $q = $req.QueryString

  switch ($ruta) {
    '/api/estado' {
      $inv = [bool](Get-Process Inventor -ErrorAction SilentlyContinue)
      EnviarJson $ctx ([ordered]@{ datos = $datos; raiz = $raiz; temp = $trabajosDir; inventor = $inv; consola = [bool]$Consola; nube = $(if ($hayNube) { NubeResumen } else { $null })
          proyectos = (Proyectos); trabajos = @($jobs.Values | ForEach-Object { Resumen $_ }) })
    }
    '/api/correcciones' { EnviarJson $ctx @{ lista = (Correcciones) } }
    '/api/ejecutar' {
      $b = LeerCuerpo $ctx
      $s = [string]$b.script
      if (-not $permitidos.ContainsKey($s)) { EnviarJson $ctx @{ error = "Script no permitido: $s" } 400; return }
      $args2 = [ordered]@{}
      if ($b.args) { foreach ($pp in $b.args.PSObject.Properties) { if ($pp.Name -notmatch '^[A-Za-z]\w*$') { continue }; $args2[$pp.Name] = $pp.Value } }
      $salidas = @(foreach ($k in @($args2.Keys)) { if ($k -in 'out', 'Salida', 'Destino' -and $args2[$k] -is [string] -and $args2[$k].Trim()) { $args2[$k].Trim() } })
      $id = Crear ([string]$b.titulo) $s ([ordered]@{ modo = 'script'; script = $permitidos[$s]; args = $args2 }) $salidas
      EnviarJson $ctx @{ id = $id }
    }
    '/api/consola' {
      if (-not $Consola) { EnviarJson $ctx @{ error = 'La consola esta desactivada. Para usarla, abre la app con "ABRIR APP CON CONSOLA.bat".' } 403; return }
      $b = LeerCuerpo $ctx
      $c = [string]$b.comando
      if (-not $c.Trim()) { EnviarJson $ctx @{ error = 'Escribe un comando' } 400; return }
      [IO.File]::AppendAllText($registroConsola, "$(Ahora)  $env:USERNAME  $c`r`n", $utf8)
      $id = Crear ("Consola: " + $c) 'consola' ([ordered]@{ modo = 'consola'; comando = $c; dir = $raiz }) @()
      EnviarJson $ctx @{ id = $id }
    }
    '/api/trabajo' {
      $j = $jobs[[string]$q['id']]
      if (-not $j) { EnviarJson $ctx @{ error = 'No existe ese trabajo' } 404; return }
      $desde = 0; [void][long]::TryParse([string]$q['desde'], [ref]$desde)
      $texto = ''; $hasta = $desde
      if (Test-Path -LiteralPath $j.log) {
        $fs = [IO.File]::Open($j.log, 'Open', 'Read', 'ReadWrite')
        try {
          if ($fs.Length -gt $desde) { $fs.Seek($desde, 'Begin') | Out-Null; $buf = New-Object byte[] ($fs.Length - $desde); $leidos = $fs.Read($buf, 0, $buf.Length); $hasta = $desde + $leidos; $texto = $utf8.GetString($buf, 0, $leidos) }
        } finally { $fs.Close() }
      }
      $r = Resumen $j; $r['texto'] = $texto; $r['desde'] = $hasta
      EnviarJson $ctx $r
    }
    '/api/parar' {
      $b = LeerCuerpo $ctx
      $j = $jobs[[string]$b.id]
      if (-not $j) { EnviarJson $ctx @{ error = 'No existe ese trabajo' } 404; return }
      EnviarJson $ctx @{ ok = $true; mensaje = (Parar $j) }
    }
    '/api/dialogo' { EnviarJson $ctx @{ rutas = (Dialogo (LeerCuerpo $ctx)) } }
    '/api/listar' {
      $d = [string]$q['ruta']
      if (-not (Permitida $d)) { NoPermitida $ctx $d; return }
      if (-not (Test-Path -LiteralPath $d -PathType Container)) { EnviarJson $ctx @{ error = "No existe la carpeta: $d" } 404; return }
      $car = @(Get-ChildItem -LiteralPath $d -Directory -ErrorAction SilentlyContinue | ForEach-Object { [ordered]@{ nombre = $_.Name; ruta = $_.FullName } })
      $arc = @(Get-ChildItem -LiteralPath $d -File -ErrorAction SilentlyContinue | ForEach-Object { [ordered]@{ nombre = $_.Name; ruta = $_.FullName; kb = [math]::Ceiling($_.Length / 1KB); fecha = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm') } })
      EnviarJson $ctx ([ordered]@{ ruta = (Get-Item -LiteralPath $d).FullName; carpetas = $car; archivos = $arc })
    }
    '/api/archivo' {
      $f = [string]$q['ruta']
      if (-not (Permitida $f)) { Enviar $ctx 403 ($utf8.GetBytes("La app no puede leer esa ruta: $f")) 'text/plain; charset=utf-8'; return }
      if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { Enviar $ctx 404 ($utf8.GetBytes("No existe: $f")) 'text/plain; charset=utf-8'; return }
      if ((Get-Item -LiteralPath $f).Length -gt 50MB) { Enviar $ctx 413 ($utf8.GetBytes('Archivo demasiado grande')) 'text/plain'; return }
      Enviar $ctx 200 ([IO.File]::ReadAllBytes($f)) (Tipo $f)
    }
    '/api/abrir' {
      $b = LeerCuerpo $ctx
      $f = [string]$b.ruta
      if (-not (Permitida $f)) { NoPermitida $ctx $f; return }
      if (Test-Path -LiteralPath $f -PathType Container) { Start-Process explorer.exe -ArgumentList ('"' + (Completa $f) + '"'); EnviarJson $ctx @{ ok = $true }; return }
      if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { EnviarJson $ctx @{ error = "No existe: $f" } 404; return }
      # Solo documentos: un .exe, .bat, .ps1, .lnk... nunca se ejecuta desde la app
      if ($extensionesAbrir -notcontains [IO.Path]::GetExtension($f).ToLower()) { EnviarJson $ctx @{ error = "Por seguridad, la app no abre archivos $([IO.Path]::GetExtension($f)). Abre su carpeta." } 403; return }
      Invoke-Item -LiteralPath $f; EnviarJson $ctx @{ ok = $true }
    }
    { $_ -in '/api/abrir-pieza', '/api/informe' } {
      $b = LeerCuerpo $ctx
      $a = @{}
      if ($b.hash) { $a.Hash = [string]$b.hash }
      elseif ($b.proyecto) {
        $p = [string]$b.proyecto
        if ($p -match '[\\/:]|\.\.' -or $ruta -ne '/api/informe') { EnviarJson $ctx @{ error = 'Proyecto no valido' } 400; return }
        $a.Proyecto = $p; $a.Todas = $true
      } else {
        $c = [string]$b.correccion
        if (-not (Permitida $c)) { NoPermitida $ctx $c; return }
        $a.Correccion = $c
      }
      if ($ruta -eq '/api/abrir-pieza') {
        $a.Pieza = [string]$b.pieza
        # si la entrega se ha movido, la persona la busca una vez (la ruta la elige ella en la ventana, nunca la pagina)
        if ($b.elegir) {
          $e = Dialogo ([pscustomobject]@{ tipo = $(if ($b.elegir -eq 'carpeta') { 'carpeta' } else { 'archivo' }); filtro = 'Entrega del alumno (.zip, .iam, .ipt)|*.zip;*.iam;*.ipt' })
          if (-not @($e).Count) { EnviarJson $ctx @{ ok = $false; mensaje = 'No has elegido nada.' }; return }
          $a.Entrega = [string]@($e)[0]
        }
        EnviarJson $ctx (& (Join-Path $scripts 'abrir_pieza.ps1') @a)
      } else {
        $l = @(& (Join-Path $scripts 'informe_alumno.ps1') @a)
        $carpeta = Split-Path -Parent $l[0].pdf
        Autorizar $carpeta
        if ($l.Count -eq 1) { Start-Process explorer.exe -ArgumentList ('/select,"' + $l[0].pdf + '"') } else { Start-Process explorer.exe -ArgumentList ('"' + $carpeta + '"') }
        EnviarJson $ctx @{ ok = $true; carpeta = $carpeta; informes = $l }
      }
    }
    default { EnviarJson $ctx @{ error = "No existe: $ruta" } 404 }
  }
}

# Nube (fase 3): solo si este PC esta conectado con backend\conectar.ps1
$hayNube = $false
try { . (Join-Path $app 'nube.ps1'); $hayNube = $true } catch { Write-Host "AVISO: la parte de la nube no se ha podido cargar: $($_.Exception.Message)" }

Cargar
try { Revisar } catch { Write-Host "AVISO al revisar trabajos: $($_.Exception.Message)" }
Write-Host ""
Write-Host "  PROFESOR INVENTOR - app abierta en $url"
Write-Host "  Nube: $(if ($hayNube -and $nubeEstado.activa) { 'conectada como ' + $nubeEstado.correo + ' (coge trabajos de la nube)' } else { 'no conectada (backend\conectar.ps1)' })"
Write-Host "  Consola: $(if ($Consola) { 'ACTIVADA (cada comando se apunta en ' + $registroConsola + ')' } else { 'desactivada' })"
Write-Host "  Deja esta ventana abierta mientras uses la app. Para cerrarla: Ctrl+C o cierra la ventana."
Write-Host "  Los trabajos en marcha siguen aunque la cierres, y la app los recupera al volver a abrirla."
Write-Host ""
# Con el PC conectado a la nube se abre la web de correcciones (con "Abrir en Inventor"); sin conectar, las herramientas del PC
if (-not $NoAbrir) { Start-Process $(if ($hayNube -and $nubeEstado.activa) { $url + 'web/' } else { $url }) }

try {
  while ($listener.IsListening) {
    $tarea = $listener.GetContextAsync()
    while (-not $tarea.AsyncWaitHandle.WaitOne(500)) {
      try { Revisar } catch { Write-Host "AVISO al revisar trabajos: $($_.Exception.Message)" }
      if ($hayNube) { NubeTick }
    }
    $ctx = $tarea.GetAwaiter().GetResult()
    try { Revisar } catch { }
    try { Atender $ctx }
    catch {
      Write-Host "ERROR: $($_.Exception.Message)"
      try { EnviarJson $ctx @{ error = $_.Exception.Message } 500 } catch { }
    }
  }
} finally {
  $listener.Stop(); $listener.Close()
}
