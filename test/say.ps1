# Makes test speech with the voices built into Windows. Plays nothing aloud.
param([string]$List, [string]$Out)
Add-Type -AssemblyName System.Speech
$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 16000, 'Sixteen', 'Mono'
foreach ($v in 'David', 'Zira') {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.SelectVoice("Microsoft $v Desktop")
  $n = 0
  foreach ($line in Get-Content $List) { $s.SetOutputToWaveFile((Join-Path $Out ("{0}-{1:00}.wav" -f $v, $n)), $f); $s.Speak($line); $n++ }
  $s.Dispose()
}
