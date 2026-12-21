-- Run as the database owner after separate approval. Requires vendor-profile-save.sql.
BEGIN;

SET LOCAL lock_timeout = '5s';

GRANT INSERT (vendor_id, latitude, longitude, location_label)
ON public.vendor_locations TO authenticated;

GRANT UPDATE (latitude, longitude, location_label)
ON public.vendor_locations TO authenticated;

CREATE POLICY vendor_location_operator_select
ON public.vendor_locations FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_locations.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

CREATE POLICY vendor_location_operator_insert
ON public.vendor_locations FOR INSERT TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_locations.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

CREATE POLICY vendor_location_operator_update
ON public.vendor_locations FOR UPDATE TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_locations.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_locations.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

CREATE FUNCTION public.set_vendor_location_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := statement_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER vendor_location_set_updated_at
BEFORE UPDATE ON public.vendor_locations
FOR EACH ROW
EXECUTE FUNCTION public.set_vendor_location_updated_at();

REVOKE ALL ON FUNCTION public.set_vendor_location_updated_at()
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.update_vendor_profile_with_location(
    p_vendor_id integer,
    p_name text,
    p_cuisine text,
    p_description text,
    p_business_hours jsonb,
    p_image_path text,
    p_location jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_latitude numeric;
    v_longitude numeric;
    v_updated_id integer;
BEGIN
    -- JSON numbers are finite. Check ranges before coercion to numeric(8,5).
    IF jsonb_typeof(p_location) IS DISTINCT FROM 'object'
        OR jsonb_typeof(p_location -> 'latitude') IS DISTINCT FROM 'number'
        OR jsonb_typeof(p_location -> 'longitude') IS DISTINCT FROM 'number'
        OR (p_location ? 'label' AND jsonb_typeof(p_location -> 'label') IS DISTINCT FROM 'string')
        OR p_location - 'latitude' - 'longitude' - 'label' <> '{}'::jsonb
    THEN
        RAISE EXCEPTION 'Invalid location fields' USING ERRCODE = 'PT400';
    END IF;

    v_latitude := (p_location ->> 'latitude')::numeric;
    v_longitude := (p_location ->> 'longitude')::numeric;
    IF v_latitude NOT BETWEEN -90 AND 90 OR v_longitude NOT BETWEEN -180 AND 180 THEN
        RAISE EXCEPTION 'Location coordinates are out of range' USING ERRCODE = 'PT400';
    END IF;

    v_updated_id := public.update_vendor_profile(
        p_vendor_id, p_name, p_cuisine, p_description, p_business_hours, p_image_path
    );

    INSERT INTO public.vendor_locations AS location (vendor_id, latitude, longitude, location_label)
    VALUES (v_updated_id, v_latitude, v_longitude, COALESCE(p_location ->> 'label', ''))
    ON CONFLICT (vendor_id) DO UPDATE
    SET latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        location_label = COALESCE(p_location ->> 'label', location.location_label);

    RETURN v_updated_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_vendor_profile_with_location(integer, text, text, text, jsonb, text, jsonb)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_vendor_profile_with_location(integer, text, text, text, jsonb, text, jsonb)
TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
