-- Install collection tracking and vendor-scoped customer details together.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.pickup_orders IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE staff_order_internal.order_numbers
  ADD COLUMN IF NOT EXISTS collected_at timestamptz,
  ADD COLUMN IF NOT EXISTS collection_tracking_since timestamptz;

-- Earlier collections have no reliable event time. Record only the upper
-- bound on those events, never an invented collection or creation time.
UPDATE staff_order_internal.order_numbers AS n
SET collection_tracking_since = statement_timestamp()
FROM public.pickup_orders AS o
WHERE n.order_id = o.id AND o.status = 'collected'
  AND n.collected_at IS NULL AND n.collection_tracking_since IS NULL;

CREATE OR REPLACE FUNCTION staff_order_internal.record_first_collection() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  UPDATE staff_order_internal.order_numbers
  SET collected_at = clock_timestamp()
  WHERE order_id = NEW.id AND collected_at IS NULL AND collection_tracking_since IS NULL;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION staff_order_internal.record_first_collection()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS record_first_pickup_collection ON public.pickup_orders;
CREATE TRIGGER record_first_pickup_collection AFTER UPDATE OF status ON public.pickup_orders
FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM 'collected' AND NEW.status = 'collected')
EXECUTE FUNCTION staff_order_internal.record_first_collection();

CREATE OR REPLACE VIEW public.staff_order_queue WITH (security_barrier = true) AS
SELECT o.vendor_id, o.id, o.status, o.created_at,
       'order-' || lpad(n.display_number::text, 3, '0') AS reference,
       COALESCE((
         SELECT jsonb_agg(jsonb_build_object(
           'item_no', i.item_no, 'name', m.name,
           'quantity', i.quantity, 'unit_price_nzd', i.unit_price_nzd
         ) ORDER BY i.item_no)
         FROM public.order_items AS i
         LEFT JOIN public.menu_items AS m ON m.vendor_id = i.vendor_id AND m.item_no = i.item_no
         WHERE i.order_id = o.id AND i.vendor_id = o.vendor_id
       ), '[]'::jsonb) AS order_items,
       n.collected_at, n.collection_tracking_since,
       COALESCE(NULLIF(btrim(customer.display_name), ''), NULLIF(btrim(account.raw_user_meta_data ->> 'display_name'), '')) AS customer_name,
       COALESCE(NULLIF(account.raw_user_meta_data ->> 'phone', ''), NULLIF(account.phone, '')) AS customer_phone,
       account.email::text AS customer_email
FROM public.pickup_orders AS o
JOIN staff_order_internal.order_numbers AS n ON n.order_id = o.id
LEFT JOIN public.profiles AS customer ON customer.id = o.customer_id
LEFT JOIN auth.users AS account ON account.id = customer.auth_user_id
JOIN public.vendor_staff AS s ON s.vendor_id = o.vendor_id
JOIN public.profiles AS p ON p.id = s.profile_id
WHERE p.auth_user_id = (SELECT auth.uid()) AND p.role = 'operator'
  AND o.status IN ('received', 'preparing', 'ready_for_pickup', 'collected');

NOTIFY pgrst, 'reload schema';
COMMIT;
