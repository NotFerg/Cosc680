# Manage Food Truck Menu acceptance

The story owner confirmed **18/18 PASS, 0 FAIL, 0 PENDING** for local manual fixture acceptance. All seven criteria also passed local automated testing. Staging acceptance is pending for all seven criteria.

## Local manual results

| Cases | Status |
| --- | --- |
| TC01–TC12 | PASS |
| TC13 · Unauthenticated Access | PASS |
| TC14-A · Customer Access | PASS |
| TC14-B · Cross-vendor Operator Access | PASS |
| TC14 · Overall authorization acceptance | PASS |
| TC15–TC18 | PASS |

TC14-A and TC14-B are subcases of TC14 and count together as one case in the 18-case total.

| Criterion | Automated evidence | Local manual fixture evidence | Staging |
| --- | --- | --- | --- |
| AC1 · Open my menu | PASS · Protected route and staff GET, assigned published and unpublished vendors, loading, empty and error states | PASS | PENDING |
| AC2 · Add an item | PASS · POST, create form, persistence and six concurrent PostgreSQL connections | PASS | PENDING |
| AC3 · Edit an Item | PASS · PATCH and prefilled form, partial updates, explicit null and category preservation | PASS | PENDING |
| AC4 · Change availability | PASS · Both directions, public menu and checkout regression | PASS | PENDING |
| AC5 · Reject Invalid Input | PASS · UI, Express and direct RPC validation | PASS | PENDING |
| AC6 · Limit editing to staff only | PASS · Auth route test, Express authorization, PostgreSQL direct writes and RPC authorization | **PASS · TC13, TC14-A and TC14-B** | PENDING |
| AC7 · Handle a failed save | PASS · Rejection, preserved draft, uncertain response and no automatic POST retry | PASS | PENDING |

## Browser authorization fixture

From the feature worktree root, start the preview with Node 24 and the existing frontend/backend npm dependencies installed.

```sh
node frontend/acceptance/staff-menu-auth-preview.mjs
```

The preview listens on `127.0.0.1:4178` and runs the app's normal login page, protected route, Express app and vendor authorization middleware. A loopback HTTP fixture supplies Auth and PostgREST responses. Vendor 1 menu changes stay in fixture memory until the preview process stops. Use a fresh browser profile or clear site data for `127.0.0.1:4178` between identities.

| Case | Steps | Expected result |
| --- | --- | --- |
| TC13 | Open [vendor 1 menu management](http://127.0.0.1:4178/vendors/1/manage-menu) without signing in. Optionally open the [staff API directly](http://127.0.0.1:4178/api/vendors/1/staff-menu). | The browser redirects to Login and the page issues no staff menu GET. The direct API returns `401`. |
| TC14-A | Open [vendor 1 menu management](http://127.0.0.1:4178/vendors/1/manage-menu) and sign in as `customer@fixture.test` with `local-fixture-only`. | The app returns to the requested route. The staff menu GET returns `403`, the page shows `You do not have staff access to this menu.`, and no menu rows or enabled edit controls appear. |
| TC14-B | In a fresh session, open [vendor 1 menu management](http://127.0.0.1:4178/vendors/1/manage-menu) and sign in as `operator@fixture.test` with `local-fixture-only`. Confirm `Fixture rice bowl` appears. In that session open [vendor 2 menu management](http://127.0.0.1:4178/vendors/2/manage-menu). | Vendor 1 returns `200` as the positive control. Vendor 2 returns `403`, with no vendor 1 data or enabled edit controls on the denied page. |

For staging, record the deployed SHA, reviewer and approved test identity roles, then verify all seven criteria against the deployed build.

## Final local verification

The feature changes were applied without conflicts to an isolated copy of `origin/development@6a39201`, including !52. Node `24.23.0` passed the frontend suite (239), backend suite (99), staff workflow suite (4) and deployment suite (11). The production build passed. The main bundle has the size warning also observed on the pristine `main` baseline. The production JavaScript contains no staff menu fixture, fixture identities or authorization launcher. The Express runtime imports no test fixtures.

Isolated PostgreSQL verified the migration and rollback, direct RPC permissions, six independent Read Committed connections, allocation conflict and exhaustion, and retention of saved items on rollback. The authorization preview's local HTTP smoke test returned visitor `401`, customer `403`, cross-vendor operator `403` and assigned operator `200`. The story owner separately confirmed TC13, TC14-A and TC14-B passed in the browser.

The results above cover the standalone Menu page. Staging will need the approved SQL migration before staff-menu acceptance.

## Shared vendor layout integration acceptance

The shared layout comes from !54 at `0ae2d1a` and reached `development` through !55 at `3958108`. The story owner confirmed **10/10 PASS, 0 FAIL, 0 PENDING** for local manual layout integration acceptance. The previous **18/18 PASS** remains the standalone Menu acceptance record. Staging acceptance is pending.

The integrated Node 24 run passed 244 frontend tests, 99 backend tests, 4 staff workflow tests and 11 deployment tests. Isolated PostgreSQL verified the migration, permissions, concurrent allocation and rollback. The production build excluded acceptance fixtures. The local HTTP smoke test verified sign-in, guest and forbidden responses, and creating, editing and toggling fixture items through Express.

| Check | Steps and expected result | Status |
| --- | --- | --- |
| Sidebar navigation | The active **Menu** link opens vendor 1 with one navigation and one Menu heading. | PASS |
| Direct URL and refresh | [Vendor 1 Menu](http://127.0.0.1:4178/vendors/1/manage-menu) loads directly and after refresh, with saved fixture items intact. | PASS |
| Login return | The signed-out visit prompts for login before any staff menu request. Signing in returns to the original URL with Menu active. | PASS |
| Customer authorization | `customer@fixture.test` receives `403` on vendor 1. Menu rows and editing are unavailable. | PASS |
| Cross-vendor authorization | The assigned operator can open vendor 1. [Vendor 2 Menu](http://127.0.0.1:4178/vendors/2/manage-menu) returns `403` and shows no vendor 1 rows. | PASS |
| Create item | A valid new item appears and is retained after refreshing. | PASS |
| Edit item | Updated fields persist after refreshing. | PASS |
| Availability | Both toggle directions persist, and the latest saved status appears after refresh. | PASS |
| Desktop layout | The sidebar, list and editor render together without duplicate navigation or headings. | PASS |
| Mobile layout | Navigation wraps and the list, editor and controls remain usable without horizontal scrolling. | PASS |

The final branch was checked against the accepted integration snapshot. Application and fixture files match byte for byte. The final Node 24 regression run and targeted routing and authorization checks also passed after transfer. See the [Staging migration runbook](manage-food-truck-menu-staging.md) for the separate database approval and release checks.
