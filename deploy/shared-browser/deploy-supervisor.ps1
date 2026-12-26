param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*$')]
  [string]$Target,
  [string]$IdentityFile,
  [switch]$UseSudo
)

$ErrorActionPreference = 'Stop'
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

  $sourceChanges = git status --porcelain -- apps/shared-browser-supervisor/src apps/shared-browser-supervisor/tsconfig.json packages/contracts
  if ($LASTEXITCODE -ne 0 -or $sourceChanges) { throw 'Commit supervisor and contract source changes before deployment.' }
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
    [System.IO.File]::WriteAllText((Join-Path $buildDir 'package.json'), '{"type":"module"}', [System.Text.UTF8Encoding]::new($false))
    & tar -czf $archive -C $buildDir .
    if ($LASTEXITCODE -ne 0) { throw 'Release archive creation failed.' }
    $checksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    $remoteScript = Join-Path $buildDir 'stage-supervisor.sh'
    $scriptText = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'stage-supervisor.sh')).Replace([string][char]13, '')
    [System.IO.File]::WriteAllText($remoteScript, $scriptText, [System.Text.UTF8Encoding]::new($false))

    $remoteDir = (& ssh @sshOptions $Target 'mktemp -d /tmp/watch-sb-deploy.XXXXXXXX').Trim()
    if ($LASTEXITCODE -ne 0 -or $remoteDir -notmatch '^/tmp/watch-sb-deploy\.[A-Za-z0-9]+$') {
      $remoteDir = $null
      throw 'Could not create a private remote staging directory.'
    }
    & scp @sshOptions $archive "${Target}:$remoteDir/release.tar.gz"
    if ($LASTEXITCODE -ne 0) { throw 'Release upload failed.' }
    & scp @sshOptions $remoteScript "${Target}:$remoteDir/stage-supervisor.sh"
    if ($LASTEXITCODE -ne 0) { throw 'Deployment script upload failed.' }
    & ssh @sshOptions $Target "${privilege}bash '$remoteDir/stage-supervisor.sh' '$remoteDir/release.tar.gz' '$checksum'"
    if ($LASTEXITCODE -ne 0) { throw 'Remote deployment failed. Review the supervisor service and rollback state.' }
    Write-Output "Supervisor release $commit deployed. Continue with the staging smoke checks in VPS_RECOVERY.md."
  } finally {
    if ($remoteDir) {
      & ssh @sshOptions $Target "rm -f -- '$remoteDir/release.tar.gz' '$remoteDir/stage-supervisor.sh'; rmdir -- '$remoteDir'" | Out-Null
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
