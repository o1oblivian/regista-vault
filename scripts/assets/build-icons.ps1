# Builds the splash, launcher icons and favicon in assets/ from one piece of source artwork.
# Run from anywhere: powershell -File scripts/assets/build-icons.ps1 -SourceImage <path to the artwork>
param([Parameter(Mandatory = $true)][string]$SourceImage)

Add-Type -AssemblyName System.Drawing

$root = Join-Path $PSScriptRoot '..\..\assets'
$src = [System.Drawing.Bitmap]::FromFile((Resolve-Path $SourceImage).Path)

function Save-Png([System.Drawing.Image]$image, [string]$path) {
  $image.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

# Splash keeps the full artwork. The launcher icons do not: the shield is drawn
# smaller and centred so it sits inside the tile, with black around it, instead of
# filling the square the way it did on the home screen.
$splash = New-Object System.Drawing.Bitmap 1024, 1024
$gs = [System.Drawing.Graphics]::FromImage($splash)
$gs.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gs.Clear([System.Drawing.Color]::Black)
$gs.DrawImage($src, 0, 0, 1024, 1024)
$gs.Dispose()
Save-Png $splash (Join-Path $root 'splash.png')
$splash.Dispose()

# Find the shield so the adaptive icon keeps it inside the circle mask.
$minX = $src.Width; $minY = $src.Height; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $src.Height; $y += 2) {
  for ($x = 0; $x -lt $src.Width; $x += 2) {
    $c = $src.GetPixel($x, $y)
    if ($c.R -gt 16 -or $c.G -gt 14 -or $c.B -gt 12) {
      if ($x -lt $minX) { $minX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
$crop = New-Object System.Drawing.Rectangle $minX, $minY, ($maxX - $minX), ($maxY - $minY)
"shield bounds $($crop.X),$($crop.Y) $($crop.Width)x$($crop.Height)"

# Apple shows the whole picture. Android shows only the middle, so the same
# shield has to be drawn larger on the Apple icon to match the home screen.
$appleTarget = 630
$androidTarget = 420

function Measure-Mark([int]$target) {
  $scale = [Math]::Min($target / $crop.Width, $target / $crop.Height)
  $dw = [int]($crop.Width * $scale)
  $dh = [int]($crop.Height * $scale)
  return @{
    W = $dw
    H = $dh
    X = [int]((1024 - $dw) / 2)
    Y = [int]((1024 - $dh) / 2)
  }
}

$apple = Measure-Mark $appleTarget
$android = Measure-Mark $androidTarget
"apple shield $($apple.W)x$($apple.H) at $($apple.X),$($apple.Y); android shield $($android.W)x$($android.H)"

$icon = New-Object System.Drawing.Bitmap 1024, 1024
$g = [System.Drawing.Graphics]::FromImage($icon)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear([System.Drawing.Color]::Black)
$iconDest = New-Object System.Drawing.Rectangle $apple.X, $apple.Y, $apple.W, $apple.H
$g.DrawImage($src, $iconDest, $crop, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
Save-Png $icon (Join-Path $root 'icon.png')
Save-Png $icon 'C:\dev\second-app\assets\images\icon.png'

$fg = New-Object System.Drawing.Bitmap 1024, 1024, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gf = [System.Drawing.Graphics]::FromImage($fg)
$gf.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gf.Clear([System.Drawing.Color]::Transparent)
$dest = New-Object System.Drawing.Rectangle $android.X, $android.Y, $android.W, $android.H
$gf.DrawImage($src, $dest, $crop, [System.Drawing.GraphicsUnit]::Pixel)
$gf.Dispose()
Save-Png $fg (Join-Path $root 'adaptive-icon.png')

$bg = New-Object System.Drawing.Bitmap 1024, 1024
$gb = [System.Drawing.Graphics]::FromImage($bg)
$gb.Clear([System.Drawing.Color]::Black)
$gb.Dispose()
Save-Png $bg (Join-Path $root 'android-icon-background.png')

# Themed icon: the gold mark in white, the black field clear.
$mono = New-Object System.Drawing.Bitmap 1024, 1024, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
for ($y = 0; $y -lt 1024; $y++) {
  for ($x = 0; $x -lt 1024; $x++) {
    $c = $fg.GetPixel($x, $y)
    if ($c.A -gt 0 -and $c.R -gt 100) {
      $mono.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, 255, 255, 255))
    }
  }
}
Save-Png $mono (Join-Path $root 'android-icon-monochrome.png')

$fav = New-Object System.Drawing.Bitmap 48, 48
$gfv = [System.Drawing.Graphics]::FromImage($fav)
$gfv.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gfv.DrawImage($icon, 0, 0, 48, 48)
$gfv.Dispose()
Save-Png $fav (Join-Path $root 'favicon.png')
Save-Png $fav 'C:\dev\second-app\assets\images\favicon.png'

$src.Dispose(); $icon.Dispose(); $fg.Dispose(); $bg.Dispose(); $mono.Dispose(); $fav.Dispose()
'wrote icons'
