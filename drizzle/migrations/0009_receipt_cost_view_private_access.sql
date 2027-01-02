REVOKE ALL ON public.receipt_item_costs FROM PUBLIC,anon;
GRANT SELECT ON public.receipt_item_costs TO authenticated,service_role;