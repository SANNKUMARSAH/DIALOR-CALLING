BEGIN;

CREATE TABLE IF NOT EXISTS public.calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);

ALTER TABLE public.calls
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS status text,
  ADD COLUMN IF NOT EXISTS called_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS follow_up jsonb,
  ADD COLUMN IF NOT EXISTS disposition text,
  ADD COLUMN IF NOT EXISTS duration_seconds integer,
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS lead_id uuid,
  ADD COLUMN IF NOT EXISTS employee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provider_call_sid text,
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS direction text;

ALTER TABLE public.calls
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN called_at SET DEFAULT now();
CREATE INDEX IF NOT EXISTS calls_provider_call_sid_idx ON public.calls (provider_call_sid);

ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calls FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calls TO service_role;

COMMIT;
