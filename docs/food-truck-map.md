# View Food Trucks on a Map

The public `/map` route opens centred on Christchurch. It uses a responsive Leaflet map with keyboard and zoom controls and visible OpenStreetMap attribution. Visitors can open it without signing in or granting location permission.

The map page loads separately from the main frontend bundle. It requests vendor locations through the existing Express API. Each marker uses the vendor ID, name and saved coordinates. The marker popup shows the vendor name, operating status and a **View Menu** link. Visitors can open the matching menu without signing in, regardless of operating status.

The map uses a shared set of colours, symbols and labels for **Open** (✓), **Closed** (×), **Sold Out** (−) and **Status unavailable** (?). The legend repeats the marker symbols with text labels. Each marker's accessible name includes the vendor name and status, and the popup displays the status in text. A null, missing or unrecognised status uses **Status unavailable**. The existing coordinates and public API contract still apply.

## Staging database access

The database owner approved anonymous reads of the map fields. The staging configuration has column-level `SELECT` grants for `anon` and `authenticated` on the required fields of `vendor_locations` and `vendor_status`. The location RLS policy restricts reads to published vendors. The anonymous status RLS policy also restricts reads to published vendors. The permission change added no write grants.

Express uses the existing staging publishable key. The query filters `vendors.is_published = true` and embeds the two related records using their foreign keys. Staging location labels may be swapped between the two vendors. The API preserves the saved labels, and the map uses `vendors.name` for marker names. Association is by vendor ID.

## API contract

`GET /api/vendors/map` is public. Existing Vendor List, Details and Menu routes retain their response contracts. A successful request returns HTTP `200` and an array shaped like this example.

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
- **Accessibility** — Automated checks cover the map region, marker names and keyboard-control configuration. A full keyboard and screen reader walkthrough, focus order and contrast review remain open.
