-- Rollback vendor profile schema extension.
-- WARNING:
-- This removes stored business hours and image references.
-- Back up relevant data before execution.
-- Remove dependent profile APIs and database policies first.

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP TABLE public.vendor_business_hours;

ALTER TABLE public.vendors
DROP CONSTRAINT vendors_image_path_check;

ALTER TABLE public.vendors
DROP COLUMN image_path;

NOTIFY pgrst, 'reload schema';

COMMIT;
