# Agente de la nube (fase 3). Lo carga servidor.ps1 si este PC esta conectado (backend\conectar.ps1).
# - Cada 30 s avisa de que el PC esta vivo (latido).
# - Si no hay ningun trabajo de Inventor en marcha ni en cola, coge el siguiente trabajo pendiente de la tabla trabajos
#   y lo mete en la cola normal de la app (se ve en la pagina Trabajos, con "Nube:" delante).
# - Mientras va, sube el final del registro cada 5 s; si en la nube lo cancelan, lo para.
# - Al acabar, marca el estado y, si era una correccion (corregir), sube el analisis (piezas, ensamblajes) sin nombres de alumnos.
# - Tambien sube el analisis de las correcciones lanzadas desde esta app despues de conectar el PC.
# Solo hace conexiones de salida por HTTPS; nadie entra en el PC desde fuera.

$backendDir = Join-Path $raiz 'backend'
. (Join-Path $backendDir 'comun.ps1')
$nubeEstado = @{ activa = $false; correo = ''; dispositivo = ''; dispositivo_id = ''; conectado = $null; error = ''; ultimoOk = ''
  latido = [datetime]::MinValue; envio = [datetime]::MinValue; coger = [datetime]::MinValue }
$scriptsNube = 'corregir', 'corregir_carpeta', 'corregir_ensamblaje', 'estudiar_carpeta', 'comparar_geometria', 'medir', 'pdf_a_png', 'recortar_cajetin', 'proyecto'

function NubeIniciar {
  $s = $null; try { $s = LeerSesion } catch { }
  if (-not $s -or -not $s.dispositivo_id) { return }
  $nubeEstado.activa = $true; $nubeEstado.correo = $s.correo; $nubeEstado.dispositivo = $s.dispositivo; $nubeEstado.dispositivo_id = $s.dispositivo_id
  try { $nubeEstado.conectado = [datetime]$s.conectado } catch { $nubeEstado.conectado = Get-Date }
  PrepararOcultar
}

function NubeResumen { [ordered]@{ activa = $nubeEstado.activa; correo = $nubeEstado.correo; dispositivo = $nubeEstado.dispositivo; error = $nubeEstado.error; ultimo = $nubeEstado.ultimoOk } }

function ColaLog([string]$f, [int]$max = 16000) {
  if (-not (Test-Path -LiteralPath $f)) { return '' }
  $fs = [IO.File]::Open($f, 'Open', 'Read', 'ReadWrite')
  try {
    $n = [Math]::Min($fs.Length, [long]$max * 2); $fs.Seek(-$n, 'End') | Out-Null
    $b = New-Object byte[] $n; $k = $fs.Read($b, 0, $n); $t = $utf8.GetString($b, 0, $k)
  } finally { $fs.Close() }
  if ($t.Length -gt $max) { $t = $t.Substring($t.Length - $max) }
  $t
}
# Oculta en un texto los alumnos conocidos y el nombre de la entrega del trabajo (que suele llevar el nombre del alumno)
function OcultarDeTrabajo($j, [string]$texto) {
  $antes = $script:reemplazos
  try {
    $hojas = @()
    try {
      $req = [IO.File]::ReadAllText($j.req, [Text.Encoding]::UTF8) | ConvertFrom-Json
      foreach ($k in 'Ruta', 'Carpeta', 'src', 'Ensamblaje') { $v = [string]$req.args.$k; if ($v) { $h = Split-Path -Leaf $v.TrimEnd('\'); $hojas += $h, [IO.Path]::GetFileNameWithoutExtension($h) } }
    } catch { }
    $por = if ($j.nubeAlumnoCodigo) { [string]$j.nubeAlumnoCodigo } else { 'ENTREGA' }
    if ($hojas.Count) { OcultarTambien $hojas $por }
    Ocultar $texto
  } finally { $script:reemplazos = $antes }
}

# Carpeta con el resultado de corregir.ps1 (la copia permanente en la carpeta de datos)
function CarpetaResultado($j) {
  $t = ''; try { $t = [IO.File]::ReadAllText($j.log, [Text.Encoding]::UTF8) } catch { }
  if ($t -match '(?m)Copia permanente guardada en:\s*(.+?)\s*$' -and (Test-Path -LiteralPath $Matches[1].Trim())) { return $Matches[1].Trim() }
  if ($t -match '(?m)^RESUMEN:\s*(.+?)\s*$') { $d = Split-Path -Parent $Matches[1].Trim(); if (Test-Path -LiteralPath (Join-Path $d 'RESUMEN.md')) { return $d } }
  $null
}

# Sube el analisis de una correccion terminada. Devuelve { entrega_id, analisis_id } o $null si no hay nada que subir.
function NubeSubirResultado($j) {
  $dir = CarpetaResultado $j
  if (-not $dir) { return $null }
  $proyecto = Split-Path -Leaf (Split-Path -Parent $dir)
  CargarAlumnos
  $cod = [string]$j.nubeAlumnoCodigo
  if (-not $cod -and $j.nubeAlumno) { $cod = CodigoDe ([string]$j.nubeAlumno); GuardarAlumnos }
  PrepararOcultar
  $a = LeerAnalisis $dir $proyecto -OcultarEntradaCon $(if ($cod) { $cod } else { 'ENTREGA' })
  if (-not $a) { return $null }
  $p = $a.payload
  if ($cod) { $p.alumno = $cod }
  if ($j.nube) { $p.trabajo_id = $j.nube }
  if ($j.nubeEntrega) { $p.entrega_id = $j.nubeEntrega }
  $json = ConvertTo-Json -InputObject @{ p = $p } -Depth 25 -Compress
  $fg = Fuga $json
  if ($fg) { throw "No se sube el analisis: llevaba $fg. Anade la variante del nombre en $mapaCsv." }
  $r = Nube 'POST' 'rest/v1/rpc/subir_analisis' $json 'return=representation' 180
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Nube: analisis subido ($($j.id), $(@($p.piezas).Count) piezas)"
  @{ entrega_id = $r.entrega_id; analisis_id = $r.analisis_id; carpeta = (Split-Path -Leaf $dir) }
}

# Descarga la entrega del almacen "entregas" (cuando la web suba el .zip; fase 4)
function NubeDescargar([string]$ruta, [string]$trabajoId) {
  $dest = Join-Path $trabajosDir ("nube\" + $trabajoId)
  New-Item -ItemType Directory -Force $dest | Out-Null
  $hoja = Split-Path -Leaf $ruta.Replace('/', '\')
  $f = Join-Path $dest $hoja
  $segs = ($ruta.Trim('/') -split '/') | ForEach-Object { [uri]::EscapeDataString($_) }
  Invoke-WebRequest -Uri "$nubeUrl/storage/v1/object/entregas/$($segs -join '/')" -Headers @{ apikey = $nubeClave; Authorization = "Bearer $(TokenNube)" } -OutFile $f -UseBasicParsing -TimeoutSec 600
  $f
}

function NubeCoger {
  $t = @(Nube 'POST' 'rest/v1/rpc/coger_trabajo' @{ p_dispositivo = $nubeEstado.dispositivo_id } 'return=representation')
  if (-not $t.Count -or -not $t[0].id) { return }
  $t = $t[0]
  $s = [string]$t.script
  $titulo = "Nube: " + $(if ($t.titulo) { $t.titulo } else { $s })
  try {
    if ($scriptsNube -notcontains $s -or -not $permitidos.ContainsKey($s)) { throw "Script no permitido: $s" }
    $args2 = [ordered]@{}; $alumno = ''; $alumnoCod = ''; $almacen = ''
    if ($t.parametros) {
      foreach ($pp in $t.parametros.PSObject.Properties) {
        if ($pp.Name -eq 'alumno') { $alumno = [string]$pp.Value; continue }
        if ($pp.Name -eq 'alumno_codigo') { $alumnoCod = [string]$pp.Value; continue }
        if ($pp.Name -eq 'entrega_almacen') { $almacen = [string]$pp.Value; continue }
        if ($pp.Name -notmatch '^[A-Za-z]\w*$') { continue }
        $args2[$pp.Name] = $pp.Value
      }
    }
    if ($almacen) {
      $f = NubeDescargar $almacen ([string]$t.id)
      $campo = if ($s -eq 'corregir_carpeta') { 'Carpeta' } elseif ($s -eq 'estudiar_carpeta') { 'src' } else { 'Ruta' }
      $args2[$campo] = $f
    }
    $salidas = @(foreach ($k in @($args2.Keys)) { if ($k -in 'out', 'Salida', 'Destino' -and $args2[$k] -is [string] -and $args2[$k].Trim()) { $args2[$k].Trim() } })
    $id = Crear $titulo $s ([ordered]@{ modo = 'script'; script = $permitidos[$s]; args = $args2 }) $salidas
    $j = $jobs[$id]
    $j.nube = [string]$t.id; $j.nubeAlumno = $alumno; $j.nubeAlumnoCodigo = $alumnoCod; $j.nubeEntrega = [string]$t.entrega_id; $j.nubeHecho = $false
    Guardar
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Nube: trabajo cogido -> $id  $titulo"
  } catch {
    $m = $_.Exception.Message
    Nube 'PATCH' "rest/v1/trabajos?id=eq.$($t.id)" @{ estado = 'error'; error = $m; terminado = (Get-Date).ToString('o'); actualizado = (Get-Date).ToString('o') } | Out-Null
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Nube: trabajo rechazado ($m)"
  }
}

# Informa a la nube de como va un trabajo que vino de alli
function NubeInformar($j) {
  $ahora = (Get-Date).ToString('o')
  if ($finales -notcontains $j.estado) {
    if ($j.estado -ne 'marcha') { return }
    $r = @(Nube 'PATCH' "rest/v1/trabajos?id=eq.$($j.nube)&select=estado" @{ salida = (OcultarDeTrabajo $j (ColaLog $j.log)); actualizado = $ahora } 'return=representation')
    if ($r.Count -and $r[0].estado -eq 'cancelado') { $m = Parar $j; Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Nube: cancelado desde la nube -> $($j.id). $m"; $j.nubeCancelado = $true; Guardar }
    return
  }
  $estado = switch ($j.estado) { 'ok' { 'ok' } 'error' { 'error' } 'parado' { 'cancelado' } default { 'interrumpido' } }
  $cuerpo = [ordered]@{ estado = $estado; codigo = $j.codigo; terminado = $ahora; actualizado = $ahora; salida = (OcultarDeTrabajo $j (ColaLog $j.log)) }
  if ($estado -eq 'error') { $cuerpo.error = "El script termino con codigo $($j.codigo)" }
  if ($estado -eq 'interrumpido') { $cuerpo.error = 'El proceso se cerro sin terminar' }
  if ($estado -eq 'ok' -and $j.script -eq 'corregir') {
    try { $res = NubeSubirResultado $j; if ($res) { $cuerpo.resultado = $res }; $j.subido = $true }
    catch { $cuerpo.estado = 'error'; $cuerpo.error = "La correccion termino, pero no se pudo subir el analisis: $($_.Exception.Message)" }
  }
  Nube 'PATCH' "rest/v1/trabajos?id=eq.$($j.nube)" $cuerpo | Out-Null
  $j.nubeHecho = $true; Guardar
}

# Se llama cada medio segundo desde el bucle del servidor; hace su trabajo solo cada pocos segundos
function NubeTick {
  if (-not $nubeEstado.activa) { return }
  $ahora = Get-Date
  try {
    if (($ahora - $nubeEstado.latido).TotalSeconds -ge 30) {
      $nubeEstado.latido = $ahora
      $vivo = Nube 'POST' 'rest/v1/rpc/latido' @{ p_dispositivo = $nubeEstado.dispositivo_id } 'return=representation' 15
      if ($vivo -ne $true) { $nubeEstado.activa = $false; $nubeEstado.error = 'Este PC esta desconectado de la nube (revocado o borrado). Vuelve a conectar con backend\conectar.ps1'; Write-Host "AVISO nube: $($nubeEstado.error)"; return }
    }
    if (($ahora - $nubeEstado.envio).TotalSeconds -ge 5) {
      $nubeEstado.envio = $ahora
      foreach ($j in @($jobs.Values | Where-Object { $_.nube -and -not $_.nubeHecho })) { NubeInformar $j }
      # Correcciones lanzadas desde esta app (despues de conectar el PC): se sube su analisis
      foreach ($j in @($jobs.Values | Where-Object { -not $_.nube -and $_.script -eq 'corregir' -and $_.estado -eq 'ok' -and -not $_.subido -and $_.creado -and [datetime]$_.creado -gt $nubeEstado.conectado })) {
        $j.subido = $true; Guardar
        try { [void](NubeSubirResultado $j) } catch { Write-Host "AVISO nube ($($j.id)): $($_.Exception.Message)" }
      }
    }
    if (($ahora - $nubeEstado.coger).TotalSeconds -ge 10) {
      $nubeEstado.coger = $ahora
      $ocupada = @($jobs.Values | Where-Object { ($_.estado -in 'cola', 'marcha') -and ($_.inventor -or $_.nube) }).Count -gt 0
      if (-not $ocupada) { NubeCoger }
    }
    $nubeEstado.error = ''; $nubeEstado.ultimoOk = $ahora.ToString('HH:mm:ss')
  } catch {
    $m = $_.Exception.Message
    if ($m -ne $nubeEstado.error) { Write-Host "AVISO nube: $m" }
    $nubeEstado.error = $m
    if ($m -match 'vuelve a conectar') { $nubeEstado.activa = $false }
  }
}

NubeIniciar
