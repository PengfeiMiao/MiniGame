param(
  [string]$FramesDir = (Join-Path $PSScriptRoot '..\..\..\art-source\renders\storage\room\p1frames'),
  [string]$OutDir = (Join-Path $PSScriptRoot '..\..\..\prototypes\storage\assets\resources\art\room'),
  [int]$FrameCount = 25,
  [int]$Quality = 24
)
# Crop the 1440x2560 transparent p1 bedroom renders to the runtime 672x760 viewport
# (2x of design crop left=24, top=280, width=672, height=760), composite on the cream
# page background and downscale 2x to 672x760 JPEG.
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File art-source/blender/storage/crop_p1_frames.ps1
Add-Type -AssemblyName System.Drawing

function Resolve-Full([string]$p) { return [System.IO.Path]::GetFullPath($p) }
$framesDirFull = Resolve-Full $FramesDir
$outDirFull = Resolve-Full $OutDir
if (-not (Test-Path $outDirFull)) { New-Item -ItemType Directory -Path $outDirFull -Force | Out-Null }

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$Quality)
$cream = [System.Drawing.Color]::FromArgb(255, 247, 236, 217)
$total = 0

for ($i = 0; $i -lt $FrameCount; $i++) {
  $nn = '{0:D2}' -f $i
  $src = Join-Path $framesDirFull "p1-$nn.png"
  if (-not (Test-Path $src)) { throw "Missing source frame: $src" }
  $img = [System.Drawing.Bitmap]::new($src)
  try {
    $outBmp = [System.Drawing.Bitmap]::new(672, 760, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($outBmp)
    try {
      $g.Clear($cream)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $srcRect = [System.Drawing.RectangleF]::new(48, 560, 1344, 1520)
      $dstRect = [System.Drawing.RectangleF]::new(0, 0, 672, 760)
      $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
    } finally { $g.Dispose() }
    $dst = Join-Path $outDirFull "room-p1-lo-$nn.jpg"
    $outBmp.Save($dst, $jpegCodec, $encParams)
    $outBmp.Dispose()
    $total += (Get-Item $dst).Length
  } finally { $img.Dispose() }
}
Write-Output "[crop-p1] frames=$FrameCount quality=$Quality total bytes=$total out=$outDirFull"
