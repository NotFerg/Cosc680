-- Rollback vendor image storage policies.
-- WARNING:
-- Back up any required images before removing storage resources.
-- Remove objects and the bucket through the Storage API or Dashboard.
-- Do not delete storage.objects records directly using SQL.

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP POLICY vendor_images_operator_delete
ON storage.objects;

DROP POLICY vendor_images_operator_update
ON storage.objects;

DROP POLICY vendor_images_operator_insert
ON storage.objects;

DROP POLICY vendor_images_operator_select
ON storage.objects;

COMMIT;
