
-- Roll back the vendor status update permissions
-- and automatic timestamp trigger.

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP TRIGGER IF EXISTS vendor_status_set_updated_at
ON public.vendor_status;

DROP FUNCTION IF EXISTS
    public.set_vendor_status_updated_at();

DROP POLICY IF EXISTS
    "Operators can update assigned vendor status"
ON public.vendor_status;

REVOKE UPDATE (status)
ON public.vendor_status
FROM authenticated;

COMMIT;
