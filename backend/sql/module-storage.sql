BEGIN;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_name text,
                            ADD COLUMN IF NOT EXISTS priority text;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS assigned_to text;
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS customer_name text,
                         ADD COLUMN IF NOT EXISTS disposition text,
                         ADD COLUMN IF NOT EXISTS follow_up jsonb;
COMMIT;
