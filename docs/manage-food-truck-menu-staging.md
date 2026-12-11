# Manage Food Truck Menu Staging migration runbook

The Menu API requires a staff read policy, authenticated SELECT on `menu_items.description` and two staff write RPCs. Shared database changes require separate approval. Run the steps below on the approved **chowchurch-staging** project only.

## Read-only database checks

Run this script in the Staging Supabase SQL Editor before migration, after migration and after any rollback. Save the results with the release record. It reads catalog metadata and does not call either RPC or read menu records.

```sql
BEGIN READ ONLY;

SELECT current_user AS execution_role,
       pg_get_userbyid(c.relowner) AS menu_table_owner
FROM pg_class AS c
WHERE c.oid = 'public.menu_items'::regclass;

SELECT c.relname AS relation, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class AS c
WHERE c.oid IN ('public.menu_items'::regclass, 'public.vendors'::regclass,
                'public.vendor_staff'::regclass, 'public.profiles'::regclass)
ORDER BY c.relname;

SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS data_type,
       a.attnotnull, a.attidentity, pg_get_expr(d.adbin, d.adrelid) AS default_expression
FROM pg_attribute AS a
LEFT JOIN pg_attrdef AS d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
WHERE a.attrelid = 'public.menu_items'::regclass
  AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY a.attnum;

SELECT conrelid::regclass AS relation, conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN ('public.menu_items'::regclass, 'public.vendor_staff'::regclass)
  AND contype IN ('p', 'f')
ORDER BY 1, 2;

SELECT tgname, pg_get_triggerdef(oid, true) AS definition
FROM pg_trigger
WHERE tgrelid = 'public.menu_items'::regclass AND NOT tgisinternal
ORDER BY tgname;

SELECT r.role_name AS role,
       has_column_privilege(r.role_name, 'public.menu_items', 'description', 'SELECT') AS read_description,
       has_any_column_privilege(r.role_name, 'public.menu_items', 'INSERT') AS direct_insert,
       has_any_column_privilege(r.role_name, 'public.menu_items', 'UPDATE') AS direct_update,
       has_table_privilege(r.role_name, 'public.menu_items', 'DELETE') AS direct_delete
FROM (VALUES ('anon'), ('authenticated')) AS r(role_name);

SELECT tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('menu_items', 'vendors', 'vendor_staff', 'profiles')
ORDER BY tablename, policyname;

SELECT s.signature, p.oid IS NOT NULL AS deployed, p.prosecdef AS security_definer,
       p.proconfig AS function_settings, pg_get_userbyid(p.proowner) AS owner,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute,
       EXISTS (
         SELECT 1
         FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) AS acl
         WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
       ) AS public_execute
FROM (VALUES
  ('public.create_staff_menu_item(integer,text,text,text)'),
  ('public.update_staff_menu_item(integer,integer,jsonb)')
) AS s(signature)
LEFT JOIN pg_proc AS p ON p.oid = to_regprocedure(s.signature)
ORDER BY s.signature;

COMMIT;
```

Before applying the migration, confirm the execution role owns the relevant tables or has equivalent privileges, and the catalog matches the approved baseline. The existing public menu policy limits customer visibility to published vendors. RLS is enabled and unforced on all four tables. The menu key is `(vendor_id, item_no)`, `item_no` has no database generator and `is_available` defaults to true. The established staff identity and assignment policies are present. The menu description column is readable by `anon` and lacks a SELECT grant for `authenticated`. Direct INSERT, UPDATE and DELETE are disabled for both API roles. Neither menu RPC nor the `staff_read_assigned_menus` policy should exist. If the baseline differs, have the database owner reconcile it before applying this migration or its rollback.

After applying it, confirm all of the following.

- `staff_read_assigned_menus` exists as an authenticated SELECT policy using the caller's operator profile and vendor assignment. The existing public policy remains in place.
- `authenticated` can read `description`. `anon` retains its prior read permissions. Direct INSERT, UPDATE and DELETE remain disabled for both roles.
- Both RPCs exist with SECURITY DEFINER, the expected trusted owner and a fixed `search_path` containing `pg_catalog` and `pg_temp` in that order. EXECUTE is true for `authenticated` and false for `anon`, `service_role` and PUBLIC.
- The table constraints, defaults and triggers match the pre-migration record.

## Execution order after approval

1. Record the approved MR SHA, the Staging baseline results, the current frontend and API deployment IDs and the rollback owner. Confirm the feature pipeline and reviewer approval. Coordinate the window before merging to protected `development`, which can automatically deploy to Staging.
2. In the Staging SQL Editor run the complete [forward migration](../backend/sql/staff-menu-management.sql) as one script. It owns its transaction and queues a PostgREST schema reload on commit. Confirm success, then run the read-only catalog checks again. For an error, verify the transaction rolled back and reconcile the baseline before any retry.
3. Release the approved application through the team's `development` workflow after the database checks pass. Verify that the API and frontend deployment IDs match the approved source SHA.
4. Check the public menu, an assigned operator's staff menu and the denied roles. When shared fixture data writes are explicitly approved, verify add, edit and both availability directions using the test vendor. Verify that a saved unavailable item still appears on the public menu with ordering disabled. Record AC1–AC7, the reviewer and deployed SHA.

## Rollback after approval

1. If the new application was already deployed, restore the previous compatible frontend and API deployment pair first. Record the restored IDs. If it was never deployed, the application rollback step is unnecessary.
2. Run the complete [database rollback](../backend/sql/staff-menu-management.rollback.sql). It removes the two new RPCs, the staff read policy and the authenticated `description` grant. Saved menu rows are retained.
3. Repeat the read-only catalog checks. Confirm the pre-migration grant and policy results, both RPCs absent and direct writes still disabled. Recheck public menu reads and existing staff workflows. Keep the release and rollback evidence with the MR.
