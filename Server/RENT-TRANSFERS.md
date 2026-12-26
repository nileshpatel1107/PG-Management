# Rent payment verification

PG admins open Rent > Payment details. Add a recipient QR image, enable bank transfers with complete account details, or use both. Verify the destination before publishing. Removing the QR and disabling bank transfer leaves cash only. Only active students assigned to this property and its PG admin can retrieve these instructions.

Students open My rent > Pay rent. Choose an outstanding billing month. A QR or bank transfer happens outside PGMS. The student submits the amount, payment date, transaction reference and a PNG or JPEG screenshot. The app does not move funds, decode QR codes or check a bank account. Cash is handed to the PG admin in person. The admin selects Record cash and issues the receipt directly.

The review queue covers all months. Match the reference and amount against the PG bank statement before approval. The student can see the rejection reason and submit again. One pending proof is allowed per student per month. Pending and rejected proofs do not affect balances, receipts, or revenue. The tenant row lock and the review transaction protect the approved receipt. Payments count towards revenue on the date paid. A balance change can prevent approval. Resolve any disputed transfer with the student before rejecting it.

Admin and student receive in-app alerts. Account and proof images are kept in PostgreSQL. No public file URLs are created. Restrict database and backup access. Images and review history are retained until a separate retention policy is implemented. Original files are redrawn by the client as PNG up to 2 MiB. Only the submitting student and the assigned PG admin can retrieve proof. The SuperAdmin's existing back-office receipt workflow remains available. PG admins with saved payment settings can directly record cash only.

## Regression checks

Use an isolated local API and database with outgoing email disabled. Both tests create users, properties and payments.

- Set TRANSFER_TEST_URL to the test API URL ending in /api and TRANSFER_ADMIN_PASSWORD to the seed password. Run `node Server/tests/rent-transfers.mjs`.
- For Chrome, set TRANSFER_API to the same API URL and start Vite on localhost port 5173 with the local API base. With playwright-core available, run `node Server/tests/rent-transfers.cjs`.
