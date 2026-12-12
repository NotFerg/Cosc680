
-- Allow assigned vendor operators to update their truck status.
-- Run on staging as the database owner after review.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- 1. Grant column-level update permission.

GRANT UPDATE (status)
ON public.vendor_status
TO authenticated;

-- 2. Restrict updates to assigned vendor operators.

CREATE POLICY "Operators can update assigned vendor status"
ON public.vendor_status
FOR UPDATE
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
)
WITH CHECK (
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

-- 3. Maintain the update timestamp automatically.

CREATE FUNCTION public.set_vendor_status_updated_at()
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

-- 4. Register the timestamp trigger.

CREATE TRIGGER vendor_status_set_updated_at
BEFORE UPDATE ON public.vendor_status
FOR EACH ROW
EXECUTE FUNCTION public.set_vendor_status_updated_at();

REVOKE ALL ON FUNCTION
    public.set_vendor_status_updated_at()
FROM PUBLIC, anon, authenticated;

COMMIT;
