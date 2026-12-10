-- PANAMBY CRM V39 — auditoria aditiva; não apaga dados existentes.
-- EXECUTAR PRIMEIRO EM AMBIENTE DE TESTE, APÓS BACKUP RESTAURÁVEL.
-- Cria histórico de operações a partir da instalação (não retroativo).
BEGIN;

CREATE TABLE IF NOT EXISTS public.crm_audit_log (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  kind text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE'))
);

CREATE INDEX IF NOT EXISTS crm_audit_log_occurred_at_idx
  ON public.crm_audit_log (occurred_at DESC);

ALTER TABLE public.crm_audit_log ENABLE ROW LEVEL SECURITY;

-- Somente SELECT autenticado, condicionado pela política. Não conceder INSERT ou DELETE.
REVOKE ALL ON TABLE public.crm_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.crm_audit_log TO authenticated;

DROP POLICY IF EXISTS crm_audit_admin_read_v39 ON public.crm_audit_log;
CREATE POLICY crm_audit_admin_read_v39
 ON public.crm_audit_log
 FOR SELECT TO authenticated
 USING ((SELECT public.is_crm_admin()));

CREATE OR REPLACE FUNCTION public.crm_write_audit_v39()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $audit$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.crm_audit_log(actor_id, kind, record_id, action)
      VALUES (auth.uid(), OLD.kind, OLD.record_id::text, TG_OP);
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.data IS NOT DISTINCT FROM OLD.data THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.crm_audit_log(actor_id, kind, record_id, action)
    VALUES (auth.uid(), NEW.kind, NEW.record_id::text, TG_OP);
  RETURN NEW;
END;
$audit$;

REVOKE ALL ON FUNCTION public.crm_write_audit_v39() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS crm_records_audit_v39 ON public.crm_records;
CREATE TRIGGER crm_records_audit_v39
AFTER INSERT OR UPDATE OR DELETE ON public.crm_records
FOR EACH ROW EXECUTE FUNCTION public.crm_write_audit_v39();

COMMIT;

-- Conferência com privilégio do SQL Editor, não substitui o teste com token do Vendedor.
SELECT count(*) AS auditorias_registradas FROM public.crm_audit_log;
