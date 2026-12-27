# Compose the 18 storage item icons x 4 vertical-axis (yaw) orientations into
# storage_atlas_icons_01.png.
# Layout matches StorageStage.loadIconAtlas(): 72 cells in a 9-column x 8-row grid,
# 160x160 cells => 1440x1280 RGBA atlas. Frame index = keyIndex * 4 + rotIndex, where
# keys are in the same order as SPRITE_GLYPH in theme.ts and rotIndex 0..3 = 0/90/180/270 deg
# yaw rotations of the 3D prop around its own vertical centre axis.
# Usage (PowerShell): powershell -ExecutionPolicy Bypass -File scripts/build-storage-icon-atlas.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$keys = @('camera','cup','book','shoe','towel','earphone','sunglasses','hairdryer','bottle','charger','socks','umbrella','hat','scarf','razor','brush','wallet','snack')
$rotations = 4
$cell = 160
$cols = 9
$rows = 8
$width = 1440
$height = 1280

$atlas = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($atlas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

$attr = New-Object System.Drawing.Imaging.ImageAttributes
$attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)

for ($k = 0; $k -lt $keys.Count; $k++) {
  $key = $keys[$k]
  for ($r = 0; $r -lt $rotations; $r++) {
    $source = Join-Path $root "art-source/renders/storage/icons/storage_icon_${key}_r${r}@2x.png"
    if (-not (Test-Path $source)) { throw "Missing icon source: $source" }
    $image = [System.Drawing.Image]::FromFile($source)
    $index = $k * $rotations + $r
    $col = $index % $cols
    $row = [Math]::Floor($index / $cols)
    $content = $cell - 10
    $scale = [Math]::Min($content / $image.Width, $content / $image.Height)
    $drawW = [int][Math]::Round($image.Width * $scale)
    $drawH = [int][Math]::Round($image.Height * $scale)
    $dx = $col * $cell + [Math]::Round(($cell - $drawW) / 2) - 2
    $dy = $row * $cell + [Math]::Round(($cell - $drawH) / 2) - 2
    $dest = New-Object System.Drawing.Rectangle($dx, $dy, $drawW, $drawH)
    $graphics.DrawImage($image, $dest, 0, 0, $image.Width, $image.Height, [System.Drawing.GraphicsUnit]::Pixel, $attr)
    $image.Dispose()
  }
}

$output = Join-Path $root 'prototypes/storage/assets/resources/art/atlases/storage_atlas_icons_01.png'
$atlas.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$atlas.Dispose()
$attr.Dispose()
$info = Get-Item $output
Write-Output "[icon-atlas] $output ($($info.Length) bytes)"
