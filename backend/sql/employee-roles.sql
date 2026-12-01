BEGIN;

-- DIALOR reads profile roles through its Express backend.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO service_role;

ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'employee';
ALTER TABLE public.users DROP CONSTRAINT users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'employee'));

ALTER TABLE public.leads ADD COLUMN assigned_user_id uuid
  REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN assigned_user_id uuid
  REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.calls ADD COLUMN employee_user_id uuid
  REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX leads_assigned_user_idx ON public.leads (assigned_user_id);
CREATE INDEX tasks_assigned_user_idx ON public.tasks (assigned_user_id);
CREATE INDEX calls_employee_user_idx ON public.calls (employee_user_id);

COMMIT;
