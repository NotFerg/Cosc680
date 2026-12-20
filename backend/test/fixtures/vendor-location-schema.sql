CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE TABLE public.vendors (
  id integer PRIMARY KEY, name text NOT NULL, cuisine text NOT NULL,
  description text NOT NULL DEFAULT '', is_published boolean NOT NULL
);
CREATE TABLE public.profiles (
  id integer PRIMARY KEY, auth_user_id uuid NOT NULL, role text NOT NULL
);
CREATE TABLE public.vendor_staff (
  vendor_id integer REFERENCES public.vendors(id), profile_id integer REFERENCES public.profiles(id),
  PRIMARY KEY (vendor_id, profile_id)
);
CREATE TABLE public.vendor_locations (
  vendor_id integer PRIMARY KEY REFERENCES public.vendors(id),
  latitude numeric(8,5) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(8,5) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location_label text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_staff ENABLE ROW LEVEL SECURITY;

GRANT SELECT (id, name, cuisine, description, is_published) ON public.vendors TO anon, authenticated;
GRANT SELECT (id, auth_user_id, role) ON public.profiles TO authenticated;
GRANT SELECT (vendor_id, profile_id) ON public.vendor_staff TO authenticated;
GRANT SELECT (vendor_id, latitude, longitude, location_label) ON public.vendor_locations TO anon, authenticated;
CREATE POLICY published_vendors ON public.vendors FOR SELECT TO anon, authenticated USING (is_published);
CREATE POLICY own_profile ON public.profiles FOR SELECT TO authenticated USING (auth_user_id = auth.uid());
CREATE POLICY own_assignments ON public.vendor_staff FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = profile_id AND p.auth_user_id = auth.uid())
);
CREATE POLICY published_locations ON public.vendor_locations FOR SELECT TO anon, authenticated USING (
  EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.is_published)
);
INSERT INTO public.vendors (id, name, cuisine, is_published) VALUES
  (1, 'First Truck', 'Fusion', true), (2, 'Other Truck', 'Fusion', true),
  (3, 'Unpublished Truck', 'Fusion', false), (4, 'Unpublished fixture', 'Fusion', false);
INSERT INTO public.profiles VALUES
  (1, '80000000-0000-4000-8000-000000000001', 'operator'),
  (2, '80000000-0000-4000-8000-000000000002', 'operator'),
  (3, '80000000-0000-4000-8000-000000000003', 'customer');
INSERT INTO public.vendor_staff VALUES (1, 1), (2, 2), (3, 1), (4, 1), (1, 3);
INSERT INTO public.vendor_locations (vendor_id, latitude, longitude, location_label)
VALUES (2, -43.5, 172.6, 'Harbour'), (3, 0, 0, 'Private location');
