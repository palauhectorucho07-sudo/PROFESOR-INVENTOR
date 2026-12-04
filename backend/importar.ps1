# Importa a Supabase lo que hoy esta en la carpeta de datos (Documentos\PROFESOR INVENTOR). En el PC no borra ni cambia nada.
# - Los alumnos se suben con un codigo (A001, A002...). La lista codigo -> nombre se guarda SOLO en el PC: <datos>\alumnos_codigos.csv
#   (puedes anadir variantes de un nombre en la columna "variantes", separadas por |, y volver a importar).
# - Antes de subir, se quitan los nombres de alumnos, los autores de las iProperties y la carpeta de usuario de las rutas.
#   Si aun asi queda un nombre conocido en lo que se va a subir, el script se para sin subir ese trozo.
# - Se puede repetir: borra en Supabase lo importado de cada proyecto y lo vuelve a subir.
# Uso:
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1 -Prueba        solo lee y cuenta; no se conecta a nada
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1 -CrearCuenta   crea tu cuenta (la primera vez)
#   powershell -ExecutionPolicy Bypass -File backend\importar.ps1                entra con tu cuenta e importa
param([switch]$Prueba, [switch]$CrearCuenta, [string]$Correo = '', [string]$Datos = '')
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfg = [IO.File]::ReadAllText((Join-Path $aqui 'config.json')) | ConvertFrom-Json
if (-not $Datos) { $Datos = [string](@(& (Join-Path (Split-Path -Parent $aqui) 'scripts\datos.ps1')) | Select-Object -Last 1) }
$utf8 = New-Object Text.UTF8Encoding $false
$base = $cfg.url.TrimEnd('/')
$clave = $cfg.clave_publica
$jwt = ''
$cuentas = [ordered]@{}

# ---------------- Utilidades de texto ----------------
function Leer([string]$f) { if (Test-Path -LiteralPath $f) { [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) } else { '' } }
function Lineas([string]$t) { , @($t -split "`r?`n") }
function Huella([string]$s) { $b = [Security.Cryptography.SHA256]::Create().ComputeHash($utf8.GetBytes($s.ToLowerInvariant())); -join ($b | ForEach-Object { $_.ToString('x2') }) }
function Simple([string]$s) {   # minusculas y sin tildes, para reconocer cabeceras
  $n = $s.ToLowerInvariant().Normalize([Text.NormalizationForm]::FormD)
  -join ($n.ToCharArray() | Where-Object { [Globalization.CharUnicodeInfo]::GetUnicodeCategory($_) -ne 'NonSpacingMark' })
}
function Id { [guid]::NewGuid().ToString() }
function Fecha([string]$s) {
  if ($s -match '(20\d\d)-(\d\d)-(\d\d)') { return $Matches[0] }
  if ($s -match '(\d\d)/(\d\d)/(20\d\d)') { return "$($Matches[3])-$($Matches[2])-$($Matches[1])" }
  return $null
}
function FechaCarpeta([string]$n) { if ($n -match '_(20\d\d)(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)$') { "$($Matches[1])-$($Matches[2])-$($Matches[3])T$($Matches[4]):$($Matches[5]):$($Matches[6])" } else { $null } }
function Grav([string]$s) { $x = Simple $s; if ($x -match 'grave') { 'grave' } elseif ($x -match 'medi') { 'medio' } elseif ($x -match 'leve') { 'leve' } else { $null } }
function Num([string]$s) { if ($s -match '-?\d+([.,]\d+)?') { [double]($Matches[0].Replace(',', '.')) } else { $null } }
function Entero([string]$s) { if ($s -match '\d+') { [int]$Matches[0] } else { 0 } }
function Vacio([string]$s) { if ($null -eq $s -or $s.Trim() -eq '' -or $s.Trim() -eq '-') { $null } else { $s.Trim() } }

# Tablas Markdown: @{ cab = cabeceras simplificadas; nombres = cabeceras originales; filas = celdas }
function Celdas([string]$l) {
  $x = $l.Trim(); if ($x.StartsWith('|')) { $x = $x.Substring(1) }; if ($x.EndsWith('|')) { $x = $x.Substring(0, $x.Length - 1) }
  , @($x -split '\|' | ForEach-Object { $_.Trim() })
}
function Tablas($ls) {
  $res = @(); $i = 0
  while ($i -lt $ls.Count - 1) {
    if ($ls[$i].Trim().StartsWith('|') -and $ls[$i + 1] -match '^\s*\|?\s*:?-{3,}') {
      $nom = Celdas $ls[$i]; $filas = @(); $j = $i + 2
      while ($j -lt $ls.Count -and $ls[$j].Trim().StartsWith('|')) { $filas += , (Celdas $ls[$j]); $j++ }
      $res += , @{ cab = @($nom | ForEach-Object { Simple $_ }); nombres = $nom; filas = $filas }
      $i = $j
    } else { $i++ }
  }
  , $res
}
function Col($t, [string[]]$claves) { for ($k = 0; $k -lt $t.cab.Count; $k++) { foreach ($c in $claves) { if ($t.cab[$k].StartsWith($c)) { return $k } } }; -1 }
function Celda($fila, [int]$k) { if ($k -ge 0 -and $k -lt $fila.Count) { Vacio $fila[$k] } else { $null } }
function Buscar($tablas, [string]$clave) { foreach ($t in $tablas) { if ((Col $t @($clave)) -ge 0) { return $t } }; $null }
# Secciones "## Titulo"
function Secciones($ls) {
  $res = @(); $act = $null
  foreach ($l in $ls) {
    if ($l -match '^##\s+(.*)$') { $act = @{ titulo = $Matches[1].Trim(); lineas = (New-Object Collections.Generic.List[string]) }; $res += , $act }
    elseif ($act) { $act.lineas.Add($l) }
  }
  , $res
}
function Vinetas($ls) { , @($ls | Where-Object { $_ -match '^\s*-\s+' } | ForEach-Object { ($_ -replace '^\s*-\s+', '').Trim() }) }

# ---------------- Alumnos: codigos y como se ocultan ----------------
$mapaCsv = Join-Path $Datos 'alumnos_codigos.csv'
$alumnos = [ordered]@{}
$mapaCambiado = $false
if (Test-Path -LiteralPath $mapaCsv) {
  foreach ($r in (Import-Csv -LiteralPath $mapaCsv -Delimiter ';' -Encoding UTF8)) { $alumnos[$r.nombre] = @{ codigo = $r.codigo; variantes = @($r.variantes -split '\|' | Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() }) } }
}
function Variantes([string]$n) {
  $v = New-Object Collections.Generic.List[string]; $v.Add($n)
  if ($n -match '^\s*([^,]+),\s*(.+)$') {
    $ap = $Matches[1].Trim(); $no = $Matches[2].Trim(); $nj = $no -replace '\s', ''; $aj = $ap -replace '\s', ''
    foreach ($x in "$no $ap", "$ap $no", "$aj`_$nj", "$nj`_$aj", "$aj$nj", "$nj$aj", $nj, $no, $ap) { $v.Add($x) }
  } else {
    foreach ($p in ($n -split '\s+')) { $v.Add($p) }
    $v.Add(($n -replace '\s', ''))
  }
  , @($v | Where-Object { $_.Length -ge 4 } | Select-Object -Unique)
}
function CodigoDe([string]$n) {
  $n = $n.Trim(); if (-not $n) { return $null }
  foreach ($k in @($alumnos.Keys)) { if ($k -ieq $n) { return $alumnos[$k].codigo } }
  $max = 0; foreach ($a in $alumnos.Values) { $x = Entero $a.codigo; if ($x -gt $max) { $max = $x } }
  $alumnos[$n] = @{ codigo = ('A{0:D3}' -f ($max + 1)); variantes = (Variantes $n) }
  $script:mapaCambiado = $true
  return $alumnos[$n].codigo
}
$reemplazos = @()
function PrepararOcultar {
  $l = @(); foreach ($a in $alumnos.Values) { foreach ($v in $a.variantes) { $l += , @{ v = $v; codigo = $a.codigo } } }
  $script:reemplazos = @($l | Sort-Object { $_.v.Length } -Descending | ForEach-Object {
      @{ re = (New-Object Text.RegularExpressions.Regex ('(?<![\p{L}\p{N}])' + [regex]::Escape($_.v) + '(?![\p{L}\p{N}])'), 'IgnoreCase'); codigo = $_.codigo } })
}
function Ocultar([string]$t) {
  if (-not $t) { return $t }
  $t = [regex]::Replace($t, '(?i)[A-Z]:\\Users\\[^\\\r\n|]+\\', '<usuario>\')
  $t = [regex]::Replace($t, '(?im)\b(Author|Designer|Autor|Dise\S{1,3}ador|Last Updated By)(\s*=\s*)[^|\r\n]+', '$1$2<oculto>')
  foreach ($r in $reemplazos) { $t = $r.re.Replace($t, $r.codigo) }
  $t
}
function Fuga([string]$json) {   # ultima comprobacion antes de subir: ningun nombre conocido ni carpeta de usuario
  foreach ($r in $reemplazos) { if ($r.re.IsMatch($json)) { return "un nombre del alumno $($r.codigo)" } }
  if ($json -match '(?i)[A-Z]:\\\\Users\\\\(?!<)') { return 'una ruta con la carpeta de usuario' }
  $null
}

# ---------------- Conexion con Supabase ----------------
function Entrar {
  $c = $Correo; if (-not $c) { $c = Read-Host 'Correo de tu cuenta de Supabase' }
  $s = Read-Host 'Contrasena (no se ve al escribir)' -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { $pw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
  $ruta = if ($CrearCuenta) { 'signup' } else { 'token?grant_type=password' }
  try {
    $r = Invoke-RestMethod "$base/auth/v1/$ruta" -Method Post -Headers @{ apikey = $clave } -ContentType 'application/json' -Body (@{ email = $c; password = $pw } | ConvertTo-Json)
  } catch { $m = $_.ErrorDetails.Message; if (-not $m) { $m = $_.Exception.Message }; throw "No se ha podido entrar: $m" }
  finally { $pw = $null }
  if (-not $r.access_token) { Write-Host "Cuenta creada. Confirma el correo que te ha llegado y vuelve a lanzar el script sin -CrearCuenta."; exit 0 }
  $script:jwt = $r.access_token
  Write-Host "Dentro como $c"
}
function Api([string]$metodo, [string]$ruta, $cuerpo) {
  $p = @{ Uri = "$base/rest/v1/$ruta"; Method = $metodo; UseBasicParsing = $true; ContentType = 'application/json; charset=utf-8'
    Headers = @{ apikey = $clave; Authorization = "Bearer $jwt"; Prefer = 'return=minimal' } }
  if ($null -ne $cuerpo) { $p.Body = $utf8.GetBytes($cuerpo) }
  try { $r = Invoke-WebRequest @p } catch { $m = $_.ErrorDetails.Message; if (-not $m) { $m = $_.Exception.Message }; throw "Supabase ($metodo $ruta): $m" }
  if ($metodo -eq 'GET') { return ($utf8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json) }
}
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
function Borrar([string]$tabla, [string]$filtro) { if (-not $Prueba) { Api 'DELETE' "$tabla`?$filtro" $null } }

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
if ($mapaCambiado) {
  $alumnos.GetEnumerator() | ForEach-Object { [pscustomobject]@{ codigo = $_.Value.codigo; nombre = $_.Key; variantes = ($_.Value.variantes -join '|') } } |
    Export-Csv -LiteralPath $mapaCsv -Delimiter ';' -Encoding UTF8 -NoTypeInformation
  Write-Host "Lista de codigos de alumnos (solo en este PC): $mapaCsv"
}

if ($Prueba) { Write-Host "MODO PRUEBA: solo se lee y se cuenta; no se conecta a Supabase." } else { Entrar }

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
  Borrar 'proyectos' ('nombre=eq.' + [uri]::EscapeDataString($nombre))     # se borra con todo lo que cuelga de el
  $proyId = Id
  $ficha = Lineas (Leer (Join-Path $pd.FullName 'ficha.md'))
  $rec = [string](@($ficha | Where-Object { $_ -match '^Se reconoce por:' }) | Select-Object -First 1) -replace '^Se reconoce por:\s*', ''
  Subir 'proyectos' @(@{ id = $proyId; nombre = $nombre; se_reconoce_por = (Ocultar (Vacio $rec)) })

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
    foreach ($g in @(Api 'GET' 'grupos?select=id,nombre' $null)) { $codAlumno["g:$($g.nombre)"] = $g.id }
    foreach ($a in @(Api 'GET' 'alumnos?select=id,codigo' $null)) { $codAlumno[$a.codigo] = $a.id }
  }
  foreach ($h in $hist) {
    if ($h.grupo -and -not $codAlumno.ContainsKey("g:$($h.grupo)")) { $gid = Id; Subir 'grupos' @(@{ id = $gid; nombre = (Ocultar $h.grupo); curso = $null }); $codAlumno["g:$($h.grupo)"] = $gid }
    $cod = CodigoDe $h.alumno
    if (-not $codAlumno.ContainsKey($cod)) { $aid = Id; Subir 'alumnos' @(@{ id = $aid; codigo = $cod; grupo_id = $(if ($h.grupo) { $codAlumno["g:$($h.grupo)"] } else { $null }) }); $codAlumno[$cod] = $aid }
  }
  # Entregas: una por archivo de entrada (el mismo .zip corregido dos veces es la misma entrega)
  $entregas = @{}
  foreach ($i in $info) {
    if ($entregas.ContainsKey($i.clave)) { continue }
    $hs = @($info | Where-Object { $_.clave -eq $i.clave -and $_.hist } | ForEach-Object { $_.hist })
    $alumnoId = $null; if ($hs.Count) { $alumnoId = $codAlumno[(CodigoDe $hs[0].alumno)] }
    $inv = $null
    if ($i.resumen -match '-\s*Piezas \.ipt:\s*(\d+)\s*\|\s*planos PDF:\s*(\d+)\s*\|\s*imagenes:\s*(\d+)\s*\|\s*\.idw:\s*(\d+)\s*\|\s*\.iam:\s*(\d+)') {
      $inv = @{ ipt = [int]$Matches[1]; pdf = [int]$Matches[2]; imagenes = [int]$Matches[3]; idw = [int]$Matches[4]; iam = [int]$Matches[5] }
    }
    $entregas[$i.clave] = @{ id = (Id); proyecto_id = $proyId; alumno_id = $alumnoId; origen_hash = $i.clave; nombre_archivo = $(if ($i.entrada) { Ocultar (Split-Path -Leaf $i.entrada) } else { $null })
      ruta_almacen = $null; sha256 = $null; recibida = $null; inventario = $inv }
  }
  Subir 'entregas' @($entregas.Values)

  # Analisis (carpetas con RESUMEN.md): piezas y ensamblajes
  $analisisDe = @{}
  foreach ($i in $info) {
    if (-not $i.resumen) { continue }
    $ls = Lineas $i.resumen
    $patrones = @(); $piezasRes = @()
    foreach ($s in (Secciones $ls)) {
      if ((Simple $s.titulo) -match '^patrones') { $patrones = @(Vinetas $s.lineas | ForEach-Object { Ocultar $_ }) }
      if ((Simple $s.titulo) -match '^piezas') {
        $t = Buscar (Tablas $s.lineas) 'pieza'
        if ($t) { $piezasRes = @(foreach ($f in $t.filas) { $o2 = [ordered]@{}; for ($k = 0; $k -lt $t.nombres.Count; $k++) { $o2[$t.nombres[$k]] = Ocultar (Celda $f $k) }; $o2 }) }
      }
    }
    $aid = Id; $analisisDe[$i.dir.Name] = $aid
    Subir 'analisis' @(@{ id = $aid; entrega_id = $entregas[$i.clave].id; trabajo_id = $null; origen_hash = (Huella "$nombre/$($i.dir.Name)"); fecha = $i.fecha
        con_referencia = (-not ($i.resumen -match 'Modelo de referencia:\s*NO')); version_scripts = $null; patrones = $patrones; piezas_resumen = $piezasRes })

    $filasP = @()
    foreach ($pf in @(Get-ChildItem -LiteralPath (Join-Path $i.dir.FullName 'por_pieza') -Filter *.md -File -ErrorAction SilentlyContinue)) {
      $pl = Lineas (Leer $pf.FullName)
      $cab = @{}
      $linea = [string](@($pl | Where-Object { $_ -match '^PartNumber=' }) | Select-Object -First 1)
      foreach ($parte in ($linea -split '\s\|\s')) { if ($parte -match '^([^=]+)=(.*)$') { $cab[$Matches[1].Trim()] = $Matches[2].Trim() } elseif ($parte -match '^Caja\s') { $cab['Caja'] = $parte.Trim() } }
      $arbol = @(); $avisos = @(); $ip = [ordered]@{}; $geo = $null; $sec = ''
      foreach ($l in $pl) {
        if ($l -match '^##\s+(.*)$') { $tit = $Matches[1].Trim(); $sec = Simple $tit; if ($sec -match '^modelo del profesor') { $geo = Ocultar $tit }; continue }
        if (-not $l.Trim()) { continue }
        if ($sec -match '^arbol') { $arbol += Ocultar $l.TrimEnd() }
        elseif ($sec -match '^avisos' -and $l -match '^\s*-\s+(.*)$') { $avisos += Ocultar $Matches[1] }
        elseif ($sec -match '^iproperties' -and $l -match '^\s*-\s+([^=]+?)\s*=\s*(.*)$') { $ip[$Matches[1]] = Ocultar $Matches[2] }
        elseif ($sec -match '^modelo del profesor') { $geo += "`n" + (Ocultar $l.Trim()) }
      }
      foreach ($k in @($ip.Keys)) { if ($k -match '(?i)^(author|designer|autor|dise\S{1,3}ador|last updated by)$') { $ip[$k] = '<oculto>' } }
      $nota = $null; if (($pl -join "`n") -match 'NOTA PRELIMINAR AUTOMATICA\s*=\s*([\d.,]+)') { $nota = Num $Matches[1] }
      $arch = Ocultar (Split-Path -Leaf (([string]$pl[0]) -replace '^#\s*Pieza:\s*', ''))
      $pp = PiezaDe ([string]$cab['PartNumber'] -replace '_', ' ' -replace '^CB 900', 'CB-900')
      $filasP += , @{ id = (Id); analisis_id = $aid; pieza_plano_id = $(if ($pp) { $pp.id } else { $null }); archivo = $arch; part_number = (Ocultar $cab['PartNumber']); descripcion = (Ocultar $cab['Description'])
        material = $cab['Material']; volumen_cm3 = (Num $cab['Volumen cm3']); caja = $cab['Caja']; n_operaciones = @($arbol | Where-Object { $_ -match '^\s*\d+\)' }).Count
        n_bocetos = @($arbol | Where-Object { $_ -match '^\s*BOCETO\s' }).Count; nota_preliminar = $nota; iprops = $ip; arbol = $arbol; avisos = $avisos; geometria = $geo }
    }
    Subir 'analisis_piezas' $filasP

    $filasE = @()
    foreach ($ed in @(Get-ChildItem -LiteralPath $i.dir.FullName -Directory -Filter 'ensamblaje_*' -ErrorAction SilentlyContinue)) {
      $txt = Leer (Join-Path $ed.FullName 'informe_ensamblaje.md'); if (-not $txt) { continue }
      $el = Lineas $txt
      $arch = $ed.Name; if ($txt -match 'Ensamblaje del alumno:\s*([^\r\n]+?\.iam)') { $arch = Split-Path -Leaf $Matches[1] }
      $no = $null; $nr = $null; $nu = $null
      if ($txt -match '##\s*Ensamblaje principal:\s*(\d+)\s*ocurrencias,\s*(\d+)\s*restricciones,\s*(\d+)\s*uniones') { $no = [int]$Matches[1]; $nr = [int]$Matches[2]; $nu = [int]$Matches[3] }
      $ocu = @(); $t = Buscar (Tablas $el) 'ocurrencia'
      if ($t) { $ocu = @(foreach ($f in $t.filas) { $o2 = [ordered]@{}; for ($k = 0; $k -lt $t.nombres.Count; $k++) { $o2[$t.nombres[$k]] = Ocultar (Celda $f $k) }; $o2 }) }
      $filasE += , @{ id = (Id); analisis_id = $aid; archivo = (Ocultar $arch); n_ocurrencias = $no; n_restricciones = $nr; n_uniones = $nu; ocurrencias = $ocu; informe = (Ocultar $txt) }
    }
    Subir 'analisis_ensamblajes' $filasE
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
    $corr += , @{ id = (Id); entrega_id = $entregas[$i.clave].id; analisis_id = $analisisDe[$i.dir.Name]; sustituye_a = $null; origen_hash = (Huella "$nombre/$($i.dir.Name)")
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
