-- Run once after staff-active-order-queue.sql, as the staging database owner.
BEGIN;
SET LOCAL lock_timeout = '5s';
-- Prevent new submissions from landing between backfill and trigger installation.
LOCK TABLE public.pickup_orders IN SHARE ROW EXCLUSIVE MODE;

CREATE SCHEMA staff_order_internal;
REVOKE ALL ON SCHEMA staff_order_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE staff_order_internal.daily_counters (
  vendor_id integer NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  order_day date NOT NULL,
  last_number smallint NOT NULL CHECK (last_number BETWEEN 1 AND 999),
  PRIMARY KEY (vendor_id, order_day)
);
CREATE TABLE staff_order_internal.order_numbers (
  order_id uuid PRIMARY KEY REFERENCES public.pickup_orders(id) ON DELETE CASCADE,
  display_number smallint NOT NULL CHECK (display_number BETWEEN 1 AND 999)
);
ALTER TABLE staff_order_internal.daily_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_order_internal.order_numbers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA staff_order_internal FROM PUBLIC, anon, authenticated, service_role;

WITH numbered AS (
  SELECT id, row_number() OVER (
    PARTITION BY vendor_id, (created_at AT TIME ZONE 'Pacific/Auckland')::date
    ORDER BY created_at, id
  ) AS ordinal
  FROM public.pickup_orders
)
INSERT INTO staff_order_internal.order_numbers (order_id, display_number)
SELECT id, 1 + (ordinal - 1) % 999 FROM numbered;

INSERT INTO staff_order_internal.daily_counters (vendor_id, order_day, last_number)
SELECT vendor_id, (created_at AT TIME ZONE 'Pacific/Auckland')::date,
       1 + (count(*) - 1) % 999
FROM public.pickup_orders
GROUP BY vendor_id, (created_at AT TIME ZONE 'Pacific/Auckland')::date;

CREATE FUNCTION staff_order_internal.number_inserted_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  allocated smallint;
BEGIN
  INSERT INTO staff_order_internal.daily_counters AS counter (vendor_id, order_day, last_number)
  VALUES (NEW.vendor_id, (NEW.created_at AT TIME ZONE 'Pacific/Auckland')::date, 1)
  ON CONFLICT (vendor_id, order_day) DO UPDATE
    SET last_number = 1 + counter.last_number % 999
  RETURNING last_number INTO allocated;
  INSERT INTO staff_order_internal.order_numbers (order_id, display_number)
  VALUES (NEW.id, allocated);
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION staff_order_internal.number_inserted_order() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER number_inserted_pickup_order AFTER INSERT ON public.pickup_orders
FOR EACH ROW EXECUTE FUNCTION staff_order_internal.number_inserted_order();

-- Owner-rights projection. Both active and collected reads require current
-- assignment to this truck. Internal numbering tables stay private.
CREATE VIEW public.staff_order_queue WITH (security_barrier = true) AS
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
       ), '[]'::jsonb) AS order_items
FROM public.pickup_orders AS o
JOIN staff_order_internal.order_numbers AS n ON n.order_id = o.id
JOIN public.vendor_staff AS s ON s.vendor_id = o.vendor_id
JOIN public.profiles AS p ON p.id = s.profile_id
WHERE p.auth_user_id = (SELECT auth.uid()) AND p.role = 'operator'
  AND o.status IN ('received', 'preparing', 'ready_for_pickup', 'collected');
REVOKE ALL ON public.staff_order_queue FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.staff_order_queue TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
