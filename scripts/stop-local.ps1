$ErrorActionPreference = 'Stop'
$processFile = Join-Path $env:TEMP 'watch-dev-logs\processes.json'
if (-not (Test-Path -LiteralPath $processFile)) {
  Write-Host 'No tracked local launcher processes found.'
  return
}

$records = @(Get-Content -LiteralPath $processFile -Raw | ConvertFrom-Json)
foreach ($record in $records) {
  $process = Get-Process -Id $record.Id -ErrorAction SilentlyContinue
  if (-not $process) { continue }
  if ($process.StartTime.ToUniversalTime().Ticks.ToString() -ne $record.Started) {
    Write-Warning "Skipping reused PID $($record.Id)."
    continue
  }
  Write-Host "Stopping $($record.Name) (PID $($record.Id))"
  & taskkill.exe /PID $record.Id /T /F | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not stop PID $($record.Id)." }
}
Remove-Item -LiteralPath $processFile
Write-Host 'Local app processes stopped. Docker dependencies remain running.'
