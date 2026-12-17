# Vendor Profile Data Requirements

## 1. Scope

The vendor profile allows authorised food truck operators to view and update their assigned vendor's business information based on the approved high-fidelity prototype.

The existing shared VendorLayout will be reused.

## 2. Field Definitions

| Field | Database Source | Editable |
|---|---|---|
| Name | vendors.name | Yes |
| Category | vendors.cuisine | Yes |
| Description | vendors.description | Yes |
| Location | vendor_locations | No |
| Image | To be confirmed | To be confirmed |
| Weekly Business Hours | To be confirmed | Yes |
| Vendor ID | vendors.id | No |
| Published Status | vendors.is_published | No |

Location management and current operating status updates are outside the scope of this story.

## 3. Existing Database Constraints

- Vendor ID is the primary key of the vendors table.
- Vendor name must not be empty after database trimming.
- Name, cuisine and description are non-null text fields.
- Description defaults to an empty string.
- Vendor assignments are represented by vendor_staff.
- User roles are restricted to customer and operator.
- Vendor location coordinates are subject to existing latitude and longitude constraints.

## 4. Proposed Validation Rules

- Name: required, trimmed, maximum 100 characters.
- Cuisine: required, trimmed, maximum 50 characters.
- Description: optional, maximum 1000 characters, stored as an empty string when omitted or cleared during creation or explicit editing.
- Vendor ID and published status must not be modified through the profile editor.

The proposed length limits require team agreement.

## 5. Access Control

- Public users may view published vendor information through the existing public API.
- Only authenticated operators assigned to a vendor may access its management profile.
- Operators must not modify other vendors' profiles.
- Only explicitly permitted fields may be updated.
- API authorization and database-level access restrictions must be enforced.
- Existing RLS policies and column-level privileges must be preserved unless an approved change is required.

## 6. Proposed API Endpoints

- GET /api/vendors/:vendorId/profile
- PATCH /api/vendors/:vendorId/profile

These endpoints are intended for authorised vendor profile management. Existing public vendor endpoints should remain unchanged unless additional public fields are required.

## 7. Required Database Changes

- Provide necessary authenticated read privileges for profile fields.
- Provide a restricted and authorised vendor profile update mechanism.
- Support assigned operators reading their own vendor profile, including unpublished vendors if required.
- Confirm database support for vendor images.
- Confirm database support for weekly business hours.

## 8. Outstanding Decisions

- Vendor image storage and upload mechanism.
- Weekly business hours schema and overnight opening rules.
- Final field length limits.
- Database authorization and migration design.

## 9. Investigation Results

The existing database schema, constraints, RLS policies, column privileges and Storage buckets have been reviewed.

RLS is enabled on vendors, profiles, vendor_staff and vendor_locations.

No explicit vendor UPDATE grants or UPDATE policies were identified. No Storage buckets were found.

Database changes require coordination with the database maintainer before implementation.


## 10. Database Implementation

The database infrastructure for vendor profile management has been implemented in the staging environment.

### Schema Changes

- Added the nullable `image_path` column to `vendors`.
- Added a constraint restricting image paths to the corresponding vendor's directory.
- Created the `vendor_business_hours` table.
- Added a composite primary key using `vendor_id` and `day_of_week`.
- Added foreign key and business hours validation constraints.
- Enabled row-level security on the new table.

### Access Control

- Reused the existing `profiles` and `vendor_staff` authorization model.
- Configured column-level SELECT and UPDATE privileges.
- Restricted vendor profile updates to assigned operators through RLS.
- Prevented operators from modifying vendor IDs and publication status through the granted profile permissions.
- Allowed public access to published vendor profiles and business hours.
- Restricted business hours insertion and updates to assigned operators.

### Image Storage

A Supabase Storage bucket named `vendor-images` has been configured in staging.

| Setting | Value |
|---|---|
| Bucket name | vendor-images |
| Visibility | Public |
| File size limit | 5 MiB |
| Allowed MIME types | image/jpeg, image/png, image/webp |
| Object path | vendorId/filename |
| Write access | Assigned vendor operators |

Storage policies have been configured for SELECT, INSERT, UPDATE and DELETE operations.

Images are publicly accessible through their URLs, including images belonging to unpublished vendors. Private or sensitive information must not be stored in this bucket.

## 11. Migration Instructions

Apply the following scripts in order:

1. `backend/sql/proposals/vendor-profile-schema.sql`
2. `backend/sql/proposals/vendor-profile-permissions.sql`
3. Create and configure the `vendor-images` bucket through the Supabase Dashboard using the settings above.
4. `backend/sql/proposals/vendor-image-storage.sql`

These changes have already been applied to staging and should not be executed again there without checking the existing configuration.

Production database changes must be coordinated with the database maintainer and follow the agreed release process.

### Rollback Instructions

Review dependencies and back up relevant data before executing rollback operations.

Remove dependent application functionality and clean up image references and storage objects through the Storage API or Dashboard as appropriate.

Execute the rollback scripts in reverse dependency order:

1. `vendor-image-storage.rollback.sql`
2. `vendor-profile-permissions.rollback.sql`
3. `vendor-profile-schema.rollback.sql`

The storage rollback script removes policies only. Storage objects and the bucket require separate cleanup.

The schema rollback removes stored business hours and image references and may result in data loss.

## 12. Testing Results

Environment: chowchurch-staging

### Configuration Verification

| Verification | Result |
|---|---|
| Database schema and constraints | Passed |
| RLS configuration | Passed |
| Effective column-level privileges | Passed |
| Storage bucket configuration | Passed |
| Storage policy configuration | Passed |

### Database Functional and Security Testing

| Test ID | Description | Result |
|---|---|---|
| VP-DB01 | Guest reads published vendor profiles | Passed |
| VP-DB02 | Authenticated profile retrieval | Passed |
| VP-DB03 | Assigned operator updates vendor profile | Passed |
| VP-DB04 | Assigned operator saves valid business hours | Passed |
| VP-DB05 | Invalid business hours are rejected | Passed |
| VP-DB06 | Guest profile update is denied | Passed |
| VP-DB07 | Customer profile update is denied | Passed |
| VP-DB08 | Cross-vendor profile update is denied | Passed |
| VP-DB09 | Protected publication field update is denied | Passed |
| VP-DB10 | Cross-vendor image path is rejected | Passed |

Database tests were performed using simulated PostgreSQL roles and JWT claims. Test writes were executed within rollback transactions.


## 13. Known Limitations and Outstanding Work

- Weekly business hours currently support one opening period per day.
- Overnight opening hours are not supported.
- Business hours do not automatically change the current operating status.
- Image path constraints do not guarantee that the referenced image exists.
- Image content validation and image replacement consistency require further implementation.
- Proposed text length limits and cuisine validation still require database-level enforcement once agreed.


## 14. Vendor Profile Retrieval

### Backend API

- Endpoint: `GET /api/vendors/:vendorId/profile`
- Authentication: Bearer access token.
- Authorization: Assigned vendor operators only.
- Middleware: Reuses the existing `requireVendorOperator` middleware.
- Database access: Uses a user-scoped Supabase client to enforce RLS.

The API retrieves and combines basic vendor information, location, image references and weekly business hours.

### Response Fields

| Field | Description |
|---|---|
| id | Vendor identifier |
| name | Vendor name |
| cuisine | Food category |
| description | Vendor description |
| imagePath | Storage object path |
| imageUrl | Public image URL |
| location | Vendor location information |
| businessHours | Weekly business hours |

Missing images and locations are represented by null values. Missing business hours are displayed as "Not set" rather than "Closed".

### Frontend Implementation

- Implemented an authenticated vendor profile request service.
- Added request timeout, cancellation and basic response validation.
- Implemented a read-only vendor profile page.
- Added loading, error and empty states.
- Reused the existing authentication provider and vendor layout.
- Replaced the vendor profile placeholder route.

### Security

The implementation retains API-level authorization and database-level RLS. No service role key or additional credential storage has been introduced.

### Outstanding Work

- Profile editing and input validation.
- Secure profile updates.
- Image upload and replacement.
- Business hours editing.
- Location map presentation.
- Verification of location access for unpublished vendors.
- Complete functional, authorization and integration testing during the final story review.

## 15. Vendor Profile Editor

### Frontend Implementation

The vendor profile page has been extended from a read-only view to an editable form based on the Figma prototype.

Implemented features include:

- Controlled input fields for vendor name, cuisine and description.
- Separate editable form state and original profile data.
- Local image selection and preview.
- Image MIME type and file size validation.
- Weekly business hours editing.
- Open, Closed and Not set business hours states.
- Client-side field validation and error messages.
- Read-only vendor location map using React Leaflet and OpenStreetMap.
- Responsive two-column layout using the existing application branding.

### Image Handling

Selected images are stored temporarily as File objects. Object URLs are used for local previews and revoked when no longer required.

Supported image types are JPEG, PNG and WebP, with a maximum file size of 5 MiB.

Image selection does not upload files to Supabase Storage or modify existing image references.

### Business Hours

Each weekday supports one opening period.

- Open: Opening and closing times are required.
- Closed: The vendor is explicitly closed for the day.
- Not set: No business hours record has been configured.

Existing business hours records cannot be changed to Not set because database DELETE privileges have not been granted.

Overnight opening periods are not supported.

### Client-side Validation

The form checks required text fields, proposed text length limits, image restrictions and business hours validity.

The proposed text limits are 100 characters for name, 50 for cuisine and 1000 for description, subject to team confirmation.

Client-side validation is intended to improve usability and must not replace server-side validation or database constraints.

### Component Structure

- `VendorProfilePage.jsx`: Profile loading and authentication state.
- `VendorProfileForm.jsx`: Editable fields, form state and validation.
- `VendorLocationMap.jsx`: Read-only location map.
- `vendorProfile.css`: Profile-specific styling.

### Outstanding Work

- Save button and form submission.
- Backend PATCH API and server-side validation.
- Atomic database updates.
- Image upload and replacement.
- Database-level text constraints.
- Preservation of unsaved form changes during token refresh.
- Save feedback and public profile updates.
- Comprehensive functional and security testing.

The profile editor currently supports local editing only. Changes are not persisted to the database.

## 16. Vendor Profile Save Implementation

### Backend API

- Endpoint: `PATCH /api/vendors/:vendorId/profile`
- Authentication: Bearer access token.
- Authorization: Assigned vendor operators only.
- Request body limit: 16 KiB.
- Server-side validation through `vendorProfileValidation.js`.

The API validates editable profile fields, weekly business hours and optional image paths before invoking the database update function.

### Atomic Database Update

Implemented the `update_vendor_profile` PostgreSQL function using SECURITY INVOKER.

The function atomically updates vendor profile fields and inserts or updates configured business hours within a single database transaction.

Existing RLS policies and column-level privileges remain effective.

Migration files:

- `backend/sql/proposals/vendor-profile-save.sql`
- `backend/sql/proposals/vendor-profile-save.rollback.sql`

The RPC has been deployed to staging, and its execution privileges have been verified.

### Image Upload and Replacement

- Reuses the existing authenticated Supabase client.
- Supports JPEG, PNG and WebP images up to 5 MiB.
- Generates unique image paths using UUIDs.
- Uploads new images without overwriting existing objects.
- Verifies image existence before saving the new reference.
- Preserves existing images when no replacement is selected.

Storage uploads and database updates are separate operations. Existing and potentially referenced images are retained to avoid unsafe deletion.

### Frontend Save Workflow

- Added the Save button and form submission handler.
- Converts editable form state into the API request format.
- Prevents invalid and duplicate submissions.
- Disables form controls while saving.
- Reloads profile information after a confirmed save.
- Provides basic success and error feedback.
- Distinguishes confirmed rejection from uncertain save outcomes.
- Avoids resetting the form during ordinary access token refreshes.

### Verification

The basic local integration test passed, including description updates, image upload, business hours changes and successful save feedback.

Comprehensive functional, security and failure recovery testing remains scheduled for the final story review.

### Known Limitations and Outstanding Work

- Database-level text length constraints remain pending team confirmation and implementation.
- Concurrent edits may overwrite previous changes.
- Old and orphaned image cleanup has not been implemented.
- Actual image content validation remains outstanding.
- Direct Supabase writes can bypass Express validation.
- Storage uploads and database updates are not a single atomic operation.
- Public-facing vendor information updates remain outstanding.
- Complete RPC atomicity, authorization and Storage security testing is required before final story acceptance.

## 17. Vendor Profile Save Feedback

### Implementation

- Added unsaved changes detection by comparing normalized form data against the last confirmed profile data.
- Disabled the Save button when no effective changes exist.
- Included image selection and business hours in change detection.
- Cleared previous save feedback when the operator modifies profile information.
- Displayed an unsaved changes indicator.
- Improved saving, success and error feedback.
- Preserved duplicate submission prevention and uncertain save outcome handling.

### Scope

This implementation is limited to the vendor profile management page. Customer-facing interfaces and public vendor API changes are outside the current implementation scope.

### Known Issue — VP-BUG-01

An intermittent profile reload failure was observed after a confirmed successful save, reportedly following an initial vendor login.

The save operation was confirmed, but the subsequent profile reload failed. The existing error handling correctly disabled further editing and instructed the operator to refresh the page.

The issue could not be consistently reproduced during subsequent attempts.

- Workaround: Refresh the profile page.
- Root cause: Not yet identified.
- Status: Deferred to the final story review.

### Remaining Verification

Comprehensive functional testing, authorization testing, database atomicity testing and failure recovery testing will be performed during the final story review.