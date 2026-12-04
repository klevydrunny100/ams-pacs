$Host.UI.RawUI.WindowTitle = "AMS - procura Orthanc"
Write-Host ""
Write-Host "A procura comecou. Espera..."
Write-Host ""

$out = Join-Path $PSScriptRoot "RESULTADO-CONFIG.txt"
$lines = @()
$lines += "RESULTADO"
$lines += "Data: $(Get-Date)"
$lines += ""

Write-Host "A procurar Orthanc.exe..."
Get-ChildItem -Path "C:\Users\LENOVO" -Filter "Orthanc.exe" -Recurse -ErrorAction SilentlyContinue |
  ForEach-Object { $lines += ("EXE: " + $_.FullName) }

$lines += ""
Write-Host "A procurar .json de config..."
Get-ChildItem -Path "C:\Users\LENOVO" -Filter "*.json" -Recurse -ErrorAction SilentlyContinue |
  ForEach-Object {
    try {
      $c = Get-Content -LiteralPath $_.FullName -Raw -ErrorAction Stop
      if ($c -match "HttpPort|DicomPort|Plugins|ServeFolders") {
        $lines += ""
        $lines += ("FICHEIRO: " + $_.FullName)
        $lines += ("PASTA:    " + $_.DirectoryName)
      }
    } catch {}
  }

$lines += ""
$lines += "FIM"
$lines | Set-Content -Path $out -Encoding UTF8
Write-Host ""
Write-Host "Guardei em:"
Write-Host $out
Write-Host ""
notepad $out
Write-Host "Carrega Enter para fechar..."
Read-Host
