# Lumio

Childcare app for Newstead Academy (Richmond Hill + Markham).

## Run it

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. You should see "Lumio is connected".

## Where things are

| Folder | What |
|---|---|
| `supabase/migrations` | Database tables + security rules (already applied to Lumio-CA) |
| `supabase/seed.sql` | Fake test data (already loaded) |
| `supabase/TEST_ACCOUNTS.local.md` | Test logins. Private, never commit |
| `scripts/remove_test_data.sql` | Run before real children go in |
| `utils/supabase` | Database connection + route protection |
| `components/ui` | Buttons, cards, inputs, dialogs, tabs, select, badge |

## Security notes

- Database: Supabase project **Lumio-CA**, region ca-central-1 (Montreal).
- Every table has row-level security. The app's route checks are convenience; the database enforces access.
- The public key in `.env.local` is safe in the browser. The secret key (Phase 5) must never be.
