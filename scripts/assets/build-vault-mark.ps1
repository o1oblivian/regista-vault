Add-Type -AssemblyName System.Drawing

# The empty photo frame on Add item, Step 1 shows the Regista Vault shield. The app icon is the shield on a
# black square, which on a light page is a dark box. This writes the same shield with the black taken out:
# only the gold (the outlines, padlock and lettering) is kept, on a clear background, so it sits cleanly on
# any surface. The shield's dark fill and the black field are the only parts left out.
#
# Gold is told apart from the black and charcoal by colour, not brightness: the gold is far redder than it is
# blue, while the black field and the charcoal fill are neutral grey. That also gives the soft edges of the
# thin lines a matching soft transparency.
$root = Join-Path $PSScriptRoot '..\..\assets'
$src = [System.Drawing.Bitmap]::FromFile((Join-Path $root 'icon.png'))

Add-Type -TypeDefinition @"
public static class VaultMarkMask {
  static byte Clamp(double v) { return (byte)(v < 0 ? 0 : v > 255 ? 255 : v + 0.5); }

  // Pixels are BGRA. The grey the gold was drawn over is about 20, which is taken back out of the colour
  // so the soft edges are gold with some transparency, not gold with a dark fringe.
  public static void Extract(byte[] px) {
    for (int i = 0; i + 3 < px.Length; i += 4) {
      double b = px[i], g = px[i + 1], r = px[i + 2];
      double alpha = ((r - b) - 10.0) / 90.0;
      if (alpha < 0.04) { px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = 0; continue; }
      if (alpha > 1) alpha = 1;
      double grey = (1.0 - alpha) * 20.0;
      px[i] = Clamp((b - grey) / alpha);
      px[i + 1] = Clamp((g - grey) / alpha);
      px[i + 2] = Clamp((r - grey) / alpha);
      px[i + 3] = Clamp(alpha * 255.0);
    }
  }

  // The light-page version. Pale gold lines wash out on white, so the gold is taken down to a deeper
  // champagne and the soft edges of the thin lines are firmed up, which keeps the shield crisp and legible.
  public static void Deepen(byte[] px) {
    for (int i = 0; i + 3 < px.Length; i += 4) {
      if (px[i + 3] == 0) continue;
      double alpha = px[i + 3] / 255.0;
      px[i] = Clamp(px[i] * 0.5);
      px[i + 1] = Clamp(px[i + 1] * 0.6);
      px[i + 2] = Clamp(px[i + 2] * 0.72);
      px[i + 3] = Clamp(System.Math.Pow(alpha, 0.55) * 255.0);
    }
  }
}
"@

$w = $src.Width
$h = $src.Height
$out = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($out)
$g.DrawImage($src, 0, 0, $w, $h)
$g.Dispose()

$rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
$data = $out.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadWrite, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes = New-Object byte[] ($data.Stride * $h)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
[VaultMarkMask]::Extract($bytes)
[System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $data.Scan0, $bytes.Length)
$out.UnlockBits($data)

$out.Save((Join-Path $root 'vault-mark.png'), [System.Drawing.Imaging.ImageFormat]::Png)

# The same shield in a deeper gold for light pages.
$data = $out.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadWrite, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
[VaultMarkMask]::Deepen($bytes)
[System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $data.Scan0, $bytes.Length)
$out.UnlockBits($data)
$out.Save((Join-Path $root 'vault-mark-light.png'), [System.Drawing.Imaging.ImageFormat]::Png)

$src.Dispose(); $out.Dispose()
'wrote vault-mark.png and vault-mark-light.png'
