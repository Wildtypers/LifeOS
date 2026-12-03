# LifeOS database

Supabase manages authentication. The application tables live in PostgreSQL and use the Auth user ID to own personal records. Signup initializes a profile, settings, and the default domains and metric definitions. It creates no sample check-ins, journal entries, or goals.

## Run locally

With Docker running, execute these commands from `database/`. The CLI applies migrations in filename order. `migration up` applies pending migrations to an existing local stack.

```powershell
npm ci
npm exec -- supabase start
npm exec -- supabase migration up
```

Run the schema checks against the migrated local database as its administrator. The checks create two test users inside a transaction and roll back at the end.

```powershell
psql -X 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' -v ON_ERROR_STOP=1 -f tests/schema.sql
```

## Database interfaces

| Interface | Behavior |
|---|---|
| `save_daily_checkin` | Accepts a local date, timezone, and an object keyed by metric UUID. Send only fields that changed. JSON `null` clears a reading. Omit the expected version to create a check-in. Pass the last read version to edit it. A stale version returns SQLSTATE `40001`. |
| `metric_series` | Returns canonical recorded readings and daily values derived from activity logs. Activity totals have a null reading ID. The view honors the requesting user's row permissions. |
| `create_metric_goal` | Creates the goal and its target together. Reusing a goal UUID with identical inputs returns the original goal. |
| `launch_experiment` | Activates the signed-in user's draft after validating its conditions, metrics, and sessions. It creates the expected measurement slots as part of the same transaction. Optional measurement dates take an array of objects with `session_id`, `metric_id`, and `expected_on`. |

Durations use minutes. Weekly readings use the Monday date of their week. Archive a metric and create a replacement to change its unit, cadence, bounds, or aggregation. Its original definition remains available for historical readings.

The database supports storing and querying real records. The frontend and API still need to connect to it. Life Map scores and Intelligence calculations can be added once their product rules are defined.
