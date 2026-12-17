BEGIN;
SET LOCAL lock_timeout = '5s';

GRANT SELECT (description) ON public.menu_items TO authenticated;

CREATE POLICY staff_read_assigned_menus ON public.menu_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.vendor_staff AS s
    JOIN public.profiles AS p ON p.id = s.profile_id
    WHERE s.vendor_id = menu_items.vendor_id
      AND p.auth_user_id = (SELECT auth.uid())
      AND p.role = 'operator'
  ));

CREATE FUNCTION public.create_staff_menu_item(
  p_vendor_id integer, p_name text, p_price_nzd text, p_description text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  item_number integer;
  clean_name text;
  saved jsonb;
BEGIN
  PERFORM 1
  FROM public.vendor_staff AS s
  JOIN public.profiles AS p ON p.id = s.profile_id
  WHERE s.vendor_id = p_vendor_id
    AND p.auth_user_id = (SELECT auth.uid()) AND p.role = 'operator'
  FOR SHARE OF s, p;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Staff access to this vendor is required';
  END IF;

  clean_name := regexp_replace(p_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  IF clean_name IS NULL OR clean_name = '' OR p_price_nzd IS NULL
     OR p_price_nzd !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'A name and a valid NZD price are required';
  END IF;
  IF p_price_nzd::numeric > 21474836.47 THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'The price exceeds the checkout limit';
  END IF;

  -- A separate statement after acquiring the lock takes a fresh Read Committed snapshot.
  PERFORM 1 FROM public.vendors WHERE id = p_vendor_id FOR NO KEY UPDATE;
  SELECT coalesce(max(item_no), 0) INTO item_number
  FROM public.menu_items WHERE vendor_id = p_vendor_id;
  IF item_number = 2147483647 THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'No more item numbers are available for this vendor';
  END IF;

  INSERT INTO public.menu_items (vendor_id, item_no, name, price_nzd, description)
  VALUES (p_vendor_id, item_number + 1, clean_name, p_price_nzd::numeric, nullif(btrim(p_description), ''))
  RETURNING jsonb_build_object(
    'item_no', item_no, 'name', name, 'description', description,
    'price_nzd', price_nzd, 'is_available', is_available
  ) INTO STRICT saved;
  RETURN saved;
EXCEPTION WHEN unique_violation OR serialization_failure THEN
  RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'The item number could not be reserved';
END
$$;

CREATE FUNCTION public.update_staff_menu_item(
  p_vendor_id integer, p_item_no integer, p_changes jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  clean_name text;
  price text;
  saved jsonb;
BEGIN
  PERFORM 1
  FROM public.vendor_staff AS s
  JOIN public.profiles AS p ON p.id = s.profile_id
  WHERE s.vendor_id = p_vendor_id
    AND p.auth_user_id = (SELECT auth.uid()) AND p.role = 'operator'
  FOR SHARE OF s, p;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Staff access to this vendor is required';
  END IF;

  IF p_item_no IS NULL OR p_item_no <= 0 OR jsonb_typeof(p_changes) IS DISTINCT FROM 'object'
     OR p_changes = '{}'::jsonb
     OR p_changes - ARRAY['name', 'description', 'price_nzd', 'is_available'] <> '{}'::jsonb THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Provide an item and supported menu changes';
  END IF;

  IF p_changes ? 'name' THEN
    clean_name := regexp_replace(p_changes->>'name', '^[[:space:]]+|[[:space:]]+$', '', 'g');
    IF jsonb_typeof(p_changes->'name') <> 'string' OR clean_name = '' THEN
      RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Enter an item name';
    END IF;
  END IF;
  IF p_changes ? 'description' AND jsonb_typeof(p_changes->'description') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Enter a valid description';
  END IF;
  IF p_changes ? 'price_nzd' THEN
    price := p_changes->>'price_nzd';
    IF jsonb_typeof(p_changes->'price_nzd') <> 'string' OR price !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' THEN
      RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Enter a valid NZD price';
    END IF;
    IF price::numeric > 21474836.47 THEN
      RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'The price exceeds the checkout limit';
    END IF;
  END IF;
  IF p_changes ? 'is_available' AND jsonb_typeof(p_changes->'is_available') <> 'boolean' THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Availability must be true or false';
  END IF;

  UPDATE public.menu_items AS m
  SET name = CASE WHEN p_changes ? 'name' THEN clean_name ELSE m.name END,
      description = CASE WHEN p_changes ? 'description'
                    THEN nullif(btrim(p_changes->>'description'), '') ELSE m.description END,
      price_nzd = CASE WHEN p_changes ? 'price_nzd' THEN price::numeric ELSE m.price_nzd END,
      is_available = CASE WHEN p_changes ? 'is_available'
                     THEN (p_changes->>'is_available')::boolean ELSE m.is_available END
  WHERE m.vendor_id = p_vendor_id AND m.item_no = p_item_no
  RETURNING jsonb_build_object(
    'item_no', m.item_no, 'name', m.name, 'description', m.description,
    'price_nzd', m.price_nzd, 'is_available', m.is_available
  ) INTO saved;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Menu item not found';
  END IF;
  RETURN saved;
END
$$;

REVOKE ALL ON FUNCTION public.create_staff_menu_item(integer, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_staff_menu_item(integer, integer, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_staff_menu_item(integer, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_staff_menu_item(integer, integer, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
