
-- Atomic vendor profile and business hours update.
-- Run on staging as the database owner after review.

BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE FUNCTION public.update_vendor_profile(
    p_vendor_id integer,
    p_name text,
    p_cuisine text,
    p_description text,
    p_business_hours jsonb,
    p_image_path text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_updated_id integer;
BEGIN
    -- 1. Validate required parameters.

    IF p_vendor_id IS NULL OR p_vendor_id < 1 THEN
        RAISE EXCEPTION 'Invalid vendor ID'
            USING ERRCODE = 'PT400';
    END IF;

    IF p_name IS NULL
        OR btrim(p_name) = ''
        OR p_cuisine IS NULL
        OR btrim(p_cuisine) = ''
        OR p_description IS NULL
    THEN
        RAISE EXCEPTION 'Invalid profile fields'
            USING ERRCODE = 'PT400';
    END IF;

    IF p_business_hours IS NULL
        OR jsonb_typeof(p_business_hours) <> 'array'
    THEN
        RAISE EXCEPTION 'Invalid business hours'
            USING ERRCODE = 'PT400';
    END IF;

    IF jsonb_array_length(p_business_hours) > 7 THEN
        RAISE EXCEPTION 'Too many business hours records'
            USING ERRCODE = 'PT400';
    END IF;

    -- 2. Update editable vendor profile fields.
    -- Preserve the existing image when no new path is supplied.

    UPDATE public.vendors
    SET
        name = btrim(p_name),
        cuisine = btrim(p_cuisine),
        description = p_description,
        image_path = COALESCE(p_image_path, image_path)
    WHERE id = p_vendor_id
    RETURNING id INTO v_updated_id;

    -- 3. Reject updates blocked by RLS.

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Staff access to this vendor is required'
            USING ERRCODE = 'PT403';
    END IF;

    -- 4. Insert or update configured business hours.

    INSERT INTO public.vendor_business_hours (
        vendor_id,
        day_of_week,
        opening_time,
        closing_time,
        is_closed
    )
    SELECT
        p_vendor_id,
        hours."dayOfWeek",
        hours."openingTime",
        hours."closingTime",
        hours."isClosed"
    FROM jsonb_to_recordset(p_business_hours) AS hours (
        "dayOfWeek" smallint,
        "openingTime" time without time zone,
        "closingTime" time without time zone,
        "isClosed" boolean
    )
    ON CONFLICT (vendor_id, day_of_week)
    DO UPDATE SET
        opening_time = EXCLUDED.opening_time,
        closing_time = EXCLUDED.closing_time,
        is_closed = EXCLUDED.is_closed;

    -- 5. Return the updated vendor identifier.

    RETURN v_updated_id;
END;
$$;

-- 6. Restrict function execution privileges.

REVOKE ALL ON FUNCTION public.update_vendor_profile(
    integer, text, text, text, jsonb, text
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_vendor_profile(
    integer, text, text, text, jsonb, text
)
TO authenticated;

-- 7. Document the function.

COMMENT ON FUNCTION public.update_vendor_profile(
    integer, text, text, text, jsonb, text
)
IS 'Atomically updates vendor profile fields and configured weekly business hours using caller privileges and RLS.';

NOTIFY pgrst, 'reload schema';

COMMIT;
