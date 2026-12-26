# StayLedger deployment checklist

The client and API share one host. Render creates the service only after you connect the GitHub repository. The deployment configuration is in render.yaml. Keep the service offline until the database restore and checks are complete.

## Workstation

For local development use Server/src/PGMS.Api/appsettings.Local.json (ignored by Git) with ConnectionStrings.DefaultConnection and Jwt.Secret. ASPNETCORE_ENVIRONMENT=Development reads this override. A new local database also needs Bootstrap__Email and Bootstrap__Password. Use a random password of at least 16 characters and at most 72 UTF-8 bytes. Demo rooms require an explicit Seed__Demo=true in development. Use a separate test database for regression tests. The local Vite client defaults to http://localhost:5000/api. Do not set VITE_API_URL for the Docker build.

## Neon cutover

1. Use a new, empty database. Choose the direct endpoint, without -pooler, for the restore. Use PostgreSQL client tools at least as new as the server. Set PGHOST, PGPORT, PGDATABASE and PGUSER in a private PowerShell session. Use a private PGPASSFILE or a temporary PGPASSWORD for the password. The utility requires certificate verification for Neon.
2. Use the reviewed migration archive, not a full local backup. The archive is a point-in-time snapshot. If new records have been entered since preparation, reconcile them and prepare a new reviewed snapshot before switching. Keep local and production sessions separate.
3. Restore before starting the API. The utility checks for an empty public schema and restores in one transaction. It never runs a clean or overwrites an existing schema.

```powershell
.\ops\Database.ps1 -Action Restore -Archive "$env:LOCALAPPDATA\StayLedger\backups\stayledger-migration.dump"
```

4. Compare property, user, room, tenant, rent payment and complaint counts with the reviewed copy. Confirm the application administrator can sign in before sharing access. The migrated database already contains an administrator. Do not supply bootstrap settings for this migration.
5. The staged replacement logins are in the current Windows user's encrypted credential file. To copy one password privately, substitute the desired account email below. Clear the clipboard afterwards. Do not upload this XML to Render or GitHub. Store the replacement credentials in a password manager before moving to another Windows account.

```powershell
$entry = Import-Clixml "$env:LOCALAPPDATA\StayLedger\migration-logins.xml" | Where-Object UserName -eq 'admin@pgms.com'
Set-Clipboard -Value $entry.GetNetworkCredential().Password
```

## Render and GitHub

- Review Git history for exposed secrets and replace any reused database credentials. The previous JWT secret must never be reused. Keep local, CI and production credentials distinct.
- Confirm old Azure pipelines are disabled on the provider. The repository disables their YAML triggers. Run the StayLedger workflow on GitHub and verify its Linux Docker test before launch.
- Connect the master branch as a Render Blueprint from render.yaml after approval. Use the assigned hostname. Render generates Jwt__Secret. Set ConnectionStrings__DefaultConnection privately using Npgsql syntax, for example `Host=<direct-host>;Port=5432;Database=<db>;Username=<user>;Password=<secret>;SSL Mode=VerifyFull;Maximum Pool Size=10`. Use Npgsql escaping for special characters. Never include credentials in VITE variables.
- The production service binds PORT and uses /healthz. It serves React routes with an API fallback that returns 404. Same-origin needs no CORS override. For an intentional split deployment, set Cors__Origins__0 to the exact HTTPS origin without a trailing slash.
- Email remains off. Verify mobile sign-in, a report deep link and the migrated receipt. Future master deploys wait for checks to pass. Back up before schema changes. Roll back into a new database if needed, preserving the failed database for investigation.

## Backups

Use `ops/Database.ps1 -Action Backup -Local` for local backups or omit -Local for Neon with the environment variables above. Override -Bin for a different PostgreSQL installation. The script creates an archive, checks its catalog and prints a SHA-256 digest. For a full restore drill use an empty disposable database.

Run `ops/Install-Backup.ps1 -Source Local` or `-Source Neon` to install or update a daily 20:00 Windows user task. Neon setup needs PGPASSWORD during installation. The task copies the script and stores its password encrypted under the current Windows user. Reinstall after rotating the database password. The PC needs to be available and the user signed in. Check Task Scheduler for failures. Archives under %LOCALAPPDATA%\StayLedger are sensitive, are not encrypted by pg_dump and are not automatically deleted. Restrict access, periodically test restores, prune obsolete copies and keep an encrypted off-device copy.
