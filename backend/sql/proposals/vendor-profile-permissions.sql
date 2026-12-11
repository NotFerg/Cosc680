-- Vendor profile permissions and row-level security.
-- Run on staging as the database owner after review.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- 1. Grant access to public vendor profile fields.

GRANT SELECT (image_path)
ON public.vendors
TO anon;

GRANT SELECT (cuisine, description, image_path)
ON public.vendors
TO authenticated;

-- 2. Allow updates to editable columns only.

GRANT UPDATE (name, cuisine, description, image_path)
ON public.vendors
TO authenticated;

-- 3. Allow operators to read their assigned vendor,
-- including unpublished vendors.

CREATE POLICY vendor_profile_operator_select
ON public.vendors
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendors.id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 4. Allow operators to update their assigned vendor.

CREATE POLICY vendor_profile_operator_update
ON public.vendors
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendors.id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendors.id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 5. Grant business hours privileges.

GRANT SELECT
ON public.vendor_business_hours
TO anon, authenticated;

GRANT INSERT (
    vendor_id,
    day_of_week,
    opening_time,
    closing_time,
    is_closed
)
ON public.vendor_business_hours
TO authenticated;

GRANT UPDATE (
    opening_time,
    closing_time,
    is_closed
)
ON public.vendor_business_hours
TO authenticated;

-- 6. Allow public access to published vendor hours.

CREATE POLICY vendor_hours_public_select
ON public.vendor_business_hours
FOR SELECT
TO anon, authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendors AS v
        WHERE v.id = vendor_business_hours.vendor_id
          AND v.is_published = true
    )
);

-- 7. Allow operators to read their own vendor hours.

CREATE POLICY vendor_hours_operator_select
ON public.vendor_business_hours
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_business_hours.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 8. Allow operators to insert their own vendor hours.

CREATE POLICY vendor_hours_operator_insert
ON public.vendor_business_hours
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_business_hours.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 9. Allow operators to update their own vendor hours.

CREATE POLICY vendor_hours_operator_update
ON public.vendor_business_hours
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_business_hours.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_business_hours.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

NOTIFY pgrst, 'reload schema';

COMMIT;
