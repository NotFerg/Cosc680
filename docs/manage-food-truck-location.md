# Manage Food Truck Information and Location

The Profile page opens a Leaflet location picker for the assigned vendor. First-time setup starts in Christchurch. Click or tap the map to fill both coordinates, or type valid coordinates to move the draft marker. The existing Save action submits changed coordinates with the other Profile fields. Cancelling the location edit discards its draft and preserves other Profile edits. Vendor Status shows the saved location on its read-only map.

The Profile PATCH routes location changes to `update_vendor_profile_with_location`. The RPC validates raw JSON coordinates, calls the existing six-argument Profile RPC, and upserts one row by `vendor_id` in the same transaction. PostgreSQL rounds valid coordinates to five decimal places. An omitted label preserves the existing text or uses an empty string on first insert. Clearing an existing label sends an empty string. A trigger updates `updated_at` on updates. Photos remain separate Storage operations.

The public map reads the canonical `vendor_locations` row when it loads. Markers use vendor IDs and link to `/vendors/:vendorId/menu`. The existing published-vendor filter governs public visibility.

## Isolated browser acceptance

From the feature worktree, install frontend and backend dependencies with Node 24, then run `node frontend/acceptance/vendor-location-preview.mjs`. Open <http://127.0.0.1:4179/vendors/1/profile> in a desktop browser. For mobile use the same URL in responsive device mode at a width of approximately 390 CSS pixels. The preview listens on loopback and uses in-memory data. Restarting it resets the fixtures. Map tiles use the existing OpenStreetMap layer and need network access.

Sign in with `operator@fixture.test` and password `local-fixture-only`. Vendor 1 starts with no saved location. Vendor 3 is assigned and unpublished. Vendor 2 belongs to `other@fixture.test` and has an existing location. `customer@fixture.test` can test customer denial. All fixture accounts use the same local password.

| AC | Local manual result | Browser check |
| --- | --- | --- |
| AC1 | PASS | Open Profile via the vendor sidebar or deep link. Select **Set location** for vendor 1 or **Edit location** for vendor 3. Verify that the first location opens a map centred on Christchurch and that the existing location shows its saved marker and coordinates. Open Status and check that its Location section has no editing controls. |
| AC2 | PASS | On vendor 1, click or tap a spot in central Christchurch. Check that a marker appears and both coordinate fields are populated. Leave the label empty and select Save. Reload Profile and check the saved pin. Load [the public map](http://127.0.0.1:4179/map) and check the first published pin for Central Taco Truck. This is a regression check for the previous AC2 pass. |
| AC3 | PASS | Open Edit location and select a new point on the map. Then type `-43.51900`, `172.65100` to confirm manual entry moves the marker. Add label `Fixture Square` and save. Reload the map and verify one Central Taco Truck pin in the new position. |
| AC4 | PASS | Open that marker and follow **View Menu**. Verify the vendor 1 URL, `Fixture Square` and the Central Taco Truck menu. Vendor 2 opens its own menu. Try vendor 2's Profile as the first operator, and vendor 1's Profile as customer or guest. |
| AC5 | PASS | Clear one coordinate or enter `181` as longitude. Check the inline message and disabled Save. Reload and verify the previous location. |
| AC6 | PASS | Click or tap a different point on the map and change Description, then select **Cancel location edit**. The saved pin returns and Description stays in the draft. To exercise a confirmed failure, set the Location label to `Reject fixture save` and Save. Verify that the form retains the draft. Use `Uncertain fixture save` to simulate a write whose response could not be confirmed. Check that further Save is locked until refresh, then verify the reloaded state. |

The task owner confirmed **17/17 local manual checks passed, with 0 failed and 0 pending**. All nine map interaction checks passed, covering first-time map selection, coordinate synchronization, cancellation, persistence, public map updates, editing an existing location, mobile interaction, and read-only Vendor Status. The other eight passed checks were TC07, TC08, TC09, TC10, TC11, TC12, TC14 and TC15.

AC2 retains its earlier pass and passed the integrated local regression. AC1–AC6 have passed locally. **Staging acceptance is pending** for all six criteria.

## Staging migration proposal

1. Confirm the Staging Supabase project and run the Phase 2 read-only catalog query. Verify the two coordinate types and constraints, the non-null label, the timestamp default, the vendor primary and foreign key, and the published-only SELECT baseline. Verify there are no pre-existing Location write grants, added policies or timestamp trigger with the names in the proposal. The rollback assumes that baseline.
2. Obtain separate database approval. Confirm the existing `update_vendor_profile(integer,text,text,text,jsonb,text)` is installed, and coordinate application rollout because a merge into `development` can trigger Staging deployment. Apply [vendor-location-management.sql](../backend/sql/proposals/vendor-location-management.sql) before deploying an API that calls the new RPC.
3. Re-run the catalog query and confirm the Location timestamp trigger, three operator policies, original public SELECT policy and both Profile RPC signatures. Check that `authenticated` can execute the new invoker RPC and that `anon` and `service_role` have no execute grant. Check column grants for INSERT and UPDATE, including the denial of DELETE, UPDATE on `vendor_id` and UPDATE on `updated_at`. Test the HTTP paths on isolated or separately approved Staging fixtures.
4. For rollback, first remove the application caller so the old Profile save path is serving requests. After separate approval, execute [vendor-location-management.rollback.sql](../backend/sql/proposals/vendor-location-management.rollback.sql). Verify the original read policies and RPC, and confirm the Location write grants, trigger and new RPC are removed. Previously saved locations remain readable according to the original visibility rules.

With `SECURITY INVOKER`, an assigned operator can also write the granted columns through the Data API under RLS. Those direct writes are subject to the table constraints and timestamp trigger. The dedicated RPC supplies Profile-and-location atomicity and validates raw input before precision conversion. The proposal uses no service-role client.

## Automated verification commands

- `npm --prefix frontend test`
- `npm --prefix backend test`
- `npm --prefix frontend run test:staff-orders`
- `node --test scripts/deployment.test.mjs`
- `npm --prefix frontend run build`
- `git diff --check`
- For the isolated PostgreSQL test, install `@electric-sql/pglite@0.3` in a temporary directory outside the repository. Set `LOCATION_PGLITE_MODULE` to the absolute path of its `dist/index.js`, then run `node --test backend/test-support/vendor-location-postgres.mjs`.
