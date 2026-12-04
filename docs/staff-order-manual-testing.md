# Staff order management test record

2026-12-04. Local development preview, sample Order 101. Browser steps used the Normal operation scenario at /preview/staff-orders. API tests used Express and simulated Supabase. Database checks ran the migration in isolated PostgreSQL.

| Procedure | Expected | Observed | Defects |
| --- | --- | --- | --- |
| Open the current queue and select Order 101 | Oldest first, correct details | Order 109 at 12:00 preceded 101 at 12:01 and 102 at 12:03. Order 101 showed Chicken burger × 1. | None observed |
| Select Preparing, then Refresh | Active order retains Preparing | Order 101 remained selected with Preparing and the same item. | None observed |
| Select Ready for Pickup, then Refresh | Ready order remains active | Order 101 stayed visible with Ready for Pickup and the Collected action. | None observed |
| Select Collected, refresh, open Completed orders and select 101 | Removed from active, history retains details | Active details cleared, completed list showed Order 101 Collected with Chicken burger × 1. | None observed |

Automated companion scenarios: backend and isolated SQL exercised the four-by-four status matrix, unchanged stored state after rejected writes, malformed requests, expired sessions and cross-vendor access. Frontend tests exercised failed refresh, failed status updates and recovery. Backend 62/62, frontend 128/128 and HTTP integration 4/4 passed. Production build succeeded. Live staging writes await deployment.
