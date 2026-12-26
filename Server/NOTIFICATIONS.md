# Notifications

The API applies AddNotifications at startup. The PG admin and student headers fetch up to 50 updates, unread first, on opening, focus and every minute while visible. Opening a row marks it read. The unread count includes older items.

- New and restored complaints notify the current property owner. Status changes notify the student. Withdrawn complaints disappear from the inbox.
- The API scans after 09:00 India time each day while running, including a catch-up scan on restart after 09:00. Active students in properties with an active assigned owner get one reminder for all outstanding months, at most once every seven calendar days automatically.
- PG admins and SuperAdmins can use the bell beside Collect in Rent. Manual reminders share a one-per-student daily limit with scheduled reminders and reset the seven-day interval. Balances shown are snapshots. Open Rent for the current balance.

## Optional Resend email

Email defaults to off. In-app notifications work without an email account. Verify a sending domain at https://resend.com/domains and create a sending-only key at https://resend.com/api-keys. Set these environment variables on the API host through its secret settings and restart it.

| Variable | Value |
| --- | --- |
| Notifications__EmailEnabled | true |
| Notifications__From | PGMS <alerts@your-verified-domain.example> |
| Notifications__ApiKey | Your private Resend API key |

Keep keys out of source control and client variables. Use a sender on your verified domain. Check https://resend.com/docs/knowledge-base/account-quotas-and-limits before enabling for many properties. Quota limits can prevent email delivery. Check provider logs for bounces. A SentAt timestamp means provider acceptance.

The worker checks every 30 seconds. It checks current recipient scope and outstanding rent again, uses a stable idempotency key, and attempts delivery up to five times within 23 hours. Email contains a short event label and instructions for signing in. Complaint details and amounts stay in the app. No email is queued for events created while disabled. Disabling pauses previously queued retries.

## Local regression checks

Use a disposable localhost PostgreSQL database named pgms_notice_qa. Start the API with ConnectionStrings__DefaultConnection pointing to this database and email disabled. Set NOTICE_TEST_URL to http://localhost:5016/api (adjust port) and NOTICE_ADMIN_PASSWORD to the seed admin password. Run from the repository root.

1. Run `node Server/tests/notifications.mjs` for API tests.
2. Run again with NOTICE_TEST_TAG=mailtest and NOTICE_UI_FIXTURE=1 to leave an unpaid test student. Stop the test API.
3. With the same local ConnectionStrings__DefaultConnection, run `dotnet run --project Server/tests/NotificationDelivery`. This modifies the test inboxes and replaces the HTTP transport with an in-memory fake. It never contacts Resend.
