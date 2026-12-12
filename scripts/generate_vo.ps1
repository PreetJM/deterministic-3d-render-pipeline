param(
  [Parameter(Mandatory=$true)][string]$TextFile,
  [Parameter(Mandatory=$true)][string]$OutWav,
  [Parameter(Mandatory=$true)][string]$OutWordsJson,
  [int]$Rate = 1
)

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = $Rate
$synth.Volume = 100

$text = Get-Content -Raw -Encoding UTF8 $TextFile
$words = New-Object System.Collections.Generic.List[object]

$handler = {
  param($sender, $e)
  $t0 = [Math]::Round($e.AudioPosition.TotalSeconds, 3)
  $words.Add([PSCustomObject]@{
    w = $e.Text
    t0 = $t0
    t1 = $t0 + 0.28
  })
}

$synth.add_SpeakProgress($handler)
$synth.SetOutputToWaveFile($OutWav)
$synth.Speak($text)
$synth.SetOutputToNull()
$synth.Dispose()

# Compute exact t1 from next word's t0 and total wav duration
for ($i = 0; $i -lt $words.Count; $i++) {
  if ($i -lt $words.Count - 1) {
    $words[$i].t1 = $words[$i + 1].t0
  } else {
    $words[$i].t1 = [Math]::Round($words[$i].t0 + 0.45, 3)
  }
}

$words | ConvertTo-Json -Depth 3 | Set-Content -Encoding UTF8 $OutWordsJson
Write-Output "Generated VO ($($words.Count) words) -> $OutWav"
