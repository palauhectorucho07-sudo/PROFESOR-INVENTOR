# Funciones comunes de la parte de la nube: leer los .md, ocultar a los alumnos, leer un analisis y la sesion de Supabase.
# Lo usan backend\importar.ps1, backend\conectar.ps1 y la app (app\nube.ps1). Se carga con:  . backend\comun.ps1
if (-not $utf8) { $utf8 = New-Object Text.UTF8Encoding $false }
$comunDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Datos) { $Datos = [string](@(& (Join-Path (Split-Path -Parent $comunDir) 'scripts\datos.ps1')) | Select-Object -Last 1) }
$nubeCfg = [IO.File]::ReadAllText((Join-Path $comunDir 'config.json')) | ConvertFrom-Json
$nubeUrl = $nubeCfg.url.TrimEnd('/')
$nubeClave = $nubeCfg.clave_publica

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
function CargarAlumnos {
  $script:alumnos = [ordered]@{}
  $script:mapaCambiado = $false
  if (Test-Path -LiteralPath $mapaCsv) {
    foreach ($r in (Import-Csv -LiteralPath $mapaCsv -Delimiter ';' -Encoding UTF8)) { $script:alumnos[$r.nombre] = @{ codigo = $r.codigo; variantes = @($r.variantes -split '\|' | Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() }) } }
  }
}
function GuardarAlumnos {
  if (-not $script:mapaCambiado) { return }
  $script:alumnos.GetEnumerator() | ForEach-Object { [pscustomobject]@{ codigo = $_.Value.codigo; nombre = $_.Key; variantes = ($_.Value.variantes -join '|') } } |
    Export-Csv -LiteralPath $mapaCsv -Delimiter ';' -Encoding UTF8 -NoTypeInformation
  $script:mapaCambiado = $false
}
CargarAlumnos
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

# Una entrega llamada como el proyecto ("CINTA TRANSPORTADORA.zip") o como un numero de pieza no lleva ningun nombre:
# solo se oculta si tiene alguna palabra (3 letras o mas) que no sale en el nombre de ningun proyecto.
function NombreComun([string]$texto, [string]$proyecto = '') {
  $proyectos = @($proyecto) + @(Get-ChildItem -LiteralPath (Join-Path $Datos 'proyectos') -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
  $voc = @($proyectos | ForEach-Object { [regex]::Split((Simple $_), '[^\p{L}]+') } | Where-Object { $_.Length -ge 3 } | Sort-Object { $_.Length } -Descending)
  foreach ($palabra in [regex]::Split((Simple ($texto -replace '(?i)\.(zip|rar|7z|ipt|iam|idw)$', '')), '[^\p{L}]+')) {
    $resto = $palabra
    foreach ($v in $voc) { $resto = $resto.Replace($v, '') }
    if ($resto.Length -ge 3) { return $false }
  }
  $true
}

# Oculta tambien otros textos (p. ej. el nombre del .zip o de la carpeta de la entrega, que suele llevar el nombre del alumno)
function OcultarTambien([string[]]$textos, [string]$por, [string]$proyecto = '') {
  $nuevos = @(foreach ($x in $textos) { if ($x -and $x.Trim().Length -ge 6 -and -not (NombreComun $x $proyecto)) {
        @{ re = (New-Object Text.RegularExpressions.Regex ('(?<![\p{L}\p{N}])' + [regex]::Escape($x.Trim()) + '(?![\p{L}\p{N}])'), 'IgnoreCase'); codigo = $por } } })
  $script:reemplazos = @($nuevos) + @($script:reemplazos)
}

# ---------------- Un analisis (carpeta con RESUMEN.md, por_pieza y ensamblaje_N) ----------------
# Devuelve lo que espera la funcion subir_analisis de Supabase (sin alumno, entrega_id ni trabajo_id), ya sin nombres.
# -OcultarEntradaCon: cambia el nombre del .zip/carpeta de la entrega por ese texto (para alumnos que aun no estan en la lista)
function LeerAnalisis([string]$dir, [string]$proyecto, [string]$OcultarEntradaCon = '') {
  $resumen = Leer (Join-Path $dir 'RESUMEN.md')
  if (-not $resumen) { return $null }
  $nombreDir = Split-Path -Leaf $dir
  $entrada = ''; if ($resumen -match 'Entrada:\s*([^|\r\n]+)') { $entrada = $Matches[1].Trim() }
  if ($OcultarEntradaCon -and $entrada) {
    $hoja = Split-Path -Leaf $entrada.TrimEnd('\')
    OcultarTambien @($hoja, [IO.Path]::GetFileNameWithoutExtension($hoja), ($nombreDir -replace '_\d{8}_\d{6}$', '')) $OcultarEntradaCon $proyecto
  }
  $inv = $null
  if ($resumen -match '-\s*Piezas \.ipt:\s*(\d+)\s*\|\s*planos PDF:\s*(\d+)\s*\|\s*imagenes:\s*(\d+)\s*\|\s*\.idw:\s*(\d+)\s*\|\s*\.iam:\s*(\d+)') {
    $inv = @{ ipt = [int]$Matches[1]; pdf = [int]$Matches[2]; imagenes = [int]$Matches[3]; idw = [int]$Matches[4]; iam = [int]$Matches[5] }
  }
  $ls = Lineas $resumen
  $patrones = @(); $piezasRes = @()
  foreach ($s in (Secciones $ls)) {
    if ((Simple $s.titulo) -match '^patrones') { $patrones = @(Vinetas $s.lineas | ForEach-Object { Ocultar $_ }) }
    if ((Simple $s.titulo) -match '^piezas') {
      $t = Buscar (Tablas $s.lineas) 'pieza'
      if ($t) { $piezasRes = @(foreach ($f in $t.filas) { $o2 = [ordered]@{}; for ($k = 0; $k -lt $t.nombres.Count; $k++) { $o2[$t.nombres[$k]] = Ocultar (Celda $f $k) }; $o2 }) }
    }
  }
  $piezas = @()
  foreach ($pf in @(Get-ChildItem -LiteralPath (Join-Path $dir 'por_pieza') -Filter *.md -File -ErrorAction SilentlyContinue)) {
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
    $piezas += , @{ archivo = (Ocultar (Split-Path -Leaf (([string]$pl[0]) -replace '^#\s*Pieza:\s*', ''))); part_number = (Ocultar $cab['PartNumber']); descripcion = (Ocultar $cab['Description'])
      material = $cab['Material']; volumen_cm3 = (Num $cab['Volumen cm3']); caja = $cab['Caja']; n_operaciones = @($arbol | Where-Object { $_ -match '^\s*\d+\)' }).Count
      n_bocetos = @($arbol | Where-Object { $_ -match '^\s*BOCETO\s' }).Count; nota_preliminar = $nota; iprops = $ip; arbol = $arbol; avisos = $avisos; geometria = $geo }
  }
  $ens = @()
  foreach ($ed in @(Get-ChildItem -LiteralPath $dir -Directory -Filter 'ensamblaje_*' -ErrorAction SilentlyContinue)) {
    $txt = Leer (Join-Path $ed.FullName 'informe_ensamblaje.md'); if (-not $txt) { continue }
    $arch = $ed.Name; if ($txt -match 'Ensamblaje del alumno:\s*([^\r\n]+?\.iam)') { $arch = Split-Path -Leaf $Matches[1] }
    $no = $null; $nr = $null; $nu = $null
    if ($txt -match '##\s*Ensamblaje principal:\s*(\d+)\s*ocurrencias,\s*(\d+)\s*restricciones,\s*(\d+)\s*uniones') { $no = [int]$Matches[1]; $nr = [int]$Matches[2]; $nu = [int]$Matches[3] }
    $ocu = @(); $t = Buscar (Tablas (Lineas $txt)) 'ocurrencia'
    if ($t) { $ocu = @(foreach ($f in $t.filas) { $o2 = [ordered]@{}; for ($k = 0; $k -lt $t.nombres.Count; $k++) { $o2[$t.nombres[$k]] = Ocultar (Celda $f $k) }; $o2 }) }
    $ens += , @{ archivo = (Ocultar $arch); n_ocurrencias = $no; n_restricciones = $nr; n_uniones = $nu; ocurrencias = $ocu; informe = (Ocultar $txt) }
  }
  @{ entrada = $entrada
    clave = (Huella $(if ($entrada) { $entrada } else { $nombreDir }))
    payload = [ordered]@{
      proyecto = $proyecto
      entrega = @{ origen_hash = (Huella $(if ($entrada) { $entrada } else { $nombreDir })); nombre_archivo = $(if ($entrada) { Ocultar (Split-Path -Leaf $entrada.TrimEnd('\')) } else { $null }); inventario = $inv }
      analisis = @{ origen_hash = (Huella "$proyecto/$nombreDir"); fecha = (FechaCarpeta $nombreDir); con_referencia = (-not ($resumen -match 'Modelo de referencia:\s*NO')); version_scripts = $null
        patrones = $patrones; piezas_resumen = $piezasRes }
      piezas = $piezas
      ensamblajes = $ens } }
}

# ---------------- Sesion de Supabase guardada en este PC ----------------
# Se guarda cifrada con la cuenta de Windows (DPAPI): solo este usuario en este PC puede leerla. Nunca la contrasena.
$sesionArchivo = Join-Path $env:LOCALAPPDATA 'ProfesorInventor\nube.json'
$tokenFijo = ''          # importar.ps1 con contrasena: el token de esa entrada (no se guarda)
$tokenCache = $null
function Cifrar([string]$t) { ConvertFrom-SecureString (ConvertTo-SecureString $t -AsPlainText -Force) }
function Descifrar([string]$c) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((ConvertTo-SecureString $c))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function LeerSesion { if (Test-Path -LiteralPath $sesionArchivo) { [IO.File]::ReadAllText($sesionArchivo, [Text.Encoding]::UTF8) | ConvertFrom-Json } else { $null } }
function GuardarSesion($s) {
  New-Item -ItemType Directory -Force (Split-Path -Parent $sesionArchivo) | Out-Null
  [IO.File]::WriteAllText($sesionArchivo, (ConvertTo-Json -InputObject $s -Depth 5), $utf8)
}
function ErrorWeb($e) { $m = $e.ErrorDetails.Message; if (-not $m) { $m = $e.Exception.Message }; $m }
function PedirContrasena([string]$correo, [switch]$Crear) {
  if (-not $correo) { $correo = Read-Host 'Correo de tu cuenta de Supabase' }
  $s = Read-Host 'Contrasena (no se ve al escribir)' -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { $pw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
  $ruta = if ($Crear) { 'signup' } else { 'token?grant_type=password' }
  try { $r = Invoke-RestMethod "$nubeUrl/auth/v1/$ruta" -Method Post -Headers @{ apikey = $nubeClave } -ContentType 'application/json' -Body (@{ email = $correo; password = $pw } | ConvertTo-Json) -TimeoutSec 30 }
  catch { throw "No se ha podido entrar: $(ErrorWeb $_)" }
  finally { $pw = $null }
  $r | Add-Member -NotePropertyName correo -NotePropertyValue $correo -Force
  $r
}
function GuardarTokens($s, $r) {
  $s.refresh = Cifrar $r.refresh_token
  $s.acceso = Cifrar $r.access_token
  $s.caduca = (Get-Date).AddSeconds([int]$r.expires_in - 120).ToString('o')
  GuardarSesion $s
  $script:tokenCache = @{ token = $r.access_token; caduca = [datetime]$s.caduca }
}
# Token para hablar con Supabase: el de la sesion guardada, renovado cuando caduca
function TokenNube {
  if ($script:tokenFijo) { return $script:tokenFijo }
  if ($script:tokenCache -and $script:tokenCache.caduca -gt (Get-Date)) { return $script:tokenCache.token }
  $s = LeerSesion
  if (-not $s -or -not $s.refresh) { throw 'Este PC no esta conectado a la nube. Ejecuta backend\conectar.ps1' }
  if ($s.acceso -and $s.caduca -and [datetime]$s.caduca -gt (Get-Date)) {
    $script:tokenCache = @{ token = (Descifrar $s.acceso); caduca = [datetime]$s.caduca }; return $script:tokenCache.token
  }
  try { $r = Invoke-RestMethod "$nubeUrl/auth/v1/token?grant_type=refresh_token" -Method Post -Headers @{ apikey = $nubeClave } -ContentType 'application/json' -Body (@{ refresh_token = (Descifrar $s.refresh) } | ConvertTo-Json) -TimeoutSec 20 }
  catch {
    $m = ErrorWeb $_
    if ($m -match 'refresh_token|invalid|not found|revoked|already used') { throw "La sesion de la nube ha caducado: vuelve a conectar con backend\conectar.ps1 ($m)" }
    throw "No se puede renovar la sesion de la nube: $m"
  }
  GuardarTokens $s $r
  $r.access_token
}
# Llamada a Supabase. $ruta empieza por rest/v1/..., storage/v1/... o auth/v1/...
function Nube([string]$metodo, [string]$ruta, $cuerpo = $null, [string]$prefer = 'return=minimal', [int]$espera = 30) {
  $p = @{ Uri = "$nubeUrl/$ruta"; Method = $metodo; UseBasicParsing = $true; ContentType = 'application/json; charset=utf-8'; TimeoutSec = $espera
    Headers = @{ apikey = $nubeClave; Authorization = "Bearer $(TokenNube)"; Prefer = $prefer } }
  if ($null -ne $cuerpo) {
    $json = if ($cuerpo -is [string]) { $cuerpo } else { ConvertTo-Json -InputObject $cuerpo -Depth 25 -Compress }
    $p.Body = $utf8.GetBytes($json)
  }
  try { $r = Invoke-WebRequest @p } catch { throw "Supabase ($metodo $($ruta -replace '\?.*$', '')): $(ErrorWeb $_)" }
  $txt = $utf8.GetString($r.RawContentStream.ToArray())
  if ($txt.Trim()) { return ($txt | ConvertFrom-Json) }
}