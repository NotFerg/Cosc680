-- Roll back only if the approved migration was applied over the recorded baseline.
BEGIN;

DROP POLICY wait_estimates_anon_select_published ON public.wait_estimates;
REVOKE SELECT (vendor_id, minutes, updated_at) ON public.wait_estimates FROM anon;

COMMIT;
