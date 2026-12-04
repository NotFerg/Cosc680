-- Run once on the staging project as the database owner.
-- An employee can see queue fields for assigned vendors without receiving
-- any additional SELECT privileges on customer orders, order lines or menus.
BEGIN;
SET LOCAL lock_timeout = '5s';

GRANT SELECT (vendor_id, profile_id) ON public.vendor_staff TO authenticated;
CREATE POLICY staff_read_own_assignments ON public.vendor_staff
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = vendor_staff.profile_id
      AND p.auth_user_id = (SELECT auth.uid())
      AND p.role = 'operator'
  ));

-- This owner-rights view enforces the caller's identity within its definition.
-- Its security barrier keeps caller predicates outside the authorization filter.
CREATE VIEW public.staff_active_order_queue WITH (security_barrier = true) AS
SELECT o.vendor_id, o.id, o.status, o.created_at,
       COALESCE((
         SELECT jsonb_agg(jsonb_build_object(
           'item_no', i.item_no,
           'name', m.name,
           'quantity', i.quantity,
           'unit_price_nzd', i.unit_price_nzd
         ) ORDER BY i.item_no)
         FROM public.order_items AS i
         LEFT JOIN public.menu_items AS m
           ON m.vendor_id = i.vendor_id AND m.item_no = i.item_no
         WHERE i.vendor_id = o.vendor_id AND i.order_id = o.id
       ), '[]'::jsonb) AS order_items
FROM public.pickup_orders AS o
JOIN public.vendor_staff AS s ON s.vendor_id = o.vendor_id
JOIN public.profiles AS p ON p.id = s.profile_id
WHERE p.auth_user_id = (SELECT auth.uid())
  AND p.role = 'operator'
  AND o.status IN ('received', 'preparing', 'ready_for_pickup');

REVOKE ALL ON public.staff_active_order_queue FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.staff_active_order_queue TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
