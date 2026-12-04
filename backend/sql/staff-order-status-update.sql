-- Run once on staging as the database owner. Direct table UPDATE stays private.
BEGIN;
CREATE FUNCTION public.advance_staff_order_status(p_vendor_id integer, p_order_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  current_status text;
  expected_status text;
  saved jsonb;
BEGIN
  -- Keep the assignment and operator role valid until the order change commits.
  SELECT o.status INTO current_status
  FROM public.pickup_orders AS o
  JOIN public.vendor_staff AS s ON s.vendor_id = o.vendor_id
  JOIN public.profiles AS p ON p.id = s.profile_id
  WHERE o.id = p_order_id AND o.vendor_id = p_vendor_id
    AND p.role = 'operator' AND p.auth_user_id = (SELECT auth.uid())
  FOR UPDATE OF o FOR SHARE OF s, p;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Staff access to this order is required';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('received','preparing','ready_for_pickup','collected') THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Invalid order status';
  END IF;
  expected_status := CASE current_status
    WHEN 'received' THEN 'preparing'
    WHEN 'preparing' THEN 'ready_for_pickup'
    WHEN 'ready_for_pickup' THEN 'collected'
  END;
  IF p_status IS DISTINCT FROM expected_status THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Order cannot advance to that status';
  END IF;

  UPDATE public.pickup_orders SET status = p_status
  WHERE id = p_order_id AND vendor_id = p_vendor_id
  RETURNING jsonb_build_object('id', id, 'status', status) INTO STRICT saved;
  RETURN saved;
END
$$;

REVOKE ALL ON FUNCTION public.advance_staff_order_status(integer, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.advance_staff_order_status(integer, uuid, text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
