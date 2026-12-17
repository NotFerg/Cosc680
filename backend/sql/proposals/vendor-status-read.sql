
-- Allow assigned vendor operators to read their truck status.
-- Run on staging as the database owner after review.

BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE POLICY "Operators can read assigned vendor status"
ON public.vendor_status
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vendor_staff AS s
        JOIN public.profiles AS p
            ON p.id = s.profile_id
        WHERE s.vendor_id = vendor_status.vendor_id
          AND p.auth_user_id = (SELECT auth.uid())
          AND p.role = 'operator'
    )
);

COMMIT;
