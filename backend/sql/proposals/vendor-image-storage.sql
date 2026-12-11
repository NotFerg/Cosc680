-- Vendor profile image storage.
-- Run on staging as the database owner after review.
-- Public images are intended for customer-facing vendor profiles.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- 1. Prerequisite: Create the bucket through Supabase Dashboard.
-- Bucket name: vendor-images
-- Public: true
-- File size limit: 5 MiB (5242880 bytes)
-- Allowed MIME types:
--   image/jpeg
--   image/png
--   image/webp

-- 2. Allow operators to select objects in their assigned vendor folders.
-- Required for image replacement and deletion.

CREATE POLICY vendor_images_operator_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'vendor-images'
    AND EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id::text = (storage.foldername(name))[1]
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 3. Allow operators to upload images to their assigned vendor folders.

CREATE POLICY vendor_images_operator_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'vendor-images'
    AND name ~ '^[0-9]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
    AND EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id::text = (storage.foldername(name))[1]
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 4. Allow operators to replace their own vendor images.

CREATE POLICY vendor_images_operator_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'vendor-images'
    AND EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id::text = (storage.foldername(name))[1]
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
)
WITH CHECK (
    bucket_id = 'vendor-images'
    AND name ~ '^[0-9]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
    AND EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id::text = (storage.foldername(name))[1]
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

-- 5. Allow operators to delete their own vendor images.

CREATE POLICY vendor_images_operator_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'vendor-images'
    AND EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id::text = (storage.foldername(name))[1]
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

COMMIT;
