# Shared Vendor Layout

## Overview

The shared vendor layout provides a reusable foundation for vendor management pages based on the high-fidelity prototype.

It includes shared branding, sidebar navigation, responsive styling and a dynamic content area using React Router's Outlet.

## Shared Components

| File | Responsibility |
|---|---|
| `frontend/src/layouts/VendorLayout.jsx` | Shared layout and dynamic page content |
| `frontend/src/layouts/VendorLayout.css` | Shared layout and responsive styling |
| `frontend/src/components/VendorSidebar.jsx` | Vendor branding and navigation |
| `frontend/src/components/VendorPagePlaceholder.jsx` | Temporary content for pages under development |

## Vendor Routes

| Route | Page |
|---|---|
| `/vendors/:vendorId/dashboard` | Dashboard |
| `/vendors/:vendorId/profile` | Vendor Profile |
| `/vendors/:vendorId/status` | Operating Status |
| `/vendors/:vendorId/manage-menu` | Menu Management |
| `/vendors/:vendorId/dashboard/:orderId` | Order details and forward-only status updates |
| `/vendors/:vendorId/orders` | Redirect to Dashboard for existing bookmarks |

The public customer menu route remains `/vendors/:vendorId/menu`.

The Dashboard defaults to today's orders in Pacific/Auckland time. Choose a date to list orders placed that day. Search matches the displayed order ID or customer name in either name order. Select Status to clear the status filter. Search and status only narrow the rows, while the cards summarise the selected day. New Orders counts received orders placed that day. Daily Sales counts only collected orders and assigns their saved totals to the original Auckland order date. A later pickup updates the original day's sales, even when the collection timestamp is missing.

The authorised staff queue uses `?list=dashboard` for current orders and recent collections. Selecting an earlier day adds `&history=1&date=YYYY-MM-DD` to fetch only that Auckland order day. Older clients can still request unfiltered history. A confirmed status update replaces the local order status without reloading the entire list. Refresh retrieves the latest orders from the server. See [collection tracking](../backend/sql/proposals/staff-dashboard-collections.sql) for the database rollout and handling of older collections.

## Implementing a Vendor Page

Team members should implement their own page components and replace the corresponding VendorPagePlaceholder in App.jsx.

The page component should contain only page-specific content and business logic. The shared sidebar and layout are provided automatically by VendorLayout.

The vendor ID can be obtained using React Router's useParams hook. Vendor IDs should not be hard-coded.

## Styling

Reuse the existing theme variables:

- `--chow-cream`
- `--chow-red`
- `--chow-brown`

The shared layout uses Albert Sans for body text and Bagel Fat One for page headings.

Page-specific styles should be scoped to avoid affecting other vendor pages or customer pages.

## Authentication and Authorization

Vendor management routes require authentication through ProtectedRoute.

Vendor-specific authorization must be enforced by the backend and applicable database RLS policies. Authentication alone does not establish permission to manage a particular vendor.

## Verification

- Manual vendor navigation testing passed.
- Frontend regression tests: 230/230 passed.
- Frontend production build passed.

Individual vendor business functionality is outside the scope of the shared layout.
