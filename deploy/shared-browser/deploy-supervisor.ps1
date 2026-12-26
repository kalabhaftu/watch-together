param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*$')]
  [string]$Target,
  [string]$IdentityFile,
  [ValidatePattern('^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$')]
  [string]$WebOrigin,
  [ValidatePattern('^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$')]
  [string]$ApiOrigin,
  [switch]$UseSudo
)

$ErrorActionPreference = 'Stop'
if ([bool]$WebOrigin -ne [bool]$ApiOrigin) { throw 'Provide both WebOrigin and ApiOrigin for a smoke run.' }
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$sshOptions = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=yes')
if ($IdentityFile) {
  $sshOptions += @('-i', (Resolve-Path -LiteralPath $IdentityFile).Path, '-o', 'IdentitiesOnly=yes')
}
$privilege = if ($UseSudo) { 'sudo -n ' } else { '' }

Push-Location $repoRoot
try {
  $remoteUid = & ssh @sshOptions $Target "${privilege}id -u"
  if ($LASTEXITCODE -ne 0 -or "$remoteUid".Trim() -ne '0') { throw 'SSH authentication or remote root access failed.' }

  $sourceChanges = git status --porcelain -- apps/shared-browser-supervisor/src apps/shared-browser-supervisor/tsconfig.json apps/shared-browser-supervisor/package.json apps/shared-browser-gateway/src apps/shared-browser-gateway/tsconfig.json apps/shared-browser-gateway/package.json packages/contracts scripts/write-shared-browser-package-scopes.mjs deploy/shared-browser
  if ($LASTEXITCODE -ne 0 -or $sourceChanges) { throw 'Commit supervisor, gateway and contract source changes before deployment.' }
  $commit = (git rev-parse --short HEAD).Trim()
  $nonce = [guid]::NewGuid().ToString('N')
  $tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
  $buildDir = Join-Path $tempRoot "watch-sb-build-$commit-$nonce"
  $archive = "$buildDir.tar.gz"
  $remoteDir = $null
  try {
    New-Item -ItemType Directory -Path $buildDir | Out-Null
    & pnpm --filter @watch/shared-browser-supervisor exec tsc -p tsconfig.json --outDir $buildDir
    if ($LASTEXITCODE -ne 0) { throw 'Supervisor compilation failed.' }
    & node (Join-Path $repoRoot 'scripts/write-shared-browser-package-scopes.mjs') $buildDir
    if ($LASTEXITCODE -ne 0) { throw 'Supervisor package scope generation failed.' }
    & tar -czf $archive -C $buildDir .
    if ($LASTEXITCODE -ne 0) { throw 'Release archive creation failed.' }
    $checksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    $gatewayBuild = Join-Path $buildDir 'gateway'
    & pnpm --filter @watch/shared-browser-gateway exec tsc -p tsconfig.json --outDir $gatewayBuild
    if ($LASTEXITCODE -ne 0) { throw 'Gateway compilation failed.' }
    & node (Join-Path $repoRoot 'scripts/write-shared-browser-package-scopes.mjs') $gatewayBuild
    if ($LASTEXITCODE -ne 0) { throw 'Gateway package scope generation failed.' }
    $gatewayClient = Join-Path $gatewayBuild 'apps/shared-browser-gateway/src/neko-admin-client.js'
    $gatewayChecksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $gatewayClient).Hash.ToLowerInvariant()
    $gatewayManifest = Join-Path $buildDir 'gateway-manifest.json'
    $manifestText = & node (Join-Path $PSScriptRoot 'gateway-release-guard.cjs') manifest $gatewayBuild
    if ($LASTEXITCODE -ne 0) { throw 'Gateway release manifest generation failed.' }
    [System.IO.File]::WriteAllText($gatewayManifest, "$manifestText", [System.Text.UTF8Encoding]::new($false))
    $manifestChecksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $gatewayManifest).Hash.ToLowerInvariant()
    $remoteScript = Join-Path $buildDir 'stage-supervisor.sh'
    $scriptText = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'stage-supervisor.sh')).Replace([string][char]13, '')
    [System.IO.File]::WriteAllText($remoteScript, $scriptText, [System.Text.UTF8Encoding]::new($false))
    foreach ($name in @('stage-gateway-client.sh', 'smoke-session.sh', 'disable-staging-browser.sh')) {
      $scriptText = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot $name)).Replace([string][char]13, '')
      [System.IO.File]::WriteAllText((Join-Path $buildDir $name), $scriptText, [System.Text.UTF8Encoding]::new($false))
    }

    $remoteDir = (& ssh @sshOptions $Target 'mktemp -d /tmp/watch-sb-deploy.XXXXXXXX').Trim()
    if ($LASTEXITCODE -ne 0 -or $remoteDir -notmatch '^/tmp/watch-sb-deploy\.[A-Za-z0-9]+$') {
      $remoteDir = $null
      throw 'Could not create a private remote staging directory.'
    }
    & scp @sshOptions $archive "${Target}:$remoteDir/release.tar.gz"
    if ($LASTEXITCODE -ne 0) { throw 'Release upload failed.' }
    & scp @sshOptions $remoteScript "${Target}:$remoteDir/stage-supervisor.sh"
    if ($LASTEXITCODE -ne 0) { throw 'Deployment script upload failed.' }
    & scp @sshOptions $gatewayClient "${Target}:$remoteDir/neko-admin-client.js"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway client upload failed.' }
    & scp @sshOptions $gatewayManifest "${Target}:$remoteDir/gateway-manifest.json"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway manifest upload failed.' }
    & scp @sshOptions (Join-Path $PSScriptRoot 'gateway-release-guard.cjs') "${Target}:$remoteDir/gateway-release-guard.cjs"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway release guard upload failed.' }
    & scp @sshOptions (Join-Path $buildDir 'stage-gateway-client.sh') "${Target}:$remoteDir/stage-gateway-client.sh"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway deployment script upload failed.' }
    if ($WebOrigin) {
      & scp @sshOptions (Join-Path $buildDir 'smoke-session.sh') "${Target}:$remoteDir/smoke-session.sh"
      if ($LASTEXITCODE -ne 0) { throw 'Smoke script upload failed.' }
      & scp @sshOptions (Join-Path $buildDir 'disable-staging-browser.sh') "${Target}:$remoteDir/disable-staging-browser.sh"
      if ($LASTEXITCODE -ne 0) { throw 'Staging recovery script upload failed.' }
    }
    & ssh @sshOptions $Target "${privilege}bash '$remoteDir/stage-gateway-client.sh' '$remoteDir/neko-admin-client.js' '$gatewayChecksum' '$remoteDir/gateway-manifest.json' '$manifestChecksum' '$remoteDir/gateway-release-guard.cjs' --check-only"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway release guard failed. Rebuild and recreate the gateway image from the reviewed release before retrying.' }
    & scp @sshOptions (Join-Path $PSScriptRoot 'private-worker-smoke.py') "${Target}:$remoteDir/private-worker-smoke.py"
    if ($LASTEXITCODE -ne 0) { throw 'Private smoke script upload failed.' }
    & ssh @sshOptions $Target "${privilege}bash '$remoteDir/stage-supervisor.sh' '$remoteDir/release.tar.gz' '$checksum' '$remoteDir/private-worker-smoke.py'"
    if ($LASTEXITCODE -ne 0) { throw 'Remote deployment failed. Review the supervisor service and rollback state.' }
    & ssh @sshOptions $Target "${privilege}bash '$remoteDir/stage-gateway-client.sh' '$remoteDir/neko-admin-client.js' '$gatewayChecksum' '$remoteDir/gateway-manifest.json' '$manifestChecksum' '$remoteDir/gateway-release-guard.cjs'"
    if ($LASTEXITCODE -ne 0) { throw 'Gateway update failed. Review the gateway container and rollback state.' }
    Write-Output "Supervisor and staging gateway client from $commit deployed."
    if ($WebOrigin) {
      & ssh @sshOptions $Target "WEB_ORIGIN='$WebOrigin' API_ORIGIN='$ApiOrigin' bash '$remoteDir/smoke-session.sh'"
      if ($LASTEXITCODE -ne 0) {
        & ssh @sshOptions $Target "${privilege}bash '$remoteDir/disable-staging-browser.sh'"
        if ($LASTEXITCODE -ne 0) { throw 'Staging smoke and automatic disable failed. Disable shared browser and restart the API manually.' }
        throw 'Staging smoke failed. Shared browser was disabled and the API restarted.'
      }
    }
    Write-Output 'TURN media, isolation and extension filtering still require external verification.'
  } finally {
    if ($remoteDir) {
      & ssh @sshOptions $Target "rm -f -- '$remoteDir/release.tar.gz' '$remoteDir/stage-supervisor.sh' '$remoteDir/stage-gateway-client.sh' '$remoteDir/neko-admin-client.js' '$remoteDir/gateway-manifest.json' '$remoteDir/gateway-release-guard.cjs' '$remoteDir/smoke-session.sh' '$remoteDir/disable-staging-browser.sh' '$remoteDir/private-worker-smoke.py'; rmdir -- '$remoteDir'" | Out-Null
    }
    if (Test-Path -LiteralPath $buildDir) {
      $resolvedBuild = (Resolve-Path -LiteralPath $buildDir).Path
      $parent = [System.IO.Path]::GetDirectoryName($resolvedBuild)
      if ($parent -ne $tempRoot -or [System.IO.Path]::GetFileName($resolvedBuild) -notlike "watch-sb-build-$commit-$nonce") {
        throw 'Refusing to remove an unexpected temporary directory.'
      }
      Remove-Item -LiteralPath $resolvedBuild -Recurse -Force
    }
    if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
  }
} finally {
  Pop-Location
}
