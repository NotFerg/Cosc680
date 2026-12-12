
-- Remove the operator-specific vendor status read policy.

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS
    "Operators can read assigned vendor status"
ON public.vendor_status;

COMMIT;
