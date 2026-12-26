# Monthly reports

Open /reports as a PG admin or SuperAdmin. GET /api/reports/monthly accepts month (YYYY-MM-01) and pgId. Both are optional. The API rechecks account status, role and ownership. The server returns aggregates without student or receipt details. PDF and Excel use the displayed result, so refresh before exporting if payments or assignments have changed.

Revenue is the sum of recorded rent payments by PaidOn, including late and partial payments. Each receipt counts once. Archived accounts retain revenue. SuperAdmins can include archived properties. Labels reflect current property names.

Occupancy measures occupied beds divided by total beds, weighted by capacity. Vacant counts include unoccupied beds in rooms closed for booking. Tenants without a room are excluded. The report counts linked beds once, includes room-number assignments, and respects stored occupancy counts. The current period uses the live state. Closed periods use the last state at month end in India. Bed counts before the migration month are unavailable.

The MonthlyOccupancy migration initializes the baseline and PostgreSQL triggers. They retain the latest inventory and assignment state per changed entity per month. Unchanged values carry forward. Use the application's soft-delete workflow. Direct SQL hard deletes bypass this history.

Run node Server/tests/monthly-reports.mjs against a disposable local database with REPORT_TEST_URL set to its localhost API URL ending in /api and REPORT_ADMIN_PASSWORD set to the seed admin password. This creates test PGs, users and payments. Disable email for these tests.
