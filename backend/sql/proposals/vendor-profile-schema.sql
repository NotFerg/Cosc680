-- Vendor profile schema extension.
-- Run on staging as the database owner after review.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- 1. Add vendor image reference.

ALTER TABLE public.vendors
ADD COLUMN image_path text;

-- 2. Restrict image paths to the corresponding vendor.

ALTER TABLE public.vendors
ADD CONSTRAINT vendors_image_path_check
CHECK (
    image_path IS NULL
    OR image_path ~ (
        '^' || id::text ||
        '/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
    )
);

-- 3. Create weekly business hours.

CREATE TABLE public.vendor_business_hours (
    vendor_id integer NOT NULL,

    day_of_week smallint NOT NULL,

    opening_time time without time zone,

    closing_time time without time zone,

    is_closed boolean NOT NULL DEFAULT false,

    CONSTRAINT vendor_business_hours_pkey
        PRIMARY KEY (vendor_id, day_of_week),

    CONSTRAINT vendor_business_hours_vendor_id_fkey
        FOREIGN KEY (vendor_id)
        REFERENCES public.vendors(id)
        ON DELETE CASCADE,

    CONSTRAINT vendor_business_hours_day_check
        CHECK (day_of_week BETWEEN 1 AND 7),

    CONSTRAINT vendor_business_hours_time_check
        CHECK (
            (
                is_closed = true
                AND opening_time IS NULL
                AND closing_time IS NULL
            )
            OR
            (
                is_closed = false
                AND opening_time IS NOT NULL
                AND closing_time IS NOT NULL
                AND opening_time < closing_time
            )
        )
);

-- 4. Enable row-level security immediately.

ALTER TABLE public.vendor_business_hours
ENABLE ROW LEVEL SECURITY;

-- 5. Deny access until explicit policies are configured.

REVOKE ALL PRIVILEGES
ON TABLE public.vendor_business_hours
FROM PUBLIC, anon, authenticated, service_role;

-- 6. Document the database fields.

COMMENT ON COLUMN public.vendors.image_path IS
'Relative object path in the vendor-images storage bucket.';

COMMENT ON TABLE public.vendor_business_hours IS
'Weekly business hours in Pacific/Auckland local time.';

COMMENT ON COLUMN public.vendor_business_hours.day_of_week IS
'ISO weekday: 1 = Monday, 7 = Sunday.';

-- 7. Refresh PostgREST schema cache.

NOTIFY pgrst, 'reload schema';

COMMIT;
