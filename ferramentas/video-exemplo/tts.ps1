param($dir)
Add-Type -AssemblyName System.Speech
$r = Get-Content "$dir\roteiro.json" -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($k in $r.PSObject.Properties.Name) {
  $i = 0
  foreach ($l in $r.$k) {
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $s.SelectVoice("Microsoft Maria Desktop"); $s.Rate = 1
    $s.SetOutputToWaveFile("$dir\$k-$i.wav")
    $s.Speak($l[2]); $s.Dispose(); $i++
  }
}
