# Vendor Operating Status Management

## 1. Scope

Allow authorised vendor operators to view and update the current operating status of their assigned food trucks.

Supported statuses:

- `open`
- `closed`
- `sold_out`

Weekly business hours and location editing are outside the scope of this implementation.

## 2. Database Support

Reused the existing `public.vendor_status` table and its primary key, foreign key and status validation constraints.

Implemented:

- Operator-specific SELECT RLS policy.
- Operator-specific UPDATE RLS policy.
- Column-level UPDATE permission for the `status` field.
- Automatic `updated_at` timestamp trigger.
- Vendor membership and operator role verification.

Existing public status read policies remain unchanged.

### Migration Files

- `backend/sql/proposals/vendor-status-read.sql`
- `backend/sql/proposals/vendor-status-read.rollback.sql`
- `backend/sql/proposals/vendor-status-update.sql`
- `backend/sql/proposals/vendor-status-update.rollback.sql`

The migrations have been applied to staging, and database configuration checks passed.

Production database deployment remains pending.

## 3. Backend Implementation

### API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/vendors/:vendorId/status` | Retrieve current operating status |
| PATCH | `/api/vendors/:vendorId/status` | Update operating status |

### Security

- Reuses `requireVendorOperator` middleware.
- Uses authenticated user-scoped Supabase clients.
- Restricts updates to assigned vendor operators.
- Validates supported status values.
- Rejects unexpected request fields.
- Limits the PATCH request body to 1 KiB.
- Preserves database RLS and column-level access restrictions.
- Disables automatic retry for database updates.

## 4. Frontend Implementation

Implemented the vendor status management page using the existing vendor layout and Figma design.

Features:

- Current operating status retrieval.
- Open, Closed and Sold Out radio controls.
- Immediate saving when the operator selects a different status.
- Loading, saving, success and error feedback.
- Duplicate submission prevention.
- Handling of uncertain update outcomes.
- Read-only location and map display using existing vendor profile functionality.

No customer-facing pages or location editing functionality were modified.

## 5. Integration Verification

The following manual integration tests passed:

| Test | Result |
|---|---|
| Retrieve current operating status | Passed |
| Update status to Open | Passed |
| Update status to Closed | Passed |
| Update status to Sold Out | Passed |
| Status persistence after refresh | Passed |
| Customer status display after refresh | Passed |
| Reject order submission when Closed | Passed |
| Reject order submission when Sold Out | Passed |
| Accept valid order submission when Open | Passed |
| Unauthenticated GET request rejection | Passed |
| Unauthenticated PATCH request rejection | Passed |

The existing customer status display and order submission functionality were reused without modification.

## 6. Outstanding Verification

The following checks remain pending:

- Customer access restrictions.
- Cross-vendor authorisation.
- Invalid status and unexpected field rejection.
- Direct database RLS enforcement.
- Automatic timestamp behaviour during actual updates.
- Order creation RPC and concurrent status change review.
- Failure recovery verification.
- Full regression testing.

The final story review has been deferred.

## 7. Implementation Status

Core functionality has been implemented and basic manual integration testing has passed.

Final security verification and formal story acceptance remain outstanding.