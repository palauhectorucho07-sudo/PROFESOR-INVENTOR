# Recorta de cada hoja (pag_NN.png) solo la zona del cajetin y la lista de piezas, para catalogar un proyecto nuevo
# leyendo imagenes pequenas en vez de hojas enteras (gasta muchos menos tokens). Solo hace falta UNA vez por proyecto.
# Uso: powershell -ExecutionPolicy Bypass -File recortar_cajetin.ps1 -Dir <carpeta con pag_NN.png> -Out <carpeta> [-Ancho 0.38] [-Alto 0.45] [-Girar]
#   -Ancho / -Alto: fraccion de la hoja que se recorta desde la esquina de arriba a la derecha (subelos si la lista de piezas sale cortada).
#   -Girar: gira 90 grados el recorte (planos dibujados en apaisado dentro de una pagina vertical, como los de papacad).
# Ademas junta los recortes de 4 en 4 en mosaicos (mosaico_NN.png): leer un mosaico = leer 4 cajetines de una vez.
param([Parameter(Mandatory=$true)][string]$Dir, [Parameter(Mandatory=$true)][string]$Out, [double]$Ancho = 0.38, [double]$Alto = 0.45, [switch]$Girar, [int]$MaxLado = 1100)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$hojas = @(Get-ChildItem -LiteralPath $Dir -Filter 'pag_*.png' | Sort-Object Name)
if (-not $hojas.Count) { throw "No hay pag_NN.png en $Dir" }
$rec = @()
foreach ($h in $hojas) {
  $img = [Drawing.Image]::FromFile($h.FullName)
  try {
    $anchoPx = $img.Width; $altoHoja = $img.Height; $x = [int]($anchoPx * (1 - $Ancho)); $altoPx = [int]($altoHoja * $Alto)
    $rect = New-Object Drawing.Rectangle $x, 0, ($anchoPx - $x), $altoPx
    $bmp = New-Object Drawing.Bitmap $rect.Width, $rect.Height
    $g = [Drawing.Graphics]::FromImage($bmp); $g.DrawImage($img, (New-Object Drawing.Rectangle 0, 0, $rect.Width, $rect.Height), $rect, [Drawing.GraphicsUnit]::Pixel); $g.Dispose()
  } finally { $img.Dispose() }
  if ($Girar) { $bmp.RotateFlip([Drawing.RotateFlipType]::Rotate90FlipNone) }
  $f = [Math]::Min(1.0, $MaxLado / [Math]::Max($bmp.Width, $bmp.Height))
  if ($f -lt 1) { $b2 = New-Object Drawing.Bitmap $bmp, ([int]($bmp.Width * $f)), ([int]($bmp.Height * $f)); $bmp.Dispose(); $bmp = $b2 }
  $dest = Join-Path $Out ('caj_' + ($h.BaseName -replace '^pag_', '') + '.png'); $bmp.Save($dest); $bmp.Dispose(); $rec += $dest
}
# mosaicos de 4 recortes, uno debajo de otro, con el numero de pagina en rojo
for ($k = 0; $k -lt $rec.Count; $k += 4) {
  $grupo = @($rec[$k..([Math]::Min($k + 3, $rec.Count - 1))]); $ims = @($grupo | ForEach-Object { [Drawing.Image]::FromFile($_) })
  try {
    $mosW = [int](($ims | ForEach-Object { $_.Width } | Measure-Object -Maximum).Maximum); $mosH = [int](($ims | ForEach-Object { $_.Height + 28 } | Measure-Object -Sum).Sum)
    $m = New-Object Drawing.Bitmap $mosW, $mosH; $g = [Drawing.Graphics]::FromImage($m); $g.Clear([Drawing.Color]::White)
    $fuente = New-Object Drawing.Font 'Arial', 16, ([Drawing.FontStyle]::Bold); $y = 0
    for ($i = 0; $i -lt $ims.Count; $i++) { $n = [IO.Path]::GetFileNameWithoutExtension($grupo[$i]) -replace '^caj_', ''
      $g.DrawString("PAGINA $n", $fuente, [Drawing.Brushes]::Red, 4, $y); $g.DrawImage($ims[$i], 0, $y + 28, $ims[$i].Width, $ims[$i].Height); $y += $ims[$i].Height + 28 }
    $g.Dispose(); $mf = Join-Path $Out ('mosaico_{0:D2}.png' -f ($k / 4 + 1)); $m.Save($mf); $m.Dispose(); $mf
  } finally { $ims | ForEach-Object { $_.Dispose() } }
}
