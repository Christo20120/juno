# Draws Juno's icon: a white pennant on a neutral dark tile.
Add-Type -AssemblyName System.Drawing
$b = New-Object Drawing.Bitmap 256,256
$g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'
$tile = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#1c1c21'))
$p = New-Object Drawing.Drawing2D.GraphicsPath
$p.AddArc(0,0,116,116,180,90); $p.AddArc(139,0,116,116,270,90); $p.AddArc(139,139,116,116,0,90); $p.AddArc(0,139,116,116,90,90); $p.CloseFigure()
$g.FillPath($tile, $p)
$w = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#f4f4f6'))
$g.FillPolygon($w, [Drawing.Point[]]@('88,52','212,52','180,104','212,156','88,156'))
$g.FillRectangle($w, 56, 44, 18, 168)
$out = Join-Path $PSScriptRoot '..\ui'
$b.Save("$out\icon.png")
$ms = New-Object IO.MemoryStream; $b.Save($ms, [Drawing.Imaging.ImageFormat]::Png); $png = $ms.ToArray()
$f = [IO.File]::Create("$out\icon.ico"); $x = New-Object IO.BinaryWriter $f
$x.Write([uint16]0);$x.Write([uint16]1);$x.Write([uint16]1);$x.Write([byte[]](0,0,0,0));$x.Write([uint16]1);$x.Write([uint16]32);$x.Write([uint32]$png.Length);$x.Write([uint32]22);$x.Write($png);$x.Close()
