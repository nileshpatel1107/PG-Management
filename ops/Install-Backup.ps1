# Configure a daily backup for the current Windows user, without storing a
# database password in Task Scheduler. Re-run after changing the DB password.
[CmdletBinding()]
param(
    [ValidateSet('Local','Neon')][string] $Source = 'Local',
    [string] $Bin = 'C:\Program Files\PostgreSQL\17\bin'
)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA "StayLedger/$Source"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
if ($Source -eq 'Local') {
    $file = Join-Path $PSScriptRoot '../Server/src/PGMS.Api/appsettings.Local.json'
    $settings = (Get-Content -LiteralPath $file -Raw | ConvertFrom-Json).ConnectionStrings.DefaultConnection
    $parts = @{}
    foreach ($kv in $settings.Split(';')) {
        if ($kv.Contains('=')) {
            $key,$value = $kv.Split('=',2)
            $parts[$key.Trim()] = $value.Trim()
        }
    }
    if ($parts.Host -ne 'localhost') { throw 'Expected a local database.' }
    $target = @{ HostName=$parts.Host; Port=$parts.Port; Database=$parts.Database; Username=$parts.Username; Password=$parts.Password }
} else {
    if ($env:PGHOST -notmatch '^[a-z0-9.-]+\.neon\.tech$' -or $env:PGHOST -match '-pooler\.') { throw 'Set the direct Neon PGHOST.' }
    $target = @{ HostName=$env:PGHOST; Port=$env:PGPORT; Database=$env:PGDATABASE; Username=$env:PGUSER; Password=$env:PGPASSWORD }
}
if (!$target.Database -or !$target.Username -or !$target.Password) { throw 'Incomplete database credentials.' }
$target.Password = ConvertTo-SecureString $target.Password -AsPlainText -Force
$target.Bin = $Bin
$target | Export-Clixml -LiteralPath "$dir/connection.xml"
Copy-Item -LiteralPath "$PSScriptRoot/Database.ps1" -Destination $dir -Force
@'
$ErrorActionPreference = 'Stop'
$target = Import-Clixml "$PSScriptRoot/connection.xml"
$env:PGHOST = $target.HostName
$env:PGPORT = $target.Port
$env:PGDATABASE = $target.Database
$env:PGUSER = $target.Username
$env:PGPASSWORD = [pscredential]::new($target.Username,$target.Password).GetNetworkCredential().Password
$archive = Join-Path $PSScriptRoot ("daily-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".dump")
& "$PSScriptRoot/Database.ps1" -Bin $target.Bin -Action Backup -Archive $archive
'@ | Set-Content -LiteralPath "$dir/Run.ps1"
& powershell.exe -NoProfile -NonInteractive -File "$dir/Run.ps1"
if ($LASTEXITCODE) { throw 'Test backup failed.' }
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-WindowStyle Hidden -NoProfile -NonInteractive -File "' + $dir + '\Run.ps1"')
$trigger = New-ScheduledTaskTrigger -Daily -At '20:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "StayLedger $Source backup" -Action $action -Trigger $trigger -Settings $settings -Description "Daily user-local PostgreSQL archive of StayLedger $Source" -Force
