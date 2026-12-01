-- ============================================================
-- DIALOR CALLING — Complete Supabase Schema Setup SQL
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor)
-- ============================================================

-- 1. Ensure users table has correct structure and RLS OFF for service role
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO service_role;

ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'employee';
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'employee'));

-- 2. Add assigned_user_id to leads and tasks (if not exists)
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS follow_up_date date,
  ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL;

-- 3. Add employee_user_id to calls (the column workspaceRoutes uses)
ALTER TABLE public.calls
  ADD COLUMN IF NOT EXISTS employee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lead_id uuid,
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS disposition text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS called_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS provider_call_sid text,
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS duration_seconds integer;

-- 4. Performance indexes
CREATE INDEX IF NOT EXISTS leads_assigned_user_idx ON public.leads (assigned_user_id);
CREATE INDEX IF NOT EXISTS tasks_assigned_user_idx ON public.tasks (assigned_user_id);
CREATE INDEX IF NOT EXISTS calls_employee_user_idx ON public.calls (employee_user_id);

-- 5. Disable RLS on leads, tasks, calls so service_role key can bypass
ALTER TABLE public.leads DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls DISABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.leads TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calls TO service_role;
