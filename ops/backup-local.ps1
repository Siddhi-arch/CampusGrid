# Run with PowerShell 7 while the embedded development cluster is stopped.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$data = Join-Path $root '.local/dev/data'
if (!(Test-Path -LiteralPath "$data/PG_VERSION") -or (Test-Path -LiteralPath "$data/postmaster.pid")) {
  throw 'Stop the local development database before taking a snapshot.'
}
$folder = Join-Path $root '.local/backups'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$dest = Join-Path $folder ("dev-" + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') + '.zip.dpapi')
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$stream = [System.IO.MemoryStream]::new()
try {
  [System.IO.Compression.ZipFile]::CreateFromDirectory($data, $stream)
  $stream.Position = 0
  $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Update, $true)
  try {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $root '.local/dev/secret'),'local-connection-secret') | Out-Null
  } finally { $archive.Dispose() }
  $bytes = $stream.ToArray()
  $encrypted = [System.Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope)
  [System.IO.File]::WriteAllBytes($dest,$encrypted)
  $plain = [System.Security.Cryptography.ProtectedData]::Unprotect([System.IO.File]::ReadAllBytes($dest),$null,$scope)
  $check = [System.IO.Compression.ZipArchive]::new([System.IO.MemoryStream]::new($plain))
  try {
    if (!$check.GetEntry('PG_VERSION') -or !$check.GetEntry('local-connection-secret') -or !$check.GetEntry('global/pg_control')) {throw 'Missing cluster files'}
    foreach ($entry in $check.Entries) {
      $item=$entry.Open()
      try {$item.CopyTo([System.IO.Stream]::Null)} finally {$item.Dispose()}
    }
    Write-Output "Validated $($check.Entries.Count) archived entries in $dest"
  } finally { $check.Dispose() }
} finally { $stream.Dispose() }
