BEGIN;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS assigned_to uuid,
  ADD COLUMN IF NOT EXISTS follow_up_time time,
  ADD COLUMN IF NOT EXISTS follow_up_call_id uuid;

ALTER TABLE public.calls
  ADD COLUMN IF NOT EXISTS live_events jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS live_agent_id uuid REFERENCES public.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.sync_lead_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.assigned_to := NEW.assigned_user_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER sync_lead_assignment
BEFORE INSERT OR UPDATE OF assigned_user_id ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.sync_lead_assignment();

UPDATE public.leads AS lead
SET assigned_user_id = employee.id
FROM public.users AS employee
WHERE lead.assigned_user_id IS NULL
  AND lead.assigned_to::text = employee.id::text
  AND employee.role = 'employee';

UPDATE public.leads
SET assigned_to = assigned_user_id
WHERE assigned_user_id IS NOT NULL
  AND assigned_to::text IS DISTINCT FROM assigned_user_id::text;

CREATE OR REPLACE FUNCTION public.save_employee_call_follow_up(
  p_user_id uuid, p_lead_id uuid, p_call_id uuid,
  p_notes text, p_disposition text, p_follow_up_date date, p_follow_up_time time
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.leads
    WHERE id = p_lead_id AND assigned_user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  UPDATE public.calls
    SET notes = p_notes, disposition = p_disposition
    WHERE id = p_call_id AND lead_id = p_lead_id
      AND (user_id = p_user_id OR (user_id IS NULL AND employee_user_id = p_user_id));
  IF NOT FOUND THEN RETURN NULL; END IF;

  UPDATE public.leads
    SET follow_up_date = p_follow_up_date, follow_up_time = p_follow_up_time,
        follow_up_call_id = p_call_id, updated_at = now()
    WHERE id = p_lead_id;
  RETURN pg_catalog.jsonb_build_object('id', p_call_id);
END;
$$;

REVOKE ALL ON FUNCTION public.save_employee_call_follow_up(uuid, uuid, uuid, text, text, date, time)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_employee_call_follow_up(uuid, uuid, uuid, text, text, date, time)
  TO service_role;

COMMIT;
