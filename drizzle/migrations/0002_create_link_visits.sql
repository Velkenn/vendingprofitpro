CREATE TABLE public.link_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  visited_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.link_visits TO service_role;

ALTER TABLE public.link_visits ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.record_link_visit(p_slug text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_slug = 'kit' THEN
    INSERT INTO public.link_visits (slug) VALUES ('kit');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_link_visit(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_link_visit(text) TO anon, authenticated;