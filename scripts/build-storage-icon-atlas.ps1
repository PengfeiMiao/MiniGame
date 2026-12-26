# Compose the 18 storage item badge icons into storage_atlas_icons_01.png.
# Layout matches StorageStage.loadIconAtlas(): 6 columns x 3 rows, 170x170 cells
# in a 1024x512 RGBA atlas, keys in the same order as SPRITE_GLYPH in theme.ts.
# Usage (PowerShell): powershell -ExecutionPolicy Bypass -File scripts/build-storage-icon-atlas.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$keys = @('camera','cup','book','shoe','towel','earphone','sunglasses','hairdryer','bottle','charger','socks','umbrella','hat','scarf','razor','brush','wallet','snack')
$cell = 170
$cols = 6
$rows = 3
$width = 1024
$height = 512

$atlas = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($atlas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

$attr = New-Object System.Drawing.Imaging.ImageAttributes
$attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)

for ($i = 0; $i -lt $keys.Count; $i++) {
  $key = $keys[$i]
  if ($key -eq 'camera') {
    $source = Join-Path $root 'art-source/renders/storage/props/storage_item_camera_se@2x.png'
  } else {
    $source = Join-Path $root "art-source/renders/storage/icons/storage_icon_${key}@2x.png"
  }
  if (-not (Test-Path $source)) { throw "Missing icon source: $source" }
  $image = [System.Drawing.Image]::FromFile($source)
  $col = $i % $cols
  $row = [Math]::Floor($i / $cols)
  $content = $cell - 12
  $scale = [Math]::Min($content / $image.Width, $content / $image.Height)
  $drawW = [int][Math]::Round($image.Width * $scale)
  $drawH = [int][Math]::Round($image.Height * $scale)
  $dx = $col * $cell + [Math]::Round(($cell - $drawW) / 2)
  $dy = $row * $cell + [Math]::Round(($cell - $drawH) / 2)
  $dest = New-Object System.Drawing.Rectangle($dx, $dy, $drawW, $drawH)
  $graphics.DrawImage($image, $dest, 0, 0, $image.Width, $image.Height, [System.Drawing.GraphicsUnit]::Pixel, $attr)
  $image.Dispose()
}

$output = Join-Path $root 'prototypes/storage/assets/resources/art/atlases/storage_atlas_icons_01.png'
$atlas.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$atlas.Dispose()
$attr.Dispose()
$info = Get-Item $output
Write-Output "[icon-atlas] $output ($($info.Length) bytes)"
