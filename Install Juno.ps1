# Gets what Juno needs, copies it to your user folder, adds it to the Start menu, and starts it with Windows.
# -PrepareOnly stops after the downloads, so Juno can run from this folder.
param([switch]$PrepareOnly)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # The progress bar makes downloads many times slower.
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
if (-not [Environment]::Is64BitOperatingSystem) { throw 'Juno needs 64-bit Windows.' }
$temp = Join-Path $env:TEMP ('juno-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $temp | Out-Null

# Downloads one file and refuses it unless it is exactly the one expected.
function Get-Checked($url, $file, $sha) {
  & curl.exe -fL --retry 3 -sS -o $file $url
  if ($LASTEXITCODE) { throw "Could not download $url" }
  if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $sha) { throw "The download from $url was not the expected file. Nothing was installed." }
}
function Get-Model($name, $url, $sha, $files) {
  $to = Join-Path $PSScriptRoot "models\$name"
  if (-not ($files | Where-Object { -not (Test-Path (Join-Path $to $_)) })) { return }
  $zip = Join-Path $temp "$name.tar.bz2"; $out = Join-Path $temp $name
  Get-Checked $url $zip $sha
  New-Item -ItemType Directory -Force $to, $out | Out-Null
  & "$env:WINDIR\System32\tar.exe" -xf $zip -C $out --strip-components 1
  if ($LASTEXITCODE) { throw "Could not unpack $name." }
  foreach ($f in $files) { Copy-Item (Join-Path $out $f) $to -Force }
  foreach ($f in 'LICENSE', 'README.md') { if (Test-Path (Join-Path $out $f)) { Copy-Item (Join-Path $out $f) $to -Force } }
}

Push-Location $PSScriptRoot
try {
  Remove-Item env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
  $recent = $node -and ([version]((& $node -v).TrimStart('v').Split('-')[0]) -ge [version]'22.12.0')
  if (-not $recent -or -not (Test-Path (Join-Path (Split-Path $node) 'node_modules\npm\bin\npm-cli.js'))) {
    Write-Host 'Getting Node.js, for this setup only...'
    $v = 'v26.15.1'
    Get-Checked "https://nodejs.org/dist/$v/node-$v-win-x64.zip" "$temp\node.zip" 'd2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e'
    & "$env:WINDIR\System32\tar.exe" -xf "$temp\node.zip" -C $temp
    if ($LASTEXITCODE) { throw 'Could not unpack Node.js.' }
    $node = "$temp\node-$v-win-x64\node.exe"
  }
  $env:PATH = (Split-Path $node) + ';' + $env:PATH
  if (-not (Test-Path 'node_modules\electron\dist\electron.exe') -or -not (Test-Path 'node_modules\sherpa-onnx-node')) {
    Write-Host 'Getting the app parts (1 of 3)...'
    & $node (Join-Path (Split-Path $node) 'node_modules\npm\bin\npm-cli.js') ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'npm could not get the app parts.' }
    & $node node_modules\electron\install.js
    if ($LASTEXITCODE) { throw 'Could not get Electron.' }
  }
  $from = 'https://github.com/k2-fsa/sherpa-onnx/releases/download'
  Write-Host 'Getting speech recognition, 134 MB (2 of 3)...'
  Get-Model speech "$from/asr-models/sherpa-onnx-x-asr-160ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05.tar.bz2" '8a6fca056e1a342546edd78be4d50274e2c01898e7b8ae8fc336f6410319c399' @('encoder.int8.onnx', 'decoder.onnx', 'joiner.int8.onnx', 'tokens.txt')
  Write-Host "Getting Juno's voice, 350 MB (3 of 3)..."
  Get-Model voice "$from/tts-models/kokoro-multi-lang-v1_0.tar.bz2" '554078e536e7f426be00f3bda601307dbc26b3baa3607af962abe61fe167c25c' @('model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt')
  if (-not (Test-Path 'models\voice\lexicon-more.txt')) { & $node tools\make-words.js | Out-Null; if ($LASTEXITCODE) { throw 'Could not build the word list.' } }
} finally { Pop-Location; Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue }
if ($PrepareOnly) { Write-Host 'Ready.'; return }

$to = Join-Path $HOME 'Juno'
$exe = Join-Path $to 'node_modules\electron\dist\electron.exe'
if ((Test-Path $to) -and -not (Test-Path (Join-Path $to 'src\windows-entry.js'))) { throw "$to already exists and is not Juno. Nothing was changed." }
if ($PSScriptRoot.TrimEnd('\') -ne $to) { # Already in place when it was downloaded straight to that folder.
# Close only the installed copy, so its files can be replaced.
Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith("$to\", 'OrdinalIgnoreCase') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
robocopy $PSScriptRoot $to /E /MT:16 /NFL /NDL /NJH /NJS /NP /XD "$PSScriptRoot\.git" "$PSScriptRoot\test\looks" "$PSScriptRoot\test\voice" | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copying failed ($LASTEXITCODE)." }
}
Remove-Item env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$p = Start-Process $exe -ArgumentList "`"$to`"", '--install' -Wait -PassThru
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Juno.lnk'
$start = Join-Path ([Environment]::GetFolderPath('Startup')) 'Juno.lnk'
if ($p.ExitCode -or -not (Test-Path $menu) -or -not (Test-Path $start)) { throw 'The shortcuts could not be made.' }
# Explorer starts it, so it does not depend on this window.
explorer.exe $start
Write-Host "Juno is installed in $to and running, by the clock. Say Hey Juno, or press Ctrl+Space."
