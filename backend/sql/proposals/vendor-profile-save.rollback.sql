
-- Rollback atomic vendor profile update function.
-- Remove dependent application functionality before execution.

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.update_vendor_profile(
    integer,
    text,
    text,
    text,
    jsonb,
    text
);

NOTIFY pgrst, 'reload schema';

COMMIT;
