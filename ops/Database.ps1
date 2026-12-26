# Use standard PGHOST, PGDATABASE, PGUSER, PGPORT and PGPASSFILE/PGPASSWORD.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Backup','Restore')][string] $Action,
    [string] $Archive,
    [string] $Bin = 'C:\Program Files\PostgreSQL\17\bin',
    [switch] $Local
)
$ErrorActionPreference = 'Stop'
if ($Local) {
    $config = Join-Path $PSScriptRoot '../Server/src/PGMS.Api/appsettings.Local.json'
    $connection = (Get-Content -LiteralPath $config -Raw | ConvertFrom-Json).ConnectionStrings.DefaultConnection
    $parts = @{}
    foreach ($pair in $connection.Split(';')) {
        if ($pair.Contains('=')) {
            $key,$value = $pair.Split('=',2)
            $parts[$key.Trim()] = $value.Trim()
        }
    }
    if ($parts.Host -ne 'localhost' -or $Action -ne 'Backup') { throw 'Local mode is only for localhost backups.' }
    $env:PGHOST = $parts.Host
    $env:PGPORT = $parts.Port
    $env:PGUSER = $parts.Username
    $env:PGPASSWORD = $parts.Password
    $env:PGDATABASE = $parts.Database
}
if (!$env:PGDATABASE -or !$env:PGUSER -or !$env:PGHOST) { throw 'Set PostgreSQL connection variables.' }
if ($env:PGHOST -notin 'localhost','127.0.0.1','::1') {
    if ($env:PGHOST -notmatch '^[a-z0-9.-]+\.neon\.tech$' -or $env:PGHOST -match '-pooler\.') {
        throw 'Use the direct Neon endpoint.'
    }
    $env:PGSSLMODE = 'verify-full'
    if (!$env:PGSSLROOTCERT) { $env:PGSSLROOTCERT = 'system' }
}
$env:PGCONNECT_TIMEOUT = '15'
if ($Action -eq 'Backup') {
    if (!$Archive) {
        $folder = Join-Path $env:LOCALAPPDATA 'StayLedger/backups'
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        $Archive = Join-Path $folder ("backup-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".dump")
    }
    if ((Test-Path -LiteralPath $Archive) -or (Test-Path -LiteralPath "$Archive.partial")) { throw 'Choose a new archive name.' }
    & "$Bin/pg_dump.exe" -w -Fc --no-owner --no-acl -f "$Archive.partial"
    if ($LASTEXITCODE) { throw 'Backup failed.' }
    & "$Bin/pg_restore.exe" --list "$Archive.partial" | Out-Null
    if ($LASTEXITCODE) { throw 'Unreadable archive.' }
    Move-Item -LiteralPath "$Archive.partial" -Destination $Archive
    Get-FileHash -Algorithm SHA256 -LiteralPath $Archive
} else {
    if (!$Archive -or !(Test-Path -LiteralPath $Archive -PathType Leaf)) { throw 'Specify a trusted PostgreSQL archive.' }
    $count = & "$Bin/psql.exe" -X -w -At -v ON_ERROR_STOP=1 -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','v','m','S','p','f')"
    if ($LASTEXITCODE -or $count -ne '0') { throw 'Restore requires an empty public schema.' }
    & "$Bin/pg_restore.exe" -w --single-transaction --no-owner --no-acl --exit-on-error -d $env:PGDATABASE $Archive
    if ($LASTEXITCODE) { throw 'Restore failed and was rolled back.' }
}
