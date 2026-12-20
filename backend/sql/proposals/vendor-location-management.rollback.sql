-- Roll back the Location write surface after removing its application caller.
BEGIN;

SET LOCAL lock_timeout = '5s';

DROP FUNCTION public.update_vendor_profile_with_location(integer, text, text, text, jsonb, text, jsonb);

DROP TRIGGER vendor_location_set_updated_at ON public.vendor_locations;
DROP FUNCTION public.set_vendor_location_updated_at();

DROP POLICY vendor_location_operator_update ON public.vendor_locations;
DROP POLICY vendor_location_operator_insert ON public.vendor_locations;
DROP POLICY vendor_location_operator_select ON public.vendor_locations;

REVOKE UPDATE (latitude, longitude, location_label)
ON public.vendor_locations FROM authenticated;

REVOKE INSERT (vendor_id, latitude, longitude, location_label)
ON public.vendor_locations FROM authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
