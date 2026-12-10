-- Panamby CRM V40: Limpeza Segura, exclusivamente para Administrador.
-- INSTALAR SOMENTE DEPOIS DE BACKUP COMPLETO E TESTES NUM PROJETO SEPARADO.
-- ESTE ARQUIVO DEFINE FUNÇÕES; NÃO EXECUTA NENHUMA EXCLUSÃO AUTOMATICAMENTE.
-- Não há operação de limpeza global: apenas uma categoria por chamada.
BEGIN;

CREATE OR REPLACE FUNCTION public.crm_cleanup_preview_v40(p_category text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $body$
DECLARE
  v_kinds text[];
  v_count bigint;
  v_signature text;
  v_dependencies bigint := 0;
BEGIN
  IF auth.uid() IS NULL OR (SELECT public.is_crm_admin()) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Apenas Administradores autorizados podem consultar limpeza.' USING ERRCODE = '42501';
  END IF;

  CASE p_category
    WHEN 'vendas' THEN v_kinds := ARRAY['vendas'];
    WHEN 'apuracao' THEN v_kinds := ARRAY['apuracaoLinhas','apuracaoMetas'];
    WHEN 'followups' THEN v_kinds := ARRAY['followups'];
    WHEN 'pipelineStages' THEN v_kinds := ARRAY['pipelineStages'];
    WHEN 'clientes' THEN v_kinds := ARRAY['clientes'];
    ELSE RAISE EXCEPTION 'Categoria inválida.' USING ERRCODE = '22023';
  END CASE;

  SELECT count(*),
         md5(coalesce(string_agg(
            md5(concat_ws('|', kind, record_id::text, version::text, data::text)),
            E'\n' ORDER BY kind, record_id::text), ''))
    INTO v_count, v_signature
    FROM public.crm_records
    WHERE kind = ANY(v_kinds);

  -- Jamais deixar clientes órfãos: bloquear exclusão caso registros relacionados existam.
  IF p_category = 'clientes' THEN
    SELECT count(*) INTO v_dependencies
    FROM public.crm_records child
    WHERE child.kind = ANY(ARRAY['vendas','followups','pipelineStages'])
      AND (
         (child.data->>'clienteId') IN
            (SELECT customer.record_id::text FROM public.crm_records customer WHERE customer.kind='clientes')
         OR
         (child.kind='vendas' AND (child.data->>'codigoCliente') IN
            (SELECT customer.data->>'codigo' FROM public.crm_records customer WHERE customer.kind='clientes'))
      );
  END IF;

  RETURN jsonb_build_object(
    'category', p_category,
    'count', v_count,
    'signature', v_signature,
    'blocked', v_dependencies > 0,
    'linked_count', v_dependencies,
    'confirmation', 'EXCLUIR ' || p_category || ' ' || v_count
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.crm_cleanup_preview_v40(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_cleanup_preview_v40(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.crm_cleanup_execute_v40(
  p_category text,
  p_expected_count bigint,
  p_expected_signature text,
  p_confirmation text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $body$
DECLARE
  v_kinds text[];
  v_count bigint;
  v_signature text;
  v_dependencies bigint := 0;
  v_deleted bigint;
BEGIN
  IF auth.uid() IS NULL OR (SELECT public.is_crm_admin()) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Acesso negado: somente Administrador autorizado.' USING ERRCODE = '42501';
  END IF;

  CASE p_category
    WHEN 'vendas' THEN v_kinds := ARRAY['vendas'];
    WHEN 'apuracao' THEN v_kinds := ARRAY['apuracaoLinhas','apuracaoMetas'];
    WHEN 'followups' THEN v_kinds := ARRAY['followups'];
    WHEN 'pipelineStages' THEN v_kinds := ARRAY['pipelineStages'];
    WHEN 'clientes' THEN v_kinds := ARRAY['clientes'];
    ELSE RAISE EXCEPTION 'Categoria inválida.' USING ERRCODE = '22023';
  END CASE;

  IF p_expected_count IS NULL OR p_expected_count <= 0
     OR p_expected_signature IS NULL OR p_expected_signature !~ '^[a-f0-9]{32}
    RAISE EXCEPTION 'Prévia ausente ou inválida.' USING ERRCODE = '22023';
  END IF;

  -- Impede gravadores concorrentes de modificar a tabela entre a conferência e o DELETE.
  LOCK TABLE public.crm_records IN SHARE ROW EXCLUSIVE MODE;

  SELECT count(*),
         md5(coalesce(string_agg(
            md5(concat_ws('|', kind, record_id::text, version::text, data::text)),
            E'\n' ORDER BY kind, record_id::text), ''))
    INTO v_count, v_signature
    FROM public.crm_records
    WHERE kind = ANY(v_kinds);

  IF v_count <> p_expected_count OR v_signature <> p_expected_signature THEN
    RAISE EXCEPTION 'A base mudou desde a prévia. Atualize e revise antes de excluir.' USING ERRCODE = '40001';
  END IF;

  IF p_confirmation IS DISTINCT FROM ('EXCLUIR ' || p_category || ' ' || v_count) THEN
    RAISE EXCEPTION 'Frase de confirmação incorreta.' USING ERRCODE = '22023';
  END IF;

  IF p_category = 'clientes' THEN
    SELECT count(*) INTO v_dependencies
    FROM public.crm_records child
    WHERE child.kind = ANY(ARRAY['vendas','followups','pipelineStages'])
      AND (
         (child.data->>'clienteId') IN
            (SELECT customer.record_id::text FROM public.crm_records customer WHERE customer.kind='clientes')
         OR
         (child.kind='vendas' AND (child.data->>'codigoCliente') IN
            (SELECT customer.data->>'codigo' FROM public.crm_records customer WHERE customer.kind='clientes'))
      );
    IF v_dependencies > 0 THEN
      RAISE EXCEPTION 'Limpeza de clientes bloqueada: existem registros vinculados.' USING ERRCODE = '23503';
    END IF;
  END IF;

  DELETE FROM public.crm_records WHERE kind = ANY(v_kinds);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> v_count THEN
    RAISE EXCEPTION 'Quantidade excluída difere da prévia; transação revertida.' USING ERRCODE = '40001';
  END IF;

  RETURN jsonb_build_object('category', p_category, 'deleted', v_deleted);
END;
$body$;

REVOKE ALL ON FUNCTION public.crm_cleanup_execute_v40(text,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_cleanup_execute_v40(text,bigint,text,text) TO authenticated;

COMMIT;

-- Não há SELECT/DELETE/DROP de dados neste arquivo após a criação das funções.
 THEN
    RAISE EXCEPTION 'Prévia ausente ou inválida.' USING ERRCODE = '22023';
  END IF;

  -- Impede gravadores concorrentes de modificar a tabela entre a conferência e o DELETE.
  LOCK TABLE public.crm_records IN SHARE ROW EXCLUSIVE MODE;

  SELECT count(*),
         md5(coalesce(string_agg(
            md5(concat_ws('|', kind, record_id::text, version::text, data::text)),
            E'\n' ORDER BY kind, record_id::text), ''))
    INTO v_count, v_signature
    FROM public.crm_records
    WHERE kind = ANY(v_kinds);

  IF v_count <> p_expected_count OR v_signature <> p_expected_signature THEN
    RAISE EXCEPTION 'A base mudou desde a prévia. Atualize e revise antes de excluir.' USING ERRCODE = '40001';
  END IF;

  IF p_confirmation IS DISTINCT FROM ('EXCLUIR ' || p_category || ' ' || v_count) THEN
    RAISE EXCEPTION 'Frase de confirmação incorreta.' USING ERRCODE = '22023';
  END IF;

  IF p_category = 'clientes' THEN
    SELECT count(*) INTO v_dependencies
    FROM public.crm_records child
    WHERE child.kind = ANY(ARRAY['vendas','followups','pipelineStages'])
      AND (
         (child.data->>'clienteId') IN
            (SELECT customer.record_id::text FROM public.crm_records customer WHERE customer.kind='clientes')
         OR
         (child.kind='vendas' AND (child.data->>'codigoCliente') IN
            (SELECT customer.data->>'codigo' FROM public.crm_records customer WHERE customer.kind='clientes'))
      );
    IF v_dependencies > 0 THEN
      RAISE EXCEPTION 'Limpeza de clientes bloqueada: existem registros vinculados.' USING ERRCODE = '23503';
    END IF;
  END IF;

  DELETE FROM public.crm_records WHERE kind = ANY(v_kinds);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> v_count THEN
    RAISE EXCEPTION 'Quantidade excluída difere da prévia; transação revertida.' USING ERRCODE = '40001';
  END IF;

  RETURN jsonb_build_object('category', p_category, 'deleted', v_deleted);
END;
$body$;

REVOKE ALL ON FUNCTION public.crm_cleanup_execute_v40(text,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_cleanup_execute_v40(text,bigint,text,text) TO authenticated;

COMMIT;

-- Não há SELECT/DELETE/DROP de dados neste arquivo após a criação das funções.
