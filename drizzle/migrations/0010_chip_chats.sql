-- Questions to Chip and its answers, kept 90 days so the owner can check whether the answers are right.
-- Written by chip-chat only. People can read their own rows and rate an answer, nothing else.
CREATE TABLE public.chip_chats (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question text NOT NULL,
  answer text NOT NULL,
  finished boolean NOT NULL DEFAULT true, -- false: they left before the answer was complete
  model text,
  rating smallint CHECK (rating IN (-1, 1)), -- thumbs down, thumbs up
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.chip_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own Chip chats" ON public.chip_chats
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_chip_chats_created ON public.chip_chats (created_at);
CREATE INDEX idx_chip_chats_user ON public.chip_chats (user_id);
REVOKE ALL ON public.chip_chats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.chip_chats TO authenticated;
GRANT ALL ON public.chip_chats TO service_role;

-- NULL takes a rating back. Returns false when the chat isn't theirs or is gone.
CREATE FUNCTION public.rate_chip_chat(p_chat uuid, p_rating integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE chip_chats SET rating = p_rating WHERE id = p_chat AND user_id = auth.uid();
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.rate_chip_chat(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rate_chip_chat(uuid, integer) TO authenticated;

CREATE FUNCTION public.delete_old_chip_chats()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM chip_chats WHERE created_at < now() - interval '90 days';
$$;
REVOKE ALL ON FUNCTION public.delete_old_chip_chats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_old_chip_chats() TO service_role;

-- Every night at 08:20 UTC. The privacy policy promises 90 days, so this must fail loudly if it can't be scheduled.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('delete-old-chip-chats', '20 8 * * *', 'SELECT public.delete_old_chip_chats()');
