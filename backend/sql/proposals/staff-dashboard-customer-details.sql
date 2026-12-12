-- Apply after staff-dashboard-collections.sql. Preserve the operator and vendor checks.
BEGIN;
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
       customer.display_name AS customer_name,
       account.raw_user_meta_data ->> 'phone' AS customer_phone,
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
