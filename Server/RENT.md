# Rent collection

Open **Rent > Rent collection** as SuperAdmin or the assigned PG owner. Confirm the property, student, month, and payment amount. Use **Set rent** for missing rates. Record money only after it arrives. Each installment creates a permanent receipt. The student can open **My rent > Receipts** to print or save a PDF.

## Accounting rules

- Billing uses INR, calendar months and Indian Standard Time. The full monthly amount applies to a move-in month. There is no automatic proration, late fee or advance rent.
- Tracking starts in the migration month for existing tenants and in the enrollment month for new profiles, subject to their join date. Confirm opening rates and enter payments already received for the opening month. No older balances are inferred.
- An unset rent is excluded from totals. A configured zero is rent-free. Changes are effective in the current month until the first payment fixes that month's charge. Later rate changes carry forward. Receipts preserve the original student, property, collector and amounts.
- Collected and pending cards apply to the selected billing month. The pending dues tab also includes older unpaid balances. If November rent arrives in December, its receipt belongs to November and shows the actual payment date.
- The collection form records payments made outside PGMS. It stores a transaction reference for non-cash payments. Do not enter card numbers or banking credentials. There is no gateway, reversal or refund operation.
- Only admins can provision privileged accounts. Public registration accepts students only. Staff cannot read or record rent. Archiving a resident preserves prior receipts.

## Local verification

The API runs EF migrations on startup. Explicitly set `ConnectionStrings__DefaultConnection` to the intended database before starting it. The development configuration can point to a remote database. Set the Vite variable `VITE_API_URL` to the matching API URL, including `/api`.

Use a dedicated disposable PostgreSQL database for `Server/tests/rent.mjs`. The test creates accounts, properties, payments and an archive entry. It needs Node 20+ and a running local API backed by that disposable database. For example, start the test API from the repository root after setting its connection string.

```powershell
dotnet run --project Server/src/PGMS.Api --no-launch-profile --urls http://localhost:5016
```

In a second terminal, set `RENT_ADMIN_PASSWORD` to the test SuperAdmin password and run

```powershell
$env:RENT_TEST_URL = "http://localhost:5016/api"
node Server/tests/rent.mjs
```

The suite checks role isolation, rate setup, month boundaries, decimal precision, partial and full payments, concurrent writes, retry safety, receipt snapshots, summaries and archive history.
