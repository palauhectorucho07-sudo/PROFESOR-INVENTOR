# Importa a Supabase lo que hoy esta en la carpeta de datos (Documentos\PROFESOR INVENTOR). En el PC no borra ni cambia nada.
# - Tambien sube los planos, la rubrica y el modelo de referencia de cada proyecto (no las entregas de los alumnos).
# - Los alumnos se suben con un codigo (A001, A002...). La lista codigo -> nombre se guarda SOLO en el PC: <datos>\alumnos_codigos.csv
#   (puedes anadir variantes de un nombre en la columna "variantes", separadas por |, y volver a importar).
# - Antes de subir, se quitan los nombres de alumnos, los autores de las iProperties y la carpeta de usuario de las rutas.
#   Si aun asi queda un nombre conocido en lo que se va a subir, el script se para sin subir ese trozo.
# - Se puede repetir: borra en Supabase lo importado de cada proyecto y lo vuelve a subir.
# - Si este PC esta conectado (backend\conectar.ps1) usa esa sesion; si no, pide correo y contrasena.
# Uso:
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1 -Prueba        solo lee y cuenta; no se conecta a nada
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1 -CrearCuenta   crea tu cuenta (la primera vez)
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1                importa
param([switch]$Prueba, [switch]$CrearCuenta, [string]$Correo = '', [string]$Datos = '')
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8 = New-Object Text.UTF8Encoding $false
$cuentas = [ordered]@{}
. (Join-Path $aqui 'comun.ps1')

# ---------------- Conexion con Supabase ----------------
function Entrar {
  if (-not $CrearCuenta -and -not $Correo -and (LeerSesion)) { [void](TokenNube); Write-Host "Dentro con la sesion de este PC ($((LeerSesion).correo))"; return }
  $r = PedirContrasena $Correo -Crear:$CrearCuenta
  if (-not $r.access_token) { Write-Host "Cuenta creada. Confirma el correo que te ha llegado y vuelve a lanzar el script sin -CrearCuenta."; exit 0 }
  $script:tokenFijo = $r.access_token
  Write-Host "Dentro como $($r.correo)"
}
function Api([string]$metodo, [string]$ruta, $cuerpo) { Nube $metodo "rest/v1/$ruta" $cuerpo }
function Subir([string]$tabla, $filas) {
  $l = @($filas | Where-Object { $_ })
  if (-not $cuentas.Contains($tabla)) { $cuentas[$tabla] = 0 }
  for ($i = 0; $i -lt $l.Count; $i += 40) {
    $trozo = @($l[$i..([Math]::Min($i + 39, $l.Count - 1))])
    $json = ConvertTo-Json -InputObject $trozo -Depth 20 -Compress
    $f = Fuga $json; if ($f) { throw "PARADO: en '$tabla' iba a subirse $f. No se ha subido ese trozo. Anade la variante del nombre en $mapaCsv y repite." }
    if (-not $Prueba) { Api 'POST' $tabla $json }
  }
  $cuentas[$tabla] += $l.Count
}
function Sumar([string]$tabla, [int]$n) { if (-not $cuentas.Contains($tabla)) { $cuentas[$tabla] = 0 }; $cuentas[$tabla] += $n }
function Borrar([string]$tabla, [string]$filtro) { if (-not $Prueba) { Api 'DELETE' "$tabla`?$filtro" $null } }

# Sube los planos, la rubrica y el modelo de referencia al almacen privado "proyectos" (para verlos desde la web).
# Las entregas de los alumnos NO se suben. La ruta no cambia entre importaciones, asi que se sobrescribe.
function SubirArchivos($carpeta, [string]$proyId, [string]$nombre) {
  $filas = @()
  $tipos = @{ planos = 'plano'; rubrica = 'rubrica'; referencia = 'referencia' }
  foreach ($sub in 'planos', 'rubrica', 'referencia') {
    $base = Join-Path $carpeta $sub
    if (-not (Test-Path -LiteralPath $base)) { continue }
    # De "planos" solo los archivos sueltos: planos\png son imagenes sacadas del mismo PDF
    $archivos = @(Get-ChildItem -LiteralPath $base -File -Recurse:($sub -ne 'planos') | Where-Object { $_.FullName -notmatch '\\(OldVersions|Design Data)\\' })
    foreach ($f in $archivos) {
      if ($f.Length -gt 50MB) { Write-Host "  AVISO: no se sube $($f.Name): pasa de 50 MB"; continue }
      $rel = $f.FullName.Substring($base.Length + 1)
      $limpio = ((Simple (Ocultar $rel)) -replace '[^a-z0-9._-]', '_')      # el almacen no admite tildes ni espacios raros
      $ruta = "$uid/$((Huella $nombre).Substring(0, 16))/$sub/$((Huella $rel).Substring(0, 6))_$limpio"
      if (-not $Prueba) {
        $mime = switch ($f.Extension.ToLower()) { '.pdf' { 'application/pdf' } '.png' { 'image/png' } '.jpg' { 'image/jpeg' } '.jpeg' { 'image/jpeg' } default { 'application/octet-stream' } }
        try { Invoke-WebRequest -Method Post -Uri "$nubeUrl/storage/v1/object/proyectos/$ruta" -InFile $f.FullName -ContentType $mime -UseBasicParsing -TimeoutSec 600 -Headers @{ apikey = $nubeClave; Authorization = "Bearer $(TokenNube)"; 'x-upsert' = 'true' } | Out-Null }
        catch { Write-Host "  AVISO: no se ha podido subir $($f.Name): $(ErrorWeb $_)"; continue }
      }
      $filas += , @{ id = (Id); proyecto_id = $proyId; tipo = $tipos[$sub]; ruta_almacen = $ruta; nombre = (Ocultar $f.Name); bytes = $f.Length }
    }
  }
  Subir 'proyecto_archivos' $filas
}

# ================= 1. Leer todos los historiales para conocer a los alumnos =================
$proyectosDir = @(Get-ChildItem -LiteralPath (Join-Path $Datos 'proyectos') -Directory -ErrorAction SilentlyContinue)
$historiales = @{}
foreach ($pd in $proyectosDir) {
  $t = Buscar (Tablas (Lineas (Leer (Join-Path $pd.FullName 'historial.md')))) 'alumno'
  $filas = @()
  if ($t) {
    $kf = Col $t @('fecha'); $kg = Col $t @('clase', 'grupo'); $ka = Col $t @('alumno'); $kn = Col $t @('nota'); $kgr = Col $t @('graves'); $km = Col $t @('medios'); $kl = Col $t @('leves'); $kc = Col $t @('carpeta')
    foreach ($f in $t.filas) {
      $alumno = ([string](Celda $f $ka)) -replace '\s*\(.*$', ''
      if (-not $alumno.Trim()) { continue }
      [void](CodigoDe $alumno)
      $grupo = Celda $f $kg; if ($grupo -match '^\(sin dato\)$') { $grupo = $null }
      $filas += , @{ fecha = (Fecha (Celda $f $kf)); grupo = $grupo; alumno = $alumno.Trim(); nota = (Celda $f $kn); graves = (Entero (Celda $f $kgr)); medios = (Entero (Celda $f $km)); leves = (Entero (Celda $f $kl))
        carpeta = $(if (Celda $f $kc) { Split-Path -Leaf ([string](Celda $f $kc)).Trim() } else { '' }) }
    }
  }
  $historiales[$pd.Name] = $filas
}
PrepararOcultar
if ($mapaCambiado) { GuardarAlumnos; Write-Host "Lista de codigos de alumnos (solo en este PC): $mapaCsv" }

if ($Prueba) { Write-Host "MODO PRUEBA: solo se lee y se cuenta; no se conecta a Supabase." } else { Entrar }
$uid = if ($Prueba) { 'prueba' } else { [string](Nube 'GET' 'auth/v1/user' $null).id }   # carpeta de cada cuenta en el almacen

# ================= 2. Lo general: errores y criterios =================
Borrar 'criterios' 'proyecto_id=is.null'
Borrar 'catalogo_errores' 'proyecto_id=is.null'
$t = Buscar (Tablas (Lineas (Leer (Join-Path $Datos 'errores_generales.md')))) 'error'
if ($t) {
  $ke = Col $t @('error'); $kv = Col $t @('como se ve'); $ka = Col $t @('como se arregla'); $kg = Col $t @('gravedad'); $kn = Col $t @('veces'); $ku = Col $t @('ultimo'); $o = 0
  Subir 'catalogo_errores' @(foreach ($f in $t.filas) { $o++; if (-not (Celda $f $ke)) { continue }
      @{ id = (Id); proyecto_id = $null; pieza_plano_id = $null; pieza = $null; orden = $o; error = (Ocultar (Celda $f $ke)); como_se_ve = (Ocultar (Celda $f $kv)); como_arreglar = (Ocultar (Celda $f $ka))
        gravedad_habitual = (Grav (Celda $f $kg)); apartado = $null; veces_previas = (Entero (Celda $f $kn)); ultimo_previo = (Celda $f $ku) } })
}
$o = 0
Subir 'criterios' @(foreach ($l in (Lineas (Leer (Join-Path $Datos 'criterios_profesora.md')))) {
    if ($l -match '^\s*(-\s+|20\d\d-)' ) { $o++; $x = ($l -replace '^\s*-\s+', '').Trim()
      @{ id = (Id); proyecto_id = $null; orden = $o; fecha = (Fecha $x); texto = (Ocultar $x); aplica_a = 'general' } } })

# ================= 3. Cada proyecto =================
foreach ($pd in $proyectosDir) {
  $nombre = $pd.Name
  Write-Host "Proyecto: $nombre"
  # El nombre que se ve en la web se puede cambiar: se recuerda y se vuelve a poner. "clave" es el nombre de la carpeta del PC.
  $nombreWeb = $nombre
  if (-not $Prueba) { $ya = @(Api 'GET' ('proyectos?select=nombre&clave=eq.' + [uri]::EscapeDataString($nombre)) $null); if ($ya.Count -and $ya[0].nombre) { $nombreWeb = [string]$ya[0].nombre } }
  Borrar 'proyectos' ('clave=eq.' + [uri]::EscapeDataString($nombre))     # se borra con todo lo que cuelga de el
  $proyId = Id
  $ficha = Lineas (Leer (Join-Path $pd.FullName 'ficha.md'))
  $rec = [string](@($ficha | Where-Object { $_ -match '^Se reconoce por:' }) | Select-Object -First 1) -replace '^Se reconoce por:\s*', ''
  Subir 'proyectos' @(@{ id = $proyId; nombre = $nombreWeb; clave = $nombre; se_reconoce_por = (Ocultar (Vacio $rec)) })
  SubirArchivos $pd.FullName $proyId $nombre

  # --- Piezas del plano (ficha) + medidas ---
  $piezas = New-Object Collections.Generic.List[object]
  $tf = Tablas $ficha
  $t = Buscar $tf 'denominacion'
  if ($t) {
    $kd = Col $t @('denominacion'); $kc = Col $t @('cantidad'); $km = Col $t @('material'); $kn = Col $t @('norma'); $kh = Col $t @('plano')
    foreach ($f in $t.filas) {
      if (-not (Celda $f 0)) { continue }
      $piezas.Add(@{ id = (Id); proyecto_id = $proyId; orden = $piezas.Count + 1; numero = (Ocultar (Celda $f 0)); denominacion = (Ocultar (Celda $f $kd)); cantidad = (Celda $f $kc)
          material = (Celda $f $km); norma = (Celda $f $kn); hoja = (Celda $f $kh); operaciones = $null; volumen_referencia = $null; notas = $null })
    }
  }
  function PiezaDe([string]$texto) {
    $mejor = $null
    foreach ($p in $piezas) { if ($texto.StartsWith($p.numero, [StringComparison]::OrdinalIgnoreCase) -and (-not $mejor -or $p.numero.Length -gt $mejor.numero.Length)) { $mejor = $p } }
    $mejor
  }
  $cotas = @()
  foreach ($s in (Secciones (Lineas (Leer (Join-Path $pd.FullName 'medidas.md'))))) {
    $p = PiezaDe $s.titulo
    if (-not $p) {
      $p = @{ id = (Id); proyecto_id = $proyId; orden = $piezas.Count + 1; numero = (Ocultar $s.titulo); denominacion = $null; cantidad = $null; material = $null; norma = $null; hoja = $null; operaciones = $null; volumen_referencia = $null; notas = $null }
      $piezas.Add($p)
    }
    $notas = @()
    foreach ($l in $s.lineas) {
      $x = $l.Trim()
      if (-not $x -or $x.StartsWith('|') -or $x.StartsWith('<!--')) { continue }
      if ($x -match '^Operaciones que pide[^:]*:\s*(.*)$') { $p.operaciones = Ocultar $Matches[1] }
      elseif ($x -match '^Volumen[^:]*:\s*(.*)$') { $p.volumen_referencia = Ocultar $Matches[1] }
      else { $notas += $x }
    }
    if ($notas.Count) { $p.notas = Ocultar ($notas -join "`n") }
    foreach ($tc in (Tablas $s.lineas)) {
      $kv = Col $tc @('valor'); $kq = Col $tc @('que mide'); $kw = Col $tc @('donde'); $o = 0
      foreach ($f in $tc.filas) {
        if (-not (Celda $f 0)) { continue }; $o++
        $cotas += , @{ id = (Id); pieza_plano_id = $p.id; orden = $o; cota = (Ocultar (Celda $f 0)); valor = (Celda $f $kv); que_mide = (Ocultar (Celda $f $kq)); donde = (Ocultar (Celda $f $kw))
          duda = ((($f -join ' ').IndexOf([char]0x26A0)) -ge 0) }
      }
    }
  }
  Subir 'piezas_plano' $piezas
  Subir 'cotas_plano' $cotas

  # --- iProperties esperadas y criterios de la ficha ---
  $t = Buscar $tf 'propiedad'
  if ($t) {
    $kq = Col $t @('que debe'); $kd = Col $t @('de donde')
    Subir 'iprops_esperadas' @(foreach ($f in $t.filas) { if (Celda $f 0) { @{ id = (Id); proyecto_id = $proyId; propiedad = (Celda $f 0); valor_esperado = (Ocultar (Celda $f $kq)); fuente = (Ocultar (Celda $f $kd)) } } })
  }
  $crit = @(); $o = 0
  foreach ($s in (Secciones $ficha)) {
    if ((Simple $s.titulo) -notmatch '^criterios') { continue }
    foreach ($x in (Vinetas $s.lineas)) { $o++; $crit += , @{ id = (Id); proyecto_id = $proyId; orden = $o; fecha = (Fecha $x); texto = (Ocultar $x); aplica_a = 'proyecto' } }
  }

  # --- Rubrica ---
  $rub = Lineas (Leer (Join-Path $pd.FullName 'rubrica.md'))
  $tr = Tablas $rub
  $apart = @()
  $t = Buscar $tr 'apartado'
  if ($t -and (Col $t @('que mide')) -ge 0) {
    $kq = Col $t @('que mide'); $kp = Col $t @('puntos'); $kr = Col $t @('como se reparten', 'reparto'); $o = 0
    $apart = @(foreach ($f in $t.filas) { if (Celda $f 0) { $o++; @{ id = (Id); proyecto_id = $proyId; orden = $o; apartado = (Celda $f 0); que_mide = (Celda $f $kq); puntos = (Num (Celda $f $kp)); reparto = (Celda $f $kr) } } })
  }
  Subir 'rubrica_apartados' $apart
  $t = Buscar $tr 'tipo de fallo'
  if ($t) {
    $ka = Col $t @('apartado'); $kg = Col $t @('gravedad'); $kr = Col $t @('cuanto resta', 'resta')
    Subir 'rubrica_gravedades' @(foreach ($f in $t.filas) {
        $g = Grav (Celda $f $kg); if (-not (Celda $f 0) -or -not $g) { continue }
        $ap = @($apart | Where-Object { $_.apartado -ieq (Celda $f $ka) }) | Select-Object -First 1
        @{ id = (Id); proyecto_id = $proyId; apartado_id = $(if ($ap) { $ap.id } else { $null }); tipo_fallo = (Ocultar (Celda $f 0)); gravedad = $g; resta = (Celda $f $kr) } })
  }
  foreach ($s in (Secciones $rub)) {
    if ((Simple $s.titulo) -notmatch 'no aclara') { continue }
    $act = $null
    foreach ($l in $s.lineas) {
      if ($l -match '^-\s+(.*)$') { if ($act) { $crit += , $act }; $o++; $act = @{ id = (Id); proyecto_id = $proyId; orden = $o; fecha = (Fecha $Matches[1]); texto = $Matches[1].Trim(); aplica_a = 'rubrica' } }
      elseif ($act -and $l.Trim()) { $act.texto += "`n" + $l.TrimEnd() }
    }
    if ($act) { $crit += , $act }
  }
  foreach ($c in $crit) { $c.texto = Ocultar $c.texto }
  Subir 'criterios' @($crit | Where-Object { $_.texto -and $_.texto.Trim() -ne '' })

  # --- Errores aprendidos del proyecto ---
  $cat = @(); $o = 0
  foreach ($s in (Secciones (Lineas (Leer (Join-Path $pd.FullName 'errores.md'))))) {
    foreach ($t in (Tablas $s.lineas)) {
      $ke = Col $t @('error'); if ($ke -lt 0) { continue }
      $kp = Col $t @('pieza'); $kg = Col $t @('gravedad'); $kv = Col $t @('como se ve'); $ka = Col $t @('como se arregla'); $kr = Col $t @('apartado'); $kn = Col $t @('veces'); $ku = Col $t @('ultimo')
      foreach ($f in $t.filas) {
        if (-not (Celda $f $ke)) { continue }; $o++
        $pz = $(if ($kp -ge 0) { [string](Celda $f $kp) } else { $s.titulo })
        $pp = PiezaDe (Ocultar $pz)
        $cat += , @{ id = (Id); proyecto_id = $proyId; pieza_plano_id = $(if ($pp) { $pp.id } else { $null }); pieza = (Ocultar $pz); orden = $o; error = (Ocultar (Celda $f $ke))
          como_se_ve = (Ocultar (Celda $f $kv)); como_arreglar = (Ocultar (Celda $f $ka)); gravedad_habitual = (Grav (Celda $f $kg)); apartado = (Ocultar (Celda $f $kr))
          veces_previas = (Entero (Celda $f $kn)); ultimo_previo = (Celda $f $ku) }
      }
    }
  }
  Subir 'catalogo_errores' $cat

  # ================= 4. Entregas, analisis y correcciones del proyecto =================
  $hist = @($historiales[$nombre])
  $carpetas = @(Get-ChildItem -LiteralPath (Join-Path (Join-Path $Datos 'correcciones') $nombre) -Directory -ErrorAction SilentlyContinue)
  $info = @()
  foreach ($cd in $carpetas) {
    $res = Leer (Join-Path $cd.FullName 'RESUMEN.md')
    $entrada = ''; if ($res -match 'Entrada:\s*([^|\r\n]+)') { $entrada = $Matches[1].Trim() }
    $h = @($hist | Where-Object { $_.carpeta -ieq $cd.Name }) | Select-Object -First 1
    $info += , @{ dir = $cd; resumen = $res; entrada = $entrada; clave = (Huella $(if ($entrada) { $entrada } else { $cd.Name })); hist = $h; fecha = (FechaCarpeta $cd.Name) }
  }
  # Alumnos y grupos que hacen falta (se crean si no estan; nunca se borran)
  $codAlumno = @{}
  if (-not $Prueba) {
    foreach ($g in @(Api 'GET' 'grupos?select=id,clave' $null)) { $codAlumno["g:$($g.clave)"] = $g.id }
    foreach ($a in @(Api 'GET' 'alumnos?select=id,codigo' $null)) { $codAlumno[$a.codigo] = $a.id }
  }
  foreach ($h in $hist) {
    if ($h.grupo -and -not $codAlumno.ContainsKey("g:$($h.grupo)")) { $gid = Id; Subir 'grupos' @(@{ id = $gid; nombre = (Ocultar $h.grupo); clave = (Ocultar $h.grupo); curso = $null }); $codAlumno["g:$($h.grupo)"] = $gid }
    $cod = CodigoDe $h.alumno
    if (-not $codAlumno.ContainsKey($cod)) { $aid = Id; Subir 'alumnos' @(@{ id = $aid; codigo = $cod; grupo_id = $(if ($h.grupo) { $codAlumno["g:$($h.grupo)"] } else { $null }) }); $codAlumno[$cod] = $aid }
  }
  # Entregas y analisis: con la funcion subir_analisis de Supabase (la misma que usa la app al terminar una correccion)
  $entregas = @{}; $analisisDe = @{}
  foreach ($i in $info) {
    $hs = @($info | Where-Object { $_.clave -eq $i.clave -and $_.hist } | ForEach-Object { $_.hist })
    $cod = $null; if ($hs.Count) { $cod = CodigoDe $hs[0].alumno }
    $a = LeerAnalisis $i.dir.FullName $nombre
    if ($a) { $p = $a.payload }
    elseif ($entregas.ContainsKey($i.clave)) { continue }
    else { $p = [ordered]@{ proyecto = $nombre; entrega = @{ origen_hash = $i.clave; nombre_archivo = $null; inventario = $null } } }
    $p.alumno = $cod
    if ($entregas.ContainsKey($i.clave)) { $p.entrega_id = $entregas[$i.clave] }
    $json = ConvertTo-Json -InputObject @{ p = $p } -Depth 25 -Compress
    $fg = Fuga $json; if ($fg) { throw "PARADO: en el analisis $($i.dir.Name) iba a subirse $fg. No se ha subido. Anade la variante del nombre en $mapaCsv y repite." }
    if ($Prueba) { $r = @{ entrega_id = (Id); analisis_id = $(if ($a) { Id } else { $null }) } }
    else { $r = Nube 'POST' 'rest/v1/rpc/subir_analisis' $json 'return=representation' 180 }
    if (-not $entregas.ContainsKey($i.clave)) { $entregas[$i.clave] = $r.entrega_id; Sumar 'entregas' 1 }
    if ($a) { $analisisDe[$i.dir.Name] = $r.analisis_id; Sumar 'analisis' 1; Sumar 'analisis_piezas' @($p.piezas).Count; Sumar 'analisis_ensamblajes' @($p.ensamblajes).Count }
  }

  # Correcciones (carpetas con CORRECCION.md); versiones por entrega, de la mas antigua a la mas nueva
  $corr = @()
  foreach ($i in $info) {
    $doc = Leer (Join-Path $i.dir.FullName 'CORRECCION.md'); if (-not $doc) { continue }
    $h = $i.hist
    $dl = Lineas $doc
    $fecha = $null; if ($h -and $h.fecha) { $fecha = $h.fecha } elseif (Fecha $dl[0]) { $fecha = Fecha $dl[0] } elseif ($i.fecha) { $fecha = $i.fecha.Substring(0, 10) }
    $g = 0; $m = 0; $lv = 0; $du = 0
    if ($doc -match '(\d+)\s*graves') { $g = [int]$Matches[1] }; if ($doc -match '(\d+)\s*medios') { $m = [int]$Matches[1] }
    if ($doc -match '(\d+)\s*leves') { $lv = [int]$Matches[1] }; if ($doc -match '(\d+)\s*por comprobar') { $du = [int]$Matches[1] }
    if ($h) { $g = $h.graves; $m = $h.medios; $lv = $h.leves }
    $notaTxt = $null; if ($h) { $notaTxt = $h.nota } elseif ($doc -match '(?im)NOTA FINAL:?\**\s*([^\r\n]+)') { $notaTxt = $Matches[1] }
    $nota = $null; if ($notaTxt -and $notaTxt -notmatch '(?i)sin nota' -and $notaTxt -match '\d') { $nota = Num $notaTxt; if ($nota -gt 10 -or $nota -lt 0) { $nota = $null } }
    $resu = [string](@($dl | Where-Object { $_ -match '^(Por qu|Resumen en una l)' }) | Select-Object -First 1)
    $corr += , @{ id = (Id); entrega_id = $entregas[$i.clave]; analisis_id = $analisisDe[$i.dir.Name]; sustituye_a = $null; origen_hash = (Huella "$nombre/$($i.dir.Name)")
      version = 1; estado = 'revisada'; fecha = $fecha; nota = $nota; nota_texto = (Ocultar $notaTxt); graves = $g; medios = $m; leves = $lv; dudas = $du
      resumen = (Ocultar (Vacio $resu)); documento_md = (Ocultar $doc); _clave = $i.clave; _orden = ("$fecha|" + $i.dir.Name) }
  }
  foreach ($grp in ($corr | Group-Object { $_._clave })) {
    $vs = @($grp.Group | Sort-Object { $_._orden }); $prev = $null; $v = 0
    foreach ($c in $vs) { $v++; $c.version = $v; if ($prev) { $c.sustituye_a = $prev.id; $prev.estado = 'superada' }; $prev = $c }
  }
  # se suben de la mas antigua a la mas nueva (sustituye_a apunta a una fila que ya existe)
  foreach ($c in @($corr | Sort-Object { $_.version })) { $c.Remove('_clave'); $c.Remove('_orden'); Subir 'correcciones' @($c) }
}

Write-Host ""
Write-Host $(if ($Prueba) { 'PRUEBA terminada. Esto es lo que se subiria:' } else { 'Importacion terminada. Filas subidas:' })
$cuentas.GetEnumerator() | ForEach-Object { Write-Host ("  {0,-22} {1,6}" -f $_.Key, $_.Value) }
Write-Host "Alumnos: $($alumnos.Count) (con codigo; los nombres solo estan en $mapaCsv)"
