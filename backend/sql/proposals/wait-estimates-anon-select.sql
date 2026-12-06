-- Apply only after approval to expose these columns for all published vendors,
-- including raw values the application might treat as stale.
BEGIN;

CREATE POLICY wait_estimates_anon_select_published
ON public.wait_estimates
FOR SELECT TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.vendors AS vendor
    WHERE vendor.id = wait_estimates.vendor_id
      AND vendor.is_published IS TRUE
  )
);

GRANT SELECT (vendor_id, minutes, updated_at) ON public.wait_estimates TO anon;

COMMIT;
