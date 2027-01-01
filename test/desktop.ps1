# Draws two pictures of a made-up desktop: before and after Save is pressed.
param([string]$Out)
Add-Type -AssemblyName System.Drawing
foreach ($after in 0, 1) {
  $b = New-Object System.Drawing.Bitmap 1280, 720; $g = [System.Drawing.Graphics]::FromImage($b); $g.TextRenderingHint = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::SteelBlue); $f = New-Object System.Drawing.Font 'Segoe UI', 14
  $g.FillRectangle([System.Drawing.Brushes]::White, 200, 100, 800, 450); $g.FillRectangle([System.Drawing.Brushes]::LightGray, 200, 100, 800, 36)
  $g.DrawString('Shopping list - Editor', $f, [System.Drawing.Brushes]::Black, 210, 104)
  $n = 0; foreach ($t in 'Open', 'Save', 'Print') { $g.FillRectangle([System.Drawing.Brushes]::Gainsboro, 220 + $n * 110, 150, 100, 34); $g.DrawString($t, $f, [System.Drawing.Brushes]::Black, 240 + $n * 110, 154); $n++ }
  $g.DrawString("Milk`nEggs`nBread", $f, [System.Drawing.Brushes]::Black, 230, 210)
  if ($after) { $g.DrawString('All changes saved', $f, [System.Drawing.Brushes]::Green, 220, 510) } else { $g.DrawString('Unsaved changes', $f, [System.Drawing.Brushes]::Red, 220, 510) }
  $b.Save((Join-Path $Out "desk$after.jpg"), [System.Drawing.Imaging.ImageFormat]::Jpeg); $b.Dispose()
}
