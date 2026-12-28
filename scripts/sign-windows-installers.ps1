param([switch]$VerifyOnly)

# Credentials are supplied through environment variables only.
if ($VerifyOnly) {
  $ErrorActionPreference = 'Stop'
  if (-not $env:SIGNER_THUMBPRINT) { throw 'The signing step did not report a signer.' }
  $bundle = Join-Path $env:GITHUB_WORKSPACE 'apps/desktop/src-tauri/target/release/bundle'
  $installers = @(
    Get-ChildItem -LiteralPath (Join-Path $bundle 'nsis') -Filter '*.exe' -File
    Get-ChildItem -LiteralPath (Join-Path $bundle 'msi') -Filter '*.msi' -File
  )
  if ($installers.Count -lt 2) { throw 'Signed installers are missing.' }
  foreach ($installer in $installers) {
    $hash = (Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $expected = "$hash  $($installer.Name)`n"
    if ([IO.File]::ReadAllText(($installer.FullName + '.sha256')) -cne $expected) {
      throw 'An installer checksum did not match.'
    }
    $signature = Get-AuthenticodeSignature -LiteralPath $installer.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $env:SIGNER_THUMBPRINT) {
      throw 'An installer signature did not match the signing certificate.'
    }
  }
  return
}

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($env:SIGNING_CERT_BASE64) -or
    [string]::IsNullOrEmpty($env:SIGNING_CERT_PASSWORD)) {
  throw 'Signing requires both Windows certificate repository secrets.'
}
$timestamp = $null
if (-not [Uri]::TryCreate($env:TIMESTAMP_URL, [UriKind]::Absolute, [ref]$timestamp) -or
    $timestamp.Scheme -notin @('http', 'https') -or $timestamp.UserInfo -or
    $timestamp.Query -or $timestamp.Fragment) {
  throw 'Set WINDOWS_SIGNING_TIMESTAMP_URL to a timestamp service URL without credentials, query or fragment.'
}

$tool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if ($tool) { $signTool = $tool.Source }
else {
  $kit = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
  $signTool = Get-ChildItem -LiteralPath $kit -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'x64/signtool.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
}
if (-not $signTool) { throw 'Windows SDK SignTool is unavailable on this runner.' }

$bundle = Join-Path $env:GITHUB_WORKSPACE 'apps/desktop/src-tauri/target/release/bundle'
$installers = @(
  Get-ChildItem -LiteralPath (Join-Path $bundle 'nsis') -Filter '*.exe' -File
  Get-ChildItem -LiteralPath (Join-Path $bundle 'msi') -Filter '*.msi' -File
)
if (-not ($installers | Where-Object Extension -eq '.exe') -or
    -not ($installers | Where-Object Extension -eq '.msi')) {
  throw 'Both NSIS and MSI installers are required.'
}

$pfx = Join-Path $env:RUNNER_TEMP ("watch-signing-" + [guid]::NewGuid().ToString('N') + '.pfx')
$existing = @{}
Get-ChildItem Cert:\CurrentUser\My | ForEach-Object { $existing[$_.Thumbprint] = $true }
$certificates = [System.Security.Cryptography.X509Certificates.X509Certificate2Collection]::new()
$cleanupThumbprints = @()
$bytes = $null
$password = $null
try {
  $bytes = [Convert]::FromBase64String($env:SIGNING_CERT_BASE64)
  $password = ConvertTo-SecureString $env:SIGNING_CERT_PASSWORD -AsPlainText -Force
  Remove-Item Env:SIGNING_CERT_BASE64, Env:SIGNING_CERT_PASSWORD
  $cleanupThumbprints = @($certificates | ForEach-Object Thumbprint | Where-Object { -not $existing.ContainsKey($_) })
  [IO.File]::WriteAllBytes($pfx, $bytes)
  [Array]::Clear($bytes, 0, $bytes.Length)
  $null = Import-PfxCertificate -FilePath $pfx -CertStoreLocation Cert:\CurrentUser\My -Password $password
  foreach ($installer in $installers) {
    & $signTool sign /sha1 $thumbprint /s My /fd SHA256 /tr $timestamp.AbsoluteUri /td SHA256 $installer.FullName
    if ($LASTEXITCODE -ne 0) { throw 'SignTool failed to sign or timestamp an installer.' }
    & $signTool verify /pa /all /tw $installer.FullName
    if ($LASTEXITCODE -ne 0) { throw 'Authenticode signature or timestamp verification failed.' }
    $signature = Get-AuthenticodeSignature -LiteralPath $installer.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $thumbprint) {
      throw 'The installer signature does not match the configured signing certificate.'
    }
    $hash = (Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText(($installer.FullName + '.sha256'), "$hash  $($installer.Name)`n", [Text.Encoding]::ASCII)
  }
  "thumbprint=$thumbprint" >> $env:GITHUB_OUTPUT
}
catch {
  # Do not print exception details that could contain signing inputs.
  throw 'Windows signing failed. Check the certificate, password, timestamp service and trust configuration.'
}
finally {
  $cleanupFailed = $false
  try {
    foreach ($thumbprint in $cleanupThumbprints) {
      try {
        $entry = "Cert:\CurrentUser\My\$thumbprint"
        if (Test-Path -LiteralPath $entry) {
          $certificate = Get-Item -LiteralPath $entry
          if ($certificate.HasPrivateKey) { Remove-Item -LiteralPath $entry -DeleteKey -Force }
          else { Remove-Item -LiteralPath $entry -Force }
        }
      }
      catch {
        $cleanupFailed = $true
      }
    }
  }
  finally {
    foreach ($certificate in $certificates) { $certificate.Dispose() }
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    if ($password) { $password.Dispose() }
    if (Test-Path -LiteralPath $pfx) { Remove-Item -LiteralPath $pfx -Force }
  }
  if ($cleanupFailed) { throw 'The temporary signing certificate could not be removed.' }
}
