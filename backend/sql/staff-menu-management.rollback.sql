BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION public.update_staff_menu_item(integer, integer, jsonb);
DROP FUNCTION public.create_staff_menu_item(integer, text, text, text);
DROP POLICY staff_read_assigned_menus ON public.menu_items;
REVOKE SELECT (description) ON public.menu_items FROM authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
