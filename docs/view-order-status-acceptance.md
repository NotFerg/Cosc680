# View Order Status (#713) acceptance record

## Delivery scope

The local `integration/view-order-status` worktree is based on staging `47292ee`. It reuses Fergus's customer order-status implementation (`8151ecb`, merged to main at `782ec05`) and the required pickup-order dependencies from MR !18. Victor's staff workflow and extended transition tests (`360799f`) remain intact. The map route, markers and tests remain in place. The integration adds bounded request recovery and customer regression coverage. [MR !18](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/18) · [MR !27](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/27) · [MR !30](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/30) · [MR !31](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/31)

The criteria below are provisionally mapped from the supplied Scrumboard summary. The official criteria remain to be confirmed. The map story is tracked separately, with map AC2 pending team coordination.

## Browser acceptance confirmed by the task owner

The task owner ran these checks in the temporary local preview. The preview used isolated fixture accounts and orders. Order creation used the existing API with fixture data. Browser checkout remains an integration dependency.

| Check | Confirmed result |
| --- | --- |
| Order Lifecycle | **5/5 PASS.** The same pickup order progressed through Received, Preparing, Ready for Pickup and Collected, with staff updates and customer refreshes. |
| TC08 Unauthenticated Access | **PASS.** Visitors were required to sign in before viewing order information. |
| TC09 Login Redirect | **PASS.** After sign-in, the customer returned to the original order route. |
| TC10 Cross-customer Access | **PASS.** The other customer could not view the order. |
| TC11 Missing Order | **PASS.** The page showed the safe missing-order message. |
| TC12 Mobile Usability | **PASS.** The order-status flow was confirmed on mobile. |
| AC5 Offline Error Recovery | **PASS.** Going offline produced a clear error and cleared the previous status. Refresh became available again. After connectivity returned, refreshing displayed Collected. |

## Traceability

| Provisional criterion | Implementation and automated evidence | User-confirmed browser evidence | Local result |
| --- | --- | --- | --- |
| AC1 — An authenticated customer can view the status of their own pickup order. | The [order repository](../backend/src/services/order.repository.js) scopes reads by order ID and customer profile. The [HTTP tests](../backend/test/order-status.test.js) exercise the authenticated owner and a different customer. | Order Lifecycle and TC10. | **Passed locally.** |
| AC2 — The page displays Received, Preparing, Ready for Pickup or Collected. | The [customer UI tests](../frontend/src/pages/OrderStatus.integration.test.jsx) assert the four labels. The HTTP lifecycle uses the four canonical values for one order. | Order Lifecycle and TC12. | **Passed locally.** |
| AC3 — Refreshing the order details displays the latest status saved by staff. | The HTTP lifecycle checks customer reads after staff updates. The customer UI tests check refresh, remount, and uncached requests. | Order Lifecycle. | **Passed locally.** |
| AC4 — Missing or inaccessible orders display an appropriate message without exposing order information. | The HTTP tests assert identical safe `404` responses for missing and another customer's order. Customer UI tests cover `403` and `404` without rendering order details. | TC10 and TC11. | **Passed locally.** |
| AC5 — Retrieval failures display an error without presenting an incorrect status. | The UI tests cover network and HTTP failures, the 10-second timeout, mismatched order results, cancellation, stale responses and recovery. The HTTP test checks the safe `503` response. | Offline Error Recovery confirmed that the previous status was cleared, retry was available and Collected reappeared after reconnection. | **Passed locally.** |
| AC6 — Unauthenticated visitors must log in before accessing order information. | The UI tests check that a signed-out visitor makes no order request and can return to the original order after login. The HTTP tests check `401` for absent or expired authentication. | TC08 and TC09. | **Passed locally.** |

## Automated and database evidence

| Evidence | Result and boundary |
| --- | --- |
| Node `v24.23.0`, `npm --prefix frontend test` | **160 passed.** Includes 12 customer order-status integration cases, plus map and authentication regressions. |
| `npm --prefix backend test` | **63 passed.** Includes three customer order API regression cases and the existing staff and map tests. |
| `npm --prefix frontend run test:staff-orders` | **4 passed.** |
| `npm --prefix frontend run build` and `git diff --check` | **Passed.** |
| Local HTTP fixture | Express and the Supabase SDK exercised mocked Auth, PostgREST and RPC responses. One order was created, received in the staff queue, advanced through all four statuses, read by the customer after each update, and confirmed in completed orders. Negative tests covered order ownership, cross-vendor access, customer writes, invalid transitions and safe errors. |
| Isolated PostgreSQL 16 | Repository staff SQL ran against fixture schema and roles. It verified the queue views, order-number trigger, locked staff transition RPC, status constraint, owner-scoped reads, anonymous denial, cross-vendor denial, invalid transitions and terminal state. The fixture provided the base schema and customer policies. |
| Shared staging database | Staging-specific schema, RLS, grants and deployed RPC behaviour remain unverified. The repository does not contain the deployed `create_pickup_order` definition. Its invocation was exercised with the HTTP fixture. |

## Review findings

- The existing route contract retains server-side authentication, customer role and order ownership checks. Request cancellation, timeout recovery, and private uncached customer reads are covered. The database and checkout prerequisites remain release gates.
- **Minor UI finding.** An operator's Account page shows the customer pickup order ID input. The customer endpoint still rejects operator access. The UI is retained for this delivery pending a separately approved role-specific Account change.
- Source review found no new conflicting or duplicate order-status work in the latest inspected remote refs. Main remained at `782ec05` and staging at `47292ee`. A broad main-to-staging merge still conflicts in `App.jsx` and `staff-orders.test.js`. The local integration adds the customer route to the staging route set and preserves the MR !30 staff test file.

## Release prerequisites

- Confirm the official Scrumboard acceptance criteria.
- Confirm the customer checkout entry point.
- Confirm target Supabase schema, RLS, grants, and RPC readiness with the database owner, including `create_pickup_order` and `advance_staff_order_status`.
- Obtain team approval of the staging integration.
- Complete post-merge staging acceptance using explicitly authorised test data.
