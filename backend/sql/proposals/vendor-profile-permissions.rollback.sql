-- Rollback vendor profile permissions.
-- Review dependent features before execution.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- Remove business hours policies.

DROP POLICY vendor_hours_operator_update
ON public.vendor_business_hours;

DROP POLICY vendor_hours_operator_insert
ON public.vendor_business_hours;

DROP POLICY vendor_hours_operator_select
ON public.vendor_business_hours;

DROP POLICY vendor_hours_public_select
ON public.vendor_business_hours;

-- Remove business hours privileges.

REVOKE UPDATE (
    opening_time,
    closing_time,
    is_closed
)
ON public.vendor_business_hours
FROM authenticated;

REVOKE INSERT (
    vendor_id,
    day_of_week,
    opening_time,
    closing_time,
    is_closed
)
ON public.vendor_business_hours
FROM authenticated;

REVOKE SELECT
ON public.vendor_business_hours
FROM anon, authenticated;

-- Remove vendor profile policies.

DROP POLICY vendor_profile_operator_update
ON public.vendors;

DROP POLICY vendor_profile_operator_select
ON public.vendors;

-- Restore previous column privileges.

REVOKE UPDATE (
    name,
    cuisine,
    description,
    image_path
)
ON public.vendors
FROM authenticated;

REVOKE SELECT (
    cuisine,
    description,
    image_path
)
ON public.vendors
FROM authenticated;

REVOKE SELECT (image_path)
ON public.vendors
FROM anon;

NOTIFY pgrst, 'reload schema';

COMMIT;
