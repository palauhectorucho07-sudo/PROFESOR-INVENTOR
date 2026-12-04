# INSTALAR la skill profesor-inventor en ESTE ordenador (Claude Code). Se puede repetir para actualizar: no borra nada de lo aprendido.
# Uso: clic derecho -> "Ejecutar con PowerShell", o:  powershell -ExecutionPolicy Bypass -File INSTALAR.ps1
# Requisitos: Claude Code y Autodesk Inventor instalados. Lo aprendido (proyectos, rubricas, errores, correcciones) vive en la carpeta de datos (Documentos\PROFESOR INVENTOR).
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$cl = Join-Path $env:USERPROFILE '.claude'
$sk = Join-Path $cl 'skills\profesor-inventor'
$ag = Join-Path $cl 'agents'
foreach ($d in (Join-Path $cl 'skills'), $ag) { if (-not (Test-Path -LiteralPath $d)) { New-Item -ItemType Directory -Force $d | Out-Null } }
$mismo = ([IO.Path]::GetFullPath($aqui).TrimEnd('\') -ieq [IO.Path]::GetFullPath($sk).TrimEnd('\'))
$enlace = $false; if (Test-Path -LiteralPath $sk) { $enlace = [bool]((Get-Item -LiteralPath $sk).LinkType) }
if ($mismo -or $enlace) { "La skill ya esta en su sitio ($sk)." }
else {
  if (-not (Test-Path -LiteralPath $sk)) { New-Item -ItemType Directory -Force $sk | Out-Null }
  Copy-Item -Path (Join-Path $aqui '*') -Destination $sk -Recurse -Force
  "Skill copiada en: $sk"
}
Copy-Item -LiteralPath (Join-Path $aqui 'agente\profesor-inventor.md') (Join-Path $ag 'profesor-inventor.md') -Force
"Agente copiado en: $(Join-Path $ag 'profesor-inventor.md')"
$datos = & (Join-Path $aqui 'scripts\datos.ps1')
"Carpeta de datos (lo aprendido y las correcciones): $datos"
""
"Listo. Abre Claude Code y escribe:  /profesor-inventor <carpeta o .zip del alumno>"
"La primera vez de cada proyecto te pedira la rubrica, los planos y el modelo de referencia; despues ya los recuerda."
