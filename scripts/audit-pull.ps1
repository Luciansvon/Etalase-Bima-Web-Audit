[CmdletBinding()]
param(
  [string]$Project = '',

  [ValidateSet('open', 'verified', 'false_positive', 'fixed', 'all')]
  [string]$Status = 'open',

  [ValidateSet('md', 'json')]
  [string]$Format = 'md',

  [string]$BaseUrl = 'https://etalase-bima.pages.dev',

  [string]$OutDir = '.audit-inbox'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($env:AUDIT_ADMIN_PASS)) {
  throw 'Environment variable AUDIT_ADMIN_PASS is not set. Set $env:AUDIT_ADMIN_PASS before running this script.'
}

$safeProject = ''
if (-not [string]::IsNullOrWhiteSpace($Project)) {
  $safeProject = $Project.Trim().ToLowerInvariant()
  if ($safeProject -notmatch '^[a-z0-9][a-z0-9._-]{0,63}$') {
    throw "Invalid -Project slug '$Project'. Must match ^[a-z0-9][a-z0-9._-]{0,63}$."
  }
}

$trimmedBase = $BaseUrl.Trim().TrimEnd('/')
$queryParts = @(
  "format=$([System.Uri]::EscapeDataString($Format))",
  "status=$([System.Uri]::EscapeDataString($Status))"
)
if ($safeProject) {
  $queryParts += "project=$([System.Uri]::EscapeDataString($safeProject))"
}

$uri = "$trimmedBase/api/audit/export?$($queryParts -join '&')"
$headers = @{
  Authorization = "Bearer $($env:AUDIT_ADMIN_PASS.Trim())"
}

$response = Invoke-WebRequest -Uri $uri -Headers $headers -Method Get -UseBasicParsing

$rawText = ''
if ($null -ne $response.RawContentStream -and $response.RawContentStream.Length -gt 0) {
  $response.RawContentStream.Position = 0
  $reader = New-Object System.IO.StreamReader($response.RawContentStream, [System.Text.Encoding]::UTF8, $false)
  try {
    $rawText = $reader.ReadToEnd()
  } finally {
    $reader.Dispose()
  }
} else {
  $rawText = [string]$response.Content
}

$normalized = $rawText -replace "`r`n", "`n"

if (-not (Test-Path -LiteralPath $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

$resolvedDir = (Resolve-Path -LiteralPath $OutDir).Path
$slug = if ($safeProject) { $safeProject } else { 'all-projects' }
$timestamp = Get-Date -Format 'yyyyMMdd-HHmm'
$fileName = "$slug-$timestamp.$Format"
$outPath = Join-Path -Path $resolvedDir -ChildPath $fileName

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($outPath, $normalized, $utf8NoBom)

Write-Output "Saved safe audit export to: $outPath"
