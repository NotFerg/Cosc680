CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;

CREATE TABLE public.vendors (
  id integer PRIMARY KEY,
  is_published boolean NOT NULL
);
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  auth_user_id uuid UNIQUE,
  role text NOT NULL CHECK (role IN ('customer', 'operator')),
  UNIQUE (id, role)
);
CREATE TABLE public.vendor_staff (
  vendor_id integer NOT NULL REFERENCES public.vendors(id),
  profile_id uuid NOT NULL,
  required_role text GENERATED ALWAYS AS ('operator'::text) STORED,
  PRIMARY KEY (vendor_id, profile_id),
  FOREIGN KEY (profile_id, required_role) REFERENCES public.profiles(id, role)
);
CREATE TABLE public.menu_items (
  vendor_id integer NOT NULL REFERENCES public.vendors(id),
  item_no integer NOT NULL CHECK (item_no > 0),
  name text NOT NULL CHECK (btrim(name) <> ''),
  price_nzd numeric NOT NULL CHECK (price_nzd::double precision >= 0),
  is_available boolean NOT NULL DEFAULT true,
  description text,
  category text,
  PRIMARY KEY (vendor_id, item_no)
);
CREATE TABLE public.order_items (
  vendor_id integer NOT NULL,
  item_no integer NOT NULL,
  FOREIGN KEY (vendor_id, item_no) REFERENCES public.menu_items(vendor_id, item_no)
);

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT (id, is_published) ON public.vendors TO anon, authenticated;
GRANT SELECT (id, auth_user_id, role) ON public.profiles TO authenticated;
GRANT SELECT (vendor_id, profile_id) ON public.vendor_staff TO authenticated;
GRANT SELECT (vendor_id, item_no, name, price_nzd, is_available, description) ON public.menu_items TO anon;
GRANT SELECT (vendor_id, item_no, name, price_nzd, is_available) ON public.menu_items TO authenticated;

CREATE POLICY published_vendors ON public.vendors FOR SELECT TO anon, authenticated
  USING (is_published);
CREATE POLICY published_menus ON public.menu_items FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = menu_items.vendor_id AND v.is_published));
CREATE POLICY own_profile ON public.profiles FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()));
CREATE POLICY own_assignment ON public.vendor_staff FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = vendor_staff.profile_id AND p.auth_user_id = (SELECT auth.uid()) AND p.role = 'operator'
  ));

INSERT INTO public.vendors VALUES (1, true), (2, false), (3, false), (4, false), (5, true);
INSERT INTO public.profiles VALUES
  ('90000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'operator'),
  ('90000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000002', 'operator'),
  ('90000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000003', 'customer');
INSERT INTO public.vendor_staff (vendor_id, profile_id) VALUES
  (1, '90000000-0000-4000-8000-000000000001'),
  (2, '90000000-0000-4000-8000-000000000002'),
  (3, '90000000-0000-4000-8000-000000000001'),
  (4, '90000000-0000-4000-8000-000000000001'),
  (5, '90000000-0000-4000-8000-000000000001');
INSERT INTO public.menu_items VALUES
  (1, 1, 'Soup', 5, false, 'Miso', 'Existing category'),
  (2, 1, 'Private second menu', 7, true, null, null),
  (2, 9, 'Another private item', 9, false, null, null),
  (3, 1, 'Own unpublished menu', 2, false, 'Draft', null),
  (4, 2147483647, 'Counter exhausted', 0, true, null, null);
INSERT INTO public.order_items VALUES (1, 1);
