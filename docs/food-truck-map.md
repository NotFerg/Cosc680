# View Food Trucks on a Map

The public `/map` route opens centred on Christchurch. It uses a responsive Leaflet map with keyboard and zoom controls and visible OpenStreetMap attribution. Visitors can open it without signing in or granting location permission.

The map page loads separately from the main frontend bundle. It requests vendor locations through the existing Express API. Each marker uses the vendor ID, name and saved coordinates. The marker popup shows the vendor name, operating status and a **View Menu** link. Visitors can open the matching menu without signing in, regardless of operating status.

The map uses a shared set of colours, symbols and labels for **Open** (✓), **Closed** (×), **Sold Out** (−) and **Status unavailable** (?). The legend repeats the marker symbols with text labels. Each marker's accessible name includes the vendor name and status, and the popup displays the status in text. A null, missing or unrecognised status uses **Status unavailable**. The existing coordinates and public API contract still apply.

## Staging database access

The database owner approved anonymous reads of the map fields. The staging configuration has column-level `SELECT` grants for `anon` and `authenticated` on the required fields of `vendor_locations` and `vendor_status`. The location RLS policy restricts reads to published vendors. The anonymous status RLS policy also restricts reads to published vendors. The permission change added no write grants.

Express uses the existing staging publishable key. The query filters `vendors.is_published = true` and embeds the two related records using their foreign keys. Staging location labels may be swapped between the two vendors. The API preserves the saved labels, and the map uses `vendors.name` for marker names. Association is by vendor ID.

## API contract

`GET /api/vendors/map` is public. The Vendor List and Menu response bodies are unchanged. The Vendor Details response adds the fields documented in the AC2 review below. A successful map request returns HTTP `200` and an array shaped like this example.

```json
[
  {
    "id": 101,
    "name": "Example Food Truck",
    "location": {
      "latitude": -43.5321,
      "longitude": 172.6362,
      "label": null
    },
    "status": "open"
  }
]
```

Coordinates are finite numbers within the latitude and longitude ranges. Rows with missing or invalid coordinates are omitted. Status is `open`, `closed`, `sold_out` or `null`. A successful query with no usable locations returns `200 []`. Query failures return `500` with `{"message":"Could not load vendor map data"}`.

## Loading, empty results and recovery

The base map, viewport and controls remain available while vendor data loads and during errors or retries. A successful empty array displays **No food truck locations are available right now.** A mixed response displays only usable vendor records. Invalid rows are skipped if their vendor ID, name or coordinates are unusable. Missing or unrecognised operating statuses still display **Status unavailable**.

Network or HTTP failures, malformed JSON, non-array responses, and non-empty arrays with no usable records display **Could not load food truck locations.** Select **Try again** to make a fresh request in the same view. The UI allows one active attempt at a time, aborts it after 10 seconds or on page exit, and ignores results from cancelled attempts. This feedback covers vendor data requests.

## Verification

| Check | Evidence |
| --- | --- |
| Set Up Map Component | Frontend fixtures cover public routing, Christchurch settings, attribution configuration and no location request. Desktop and real iPhone browser testing confirmed rendering and that the mobile layout fits the screen. |
| Implement Vendor Location Data Retrieval | Backend fixtures cover the published filter, coordinate validation, missing status and safe errors. Anonymous staging REST reads and the embedded query returned HTTP `200`. The local Express endpoint and Vite proxy returned the same two real vendor locations and statuses. Existing Vendor List, Details and Menu requests returned `200`. |
| Display Food Truck Markers | Frontend fixtures cover marker names, coordinate order, missing status and a usable base map on failure. Desktop and iPhone testing confirmed both real staging vendor markers were visible. |
| Display Vendor Operating Status | Frontend integration fixtures cover the three supported statuses, null, missing and unrecognised status, the legend, marker accessible names, popup labels and anonymous menu navigation. The task owner confirmed that all 10 manual acceptance checks passed on desktop and mobile using the local fixture preview. |
| Handle Empty and Error States | Frontend fixtures cover loading, empty results, HTTP and network failures, invalid and mixed responses, timeout, and recovery after failed attempts. The task owner confirmed that all 11 manual acceptance checks passed on desktop and mobile using the isolated local fixture preview. |
| Regression and build | For Handle Empty and Error States, `npm --prefix frontend test` passed 132 tests, `npm --prefix backend test` passed 5 tests, and `npm --prefix frontend run build` passed. The initial map implementation's frontend runtime dependency audit reported zero vulnerabilities. |

## Checks still open

- **Security** — The anonymous reads and requested-field projection were verified against staging. There was no known unpublished staging fixture against which to verify RLS denial, and write permission denial was not tested against the shared database. Production grants and policies have not been verified.
- **Accessibility** — Automated checks cover the map region, marker names and keyboard controls. Phase C confirmed the local keyboard flow for AC2. Screen reader announcements and a full focus-order and contrast review on staging remain open.

## AC2 vendor detail review

**Partially verified.** The recorded criterion is that selecting a food truck marker opens the corresponding detail page with the vendor name, operating status, menu and estimated wait time. The implementation reuses the public `/vendors/:vendorId/menu` page reached through the existing marker popup and **View Menu** link. It was developed locally from staging commit `47292ee`. The previously confirmed map acceptance evidence for AC1 and AC3–AC6 is recorded above. AC2 staging acceptance is pending.

| AC2 area | Local verification and remaining work |
| --- | --- |
| Marker and vendor identity | Anonymous map integration fixtures check marker names, link IDs, detail headings and menu items for six vendors. Confirm whether the popup and link satisfy the recorded interaction. |
| Operating status | The detail page uses the map labels **Open**, **Closed**, **Sold Out** and **Status unavailable**. Fixture tests confirm menus remain public for published vendors in each state. |
| Estimated wait time | Backend and browser-component fixtures cover eligible positive and zero values, missing and invalid data, a fixture-defined stale record, permission failures and timeouts. The default application shows **Estimated wait time unavailable** and leaves the estimate query disabled. |
| Publication and recovery | The public detail and menu endpoints check the published vendor and send `Cache-Control: no-store`. A `404` from either endpoint clears the page's vendor content. An estimate failure leaves the menu usable, and a temporary detail failure leaves a successful menu visible. Tests cover stale route responses and cancellation. |
| Final acceptance | Phase C desktop and mobile fixture acceptance passed. Final AC2 sign-off requires team confirmation of the marker interaction and wait-estimate contract, plus read-only staging acceptance against an approved current estimate. |

Local regression evidence with Node 24.23.0 includes 164 frontend tests, 51 backend tests, four additional staff workflow tests, a production build and `git diff --check`. The HTTP smoke check exercised the production frontend bundle against the isolated fixture server over localhost and the LAN address. It checked the default unavailable label's API input, the seven estimate scenarios, unpublished vendor denial and independent menu loading during a detail failure.

Before the final test-only changes, three concurrent frontend suite runs reproduced a loading-state timing failure in the map integration test. The test now waits for the lazy route and fixture updates within React's `act()`. The staff preview test also flushes the simulated detail retry before checking the heading. Three concurrent suite runs then passed all 164 tests each. The staff retry timeout reported in Phase B did not recur during the Phase C investigation. The assertions and timeout settings were retained.

### Phase C manual acceptance evidence

The task owner confirmed **16 of 16 cases passed** on the isolated local preview across desktop and mobile. The confirmation supplied the case IDs and the coverage areas for the suite.

| Case | Result | Case | Result |
| --- | --- | --- | --- |
| TC01 | PASS | TC09 | PASS |
| TC02 | PASS | TC10 | PASS |
| TC03 | PASS | TC11 | PASS |
| TC04 | PASS | TC12 | PASS |
| TC05 | PASS | TC13 | PASS |
| TC06 | PASS | TC14 | PASS |
| TC07 | PASS | TC15 | PASS |
| TC08 | PASS | TC16 | PASS |

The suite covered desktop and mobile usability, map-to-vendor navigation, public access, keyboard interaction, positive and zero-minute estimates, missing and stale estimates, permission errors, timeout recovery, unpublished vendor denial and the default **Estimated wait time unavailable** behaviour. The preview supplied the estimate data and fault scenarios. The earlier staging checks below established the observed schema and permission baseline. Staging has yet to verify this implementation or the display of a team-approved current estimate.

`GET /api/vendors/:vendorId` retains its existing fields and adds nullable `status` and `estimatedWaitMinutes`. `status` uses `open`, `closed`, `sold_out` or `null`. `estimatedWaitMinutes` is `null` with the default reader. The fixture-only reader accepts a non-negative integer with a valid timestamp and an explicitly supplied eligibility rule. Zero is displayed as **Estimated wait: 0 minutes**. Raw timestamps stay out of the public Express response. The menu endpoint performs its own published-vendor check and does not query estimates.

### Wait-estimate source and permissions

The task owner verified that staging `public.wait_estimates` has a `vendor_id` primary key and foreign key to `vendors(id)`, non-negative integer `minutes`, and a non-null `updated_at` timestamp defaulting to `now()` at insertion. The two observed rows were timestamped 24 November 2026 and may be seed data. Staging has RLS enabled and an authenticated SELECT policy. The task owner found no effective SELECT grant for either public role and no database function directly referencing the table.

The public Express routes use the configured Supabase publishable client. A local HTTP fixture checked the outgoing anonymous key and confirmed that an incoming user bearer token is not forwarded. Isolated PostgreSQL tests verify the `anon` role separately. The hosted configuration was not exercised by Phase B tests.

The SQL files in `backend/sql/proposals/` are approval-gated. The proposal grants only `vendor_id`, `minutes` and `updated_at` SELECT to `anon`, with RLS limiting rows to published vendors. The authenticated policy and privileges remain unchanged. In a throwaway PostgreSQL 16 database named `ac2_permissions_test`, `backend/test/fixtures/wait-estimates-permissions.sql` applies and rolls back the proposal, verifies both fixture estimates including zero, confirms the unpublished row stays hidden and checks revocation when a vendor is unpublished. It also verifies the permissions baseline and post-rollback SELECT denial. No shared database changes are required for this test.

If the table is exposed via PostgREST, the proposed grants allow anonymous access to the raw projected columns for published vendors, including stale rows. Before applying the proposal, confirm the producer, the freshness and timestamp update contract, the treatment of Closed and Sold Out vendors, and the public visibility of the projected fields. If raw data must remain private, agree on a restricted read surface before enabling numerical estimates. Record approval separately for the application change and the database migration.

### Cart and checkout integration

The final remote check found staging still at `47292ee`. Draft [MR !32](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/32) remained at `f02f857` with no changed-file overlap. A three-way check against `origin/main` at `582be7e` found the existing conflicts in `VendorMenuPage.jsx` and `menuService.js` from cart integration. The [MR !35](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/35) patch at `a77c79a` covers cart review and pricing. A throwaway snapshot that retained the cart provider, single-vendor guard, menu item actions and `fetchVendors()` passed 14 tests across cart state, order-submission feedback and the menu-to-cart flow. Checkout submission still needs an integrated browser entry point. Verify the combined workflow when the required changes reach staging.
