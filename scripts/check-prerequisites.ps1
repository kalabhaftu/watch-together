<#
.SYNOPSIS
  Reports tools needed for development on Windows without installing anything.
.DESCRIPTION
  Exits nonzero when a tool needed for the current repository checks is absent.
  Other tools are reported as future milestone requirements, not as proof that
  their SDKs, native dependencies, or services are correctly configured.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$missingRequired = $false

function Show-Tool {
  param(
    [string] $Name,
    [bool] $Required,
    [string] $Purpose
  )
  $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command) {
    Write-Host "[found]   $Name - $($command.Source) ($Purpose)"
  } elseif ($Required) {
    Write-Host "[missing] $Name - required for current checks ($Purpose)"
    $script:missingRequired = $true
  } else {
    Write-Host "[missing] $Name - needed for a later milestone ($Purpose)"
  }
}

Show-Tool 'git' $true 'version control'
Show-Tool 'node' $true 'workspace scripts'
Show-Tool 'pnpm' $true 'workspace package management'
Show-Tool 'docker' $false 'local PostgreSQL and Redis via Compose'
Show-Tool 'rustc' $false 'Tauri desktop builds'
Show-Tool 'cargo' $false 'Tauri desktop builds'
Show-Tool 'flutter' $false 'Android client'
Show-Tool 'dart' $false 'Android client'
Show-Tool 'java' $false 'Android build tooling'
Show-Tool 'adb' $false 'Android device testing'

Write-Host 'Presence does not verify versions, SDK configuration, Docker readiness, or native build prerequisites.'
if ($missingRequired) { exit 1 }
