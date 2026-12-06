\set ON_ERROR_STOP on
SET plpgsql.check_asserts = on;

DO $$ BEGIN
  ASSERT current_database() = 'ac2_permissions_test', 'Use a throwaway AC2 database';
END $$;

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;

CREATE TABLE public.vendors (
  id integer PRIMARY KEY,
  is_published boolean NOT NULL
);

CREATE TABLE public.wait_estimates (
  vendor_id integer PRIMARY KEY REFERENCES public.vendors(id),
  minutes integer NOT NULL CHECK (minutes >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wait_estimates ENABLE ROW LEVEL SECURITY;
GRANT SELECT (id, is_published) ON public.vendors TO anon;
CREATE POLICY published_vendors ON public.vendors FOR SELECT TO anon USING (is_published IS TRUE);
CREATE POLICY authenticated_read ON public.wait_estimates FOR SELECT TO authenticated USING (true);

INSERT INTO public.vendors VALUES (101, true), (102, true), (103, false);
INSERT INTO public.wait_estimates (vendor_id, minutes) VALUES (101, 12), (102, 0), (103, 7);

DO $$ BEGIN
  ASSERT NOT has_any_column_privilege('anon', 'public.wait_estimates', 'SELECT');
  ASSERT NOT has_any_column_privilege('authenticated', 'public.wait_estimates', 'SELECT');
END $$;

\ir ../../sql/proposals/wait-estimates-anon-select.sql

DO $$ BEGIN
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.wait_estimates'::regclass);
  ASSERT NOT has_table_privilege('anon', 'public.wait_estimates', 'SELECT');
  ASSERT NOT has_any_column_privilege('authenticated', 'public.wait_estimates', 'SELECT');
  ASSERT NOT has_any_column_privilege('anon', 'public.wait_estimates', 'INSERT');
  ASSERT NOT has_any_column_privilege('anon', 'public.wait_estimates', 'UPDATE');
  ASSERT NOT has_table_privilege('anon', 'public.wait_estimates', 'DELETE,TRUNCATE');
END $$;

SET ROLE anon;
DO $$ BEGIN
  ASSERT current_user = 'anon';
  ASSERT (SELECT array_agg(vendor_id ORDER BY vendor_id) FROM public.wait_estimates) = ARRAY[101, 102];
  ASSERT (SELECT array_agg(minutes ORDER BY vendor_id) FROM public.wait_estimates) = ARRAY[12, 0];
  ASSERT (SELECT count(updated_at) FROM public.wait_estimates) = 2;
END $$;
RESET ROLE;

UPDATE public.vendors SET is_published = false WHERE id = 101;
SET ROLE anon;
DO $$ BEGIN
  ASSERT (SELECT array_agg(vendor_id ORDER BY vendor_id) FROM public.wait_estimates) = ARRAY[102];
END $$;
RESET ROLE;

\ir ../../sql/proposals/wait-estimates-anon-select.rollback.sql

DO $$ BEGIN
  ASSERT NOT has_any_column_privilege('anon', 'public.wait_estimates', 'SELECT');
  ASSERT NOT has_any_column_privilege('authenticated', 'public.wait_estimates', 'SELECT');
  ASSERT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                AND tablename = 'wait_estimates' AND policyname = 'authenticated_read');
  ASSERT NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                    AND tablename = 'wait_estimates' AND policyname = 'wait_estimates_anon_select_published');
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.wait_estimates'::regclass);
END $$;

SET ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM minutes FROM public.wait_estimates;
    RAISE EXCEPTION 'Anonymous SELECT should have failed after rollback';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END $$;
RESET ROLE;

SELECT 'AC2 permission and rollback checks passed' AS result;
