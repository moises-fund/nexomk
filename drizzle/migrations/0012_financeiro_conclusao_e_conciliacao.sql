-- ===== Orders: the payable/receivable is generated on conclusion, together with the stock posting =====
DO $mig$
DECLARE v_def text; v_new text;
BEGIN
 SELECT pg_get_functiondef('public.change_order_status(uuid,uuid,text,text)'::regprocedure) INTO v_def;
 v_new := regexp_replace(v_def, 'IF _status = ''confirmado'' THEN(\s+)PERFORM public\.finance_post_order', 'IF _status = ''concluido'' THEN\1PERFORM public.finance_post_order');
 IF v_new = v_def THEN RAISE EXCEPTION 'change_order_status: finance step not found'; END IF;
 v_new := replace(v_new, 'Finance integration: confirming generates', 'Finance integration: concluding generates');
 EXECUTE v_new;

 SELECT pg_get_functiondef('public.finance_post_order(uuid,uuid)'::regprocedure) INTO v_def;
 v_new := replace(v_def, 'v_ped.status NOT IN (''confirmado'',''em_processamento'',''concluido'')', 'v_ped.status <> ''concluido''');
 IF v_new = v_def THEN RAISE EXCEPTION 'finance_post_order: status rule not found'; END IF;
 v_new := replace(v_new, 'Somente pedidos confirmados geram contas financeiras.', 'Somente pedidos concluídos geram contas financeiras.');
 EXECUTE v_new;
END $mig$;

-- ===== Permissions for bank reconciliation =====
INSERT INTO public.permissoes(modulo, acao)
SELECT 'conciliacao-bancaria', a FROM unnest(ARRAY['visualizar','criar','editar','excluir','aprovar','cancelar','baixar','estornar']) a
WHERE NOT EXISTS (SELECT 1 FROM public.permissoes p WHERE p.modulo = 'conciliacao-bancaria' AND p.acao = a);

-- Profiles that already hold every earlier permission (administrators) receive the new ones.
INSERT INTO public.perfil_permissoes(perfil_id, permissao_id)
SELECT pf.id, p.id FROM public.perfis pf CROSS JOIN public.permissoes p
WHERE p.modulo = 'conciliacao-bancaria'
 AND NOT EXISTS (SELECT 1 FROM public.permissoes o WHERE o.modulo <> 'conciliacao-bancaria'
  AND NOT EXISTS (SELECT 1 FROM public.perfil_permissoes pp WHERE pp.perfil_id = pf.id AND pp.permissao_id = o.id))
 AND NOT EXISTS (SELECT 1 FROM public.perfil_permissoes pp WHERE pp.perfil_id = pf.id AND pp.permissao_id = p.id);

-- ===== Tables =====
CREATE TABLE public.extrato_importacoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 conta_bancaria_id uuid NOT NULL,
 conta_nome text NOT NULL DEFAULT '',
 arquivo_nome text NOT NULL DEFAULT '' CHECK (length(arquivo_nome) <= 200),
 quantidade_lancamentos integer NOT NULL DEFAULT 0 CHECK (quantidade_lancamentos >= 0),
 quantidade_duplicados integer NOT NULL DEFAULT 0 CHECK (quantidade_duplicados >= 0),
 periodo_inicio date,
 periodo_fim date,
 total_entradas numeric(14,2) NOT NULL DEFAULT 0,
 total_saidas numeric(14,2) NOT NULL DEFAULT 0,
 chave_idempotencia uuid NOT NULL,
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (empresa_id, numero),
 UNIQUE (empresa_id, chave_idempotencia),
 CONSTRAINT extrato_importacoes_conta_fk FOREIGN KEY (conta_bancaria_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX extrato_importacoes_conta_idx ON public.extrato_importacoes (conta_bancaria_id, empresa_id);

CREATE TABLE public.extrato_lancamentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 importacao_id uuid NOT NULL,
 conta_bancaria_id uuid NOT NULL,
 linha integer NOT NULL CHECK (linha > 0),
 data_lancamento date NOT NULL,
 descricao text NOT NULL DEFAULT '' CHECK (length(descricao) <= 300),
 documento text NOT NULL DEFAULT '' CHECK (length(documento) <= 60),
 sentido smallint NOT NULL CHECK (sentido IN (1, -1)),
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 -- Fingerprint of the bank line (date, direction, value, text and its occurrence in the file): the same line is never imported twice.
 impressao text NOT NULL,
 status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','conciliado','ignorado')),
 conciliado_em timestamptz,
 conciliado_por uuid,
 conciliado_por_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (empresa_id, conta_bancaria_id, impressao),
 CONSTRAINT extrato_lancamentos_importacao_fk FOREIGN KEY (importacao_id, empresa_id) REFERENCES public.extrato_importacoes(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT extrato_lancamentos_conta_fk FOREIGN KEY (conta_bancaria_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX extrato_lancamentos_lista_idx ON public.extrato_lancamentos (empresa_id, conta_bancaria_id, status, data_lancamento);
CREATE INDEX extrato_lancamentos_importacao_idx ON public.extrato_lancamentos (importacao_id, empresa_id);
CREATE INDEX extrato_lancamentos_conta_idx ON public.extrato_lancamentos (conta_bancaria_id, empresa_id);

CREATE TABLE public.extrato_conciliacoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 lancamento_id uuid NOT NULL,
 movimento_id uuid NOT NULL REFERENCES public.financeiro_movimentos(id) ON DELETE RESTRICT,
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 -- A financial movement is reconciled with at most one bank line.
 UNIQUE (movimento_id),
 CONSTRAINT extrato_conciliacoes_lancamento_fk FOREIGN KEY (lancamento_id, empresa_id) REFERENCES public.extrato_lancamentos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX extrato_conciliacoes_lancamento_idx ON public.extrato_conciliacoes (lancamento_id, empresa_id);

-- ===== Grants and row-level security: read-only for users =====
GRANT SELECT ON public.extrato_importacoes, public.extrato_lancamentos, public.extrato_conciliacoes TO authenticated;
GRANT ALL ON public.extrato_importacoes, public.extrato_lancamentos, public.extrato_conciliacoes TO service_role;
ALTER TABLE public.extrato_importacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extrato_lancamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extrato_conciliacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY extrato_importacoes_read ON public.extrato_importacoes FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.allowed_companies('conciliacao-bancaria','visualizar')));
CREATE POLICY extrato_lancamentos_read ON public.extrato_lancamentos FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.allowed_companies('conciliacao-bancaria','visualizar')));
CREATE POLICY extrato_conciliacoes_read ON public.extrato_conciliacoes FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.allowed_companies('conciliacao-bancaria','visualizar')));
CREATE TRIGGER extrato_lancamentos_touch BEFORE UPDATE ON public.extrato_lancamentos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- A reconciled movement cannot be reversed while the reconciliation stands.
CREATE FUNCTION public.statement_reversal_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF NEW.estorno_de IS NOT NULL AND EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = NEW.estorno_de) THEN
  RAISE EXCEPTION 'Este movimento está conciliado com o extrato bancário. Desfaça a conciliação antes de estornar.' USING ERRCODE = 'NX001';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.statement_reversal_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER financeiro_movimentos_conciliacao_guard BEFORE INSERT ON public.financeiro_movimentos FOR EACH ROW EXECUTE FUNCTION public.statement_reversal_guard();

-- ===== Operations (permission-checked, transactional, audited) =====
CREATE FUNCTION public.import_bank_statement(_empresa uuid, _dados jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_conta public.contas_bancarias%ROWTYPE; v_chave uuid; v_linhas jsonb := _dados -> 'linhas';
 v_imp public.extrato_importacoes%ROWTYPE; v_id uuid; v_numero bigint; v_total integer; v_ins integer;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'criar');
 PERFORM public.finance_lock(_empresa);
 v_chave := (_dados ->> 'chave')::uuid;
 IF v_chave IS NULL THEN RAISE EXCEPTION 'Importação inválida.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_imp FROM public.extrato_importacoes i WHERE i.empresa_id = _empresa AND i.chave_idempotencia = v_chave;
 IF FOUND THEN
  RETURN jsonb_build_object('id', v_imp.id, 'numero', v_imp.numero, 'importados', v_imp.quantidade_lancamentos, 'duplicados', v_imp.quantidade_duplicados);
 END IF;
 SELECT * INTO v_conta FROM public.contas_bancarias c WHERE c.id = (_dados ->> 'conta_bancaria_id')::uuid AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta bancária não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_conta.status <> 'ativo' THEN RAISE EXCEPTION 'A conta bancária está inativa.' USING ERRCODE = 'NX001'; END IF;
 IF v_linhas IS NULL OR jsonb_typeof(v_linhas) <> 'array' OR jsonb_array_length(v_linhas) = 0 THEN
  RAISE EXCEPTION 'O arquivo não tem lançamentos para importar.' USING ERRCODE = 'NX001';
 END IF;
 v_total := jsonb_array_length(v_linhas);
 IF v_total > 2000 THEN RAISE EXCEPTION 'Importe no máximo 2000 lançamentos por arquivo.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_linhas) l
  WHERE (l ->> 'data') IS NULL OR (l ->> 'valor') IS NULL OR (l ->> 'valor')::numeric = 0
   OR (l ->> 'valor')::numeric <> round((l ->> 'valor')::numeric, 2) OR abs((l ->> 'valor')::numeric) >= 1000000000000) THEN
  RAISE EXCEPTION 'O arquivo tem lançamentos sem data ou com valor inválido.' USING ERRCODE = 'NX001';
 END IF;
 SELECT coalesce(max(i.numero), 0) + 1 INTO v_numero FROM public.extrato_importacoes i WHERE i.empresa_id = _empresa;
 INSERT INTO public.extrato_importacoes(empresa_id, numero, conta_bancaria_id, conta_nome, arquivo_nome, chave_idempotencia, user_id, usuario_nome)
 VALUES (_empresa, v_numero, v_conta.id, v_conta.descricao, left(btrim(coalesce(_dados ->> 'arquivo', '')), 200), v_chave, auth.uid(), public.stock_user_name())
 RETURNING id INTO v_id;
 WITH src AS (
  SELECT t.ord::integer AS linha, (t.l ->> 'data')::date AS data, left(btrim(coalesce(t.l ->> 'descricao', '')), 300) AS descricao,
   left(btrim(coalesce(t.l ->> 'documento', '')), 60) AS documento, (t.l ->> 'valor')::numeric(14,2) AS bruto
  FROM jsonb_array_elements(v_linhas) WITH ORDINALITY AS t(l, ord)
 ), norm AS (
  SELECT s.*, row_number() OVER (PARTITION BY s.data, s.bruto, lower(s.descricao), lower(s.documento) ORDER BY s.linha) AS ocorrencia FROM src s
 )
 INSERT INTO public.extrato_lancamentos(empresa_id, importacao_id, conta_bancaria_id, linha, data_lancamento, descricao, documento, sentido, valor, impressao)
 SELECT _empresa, v_id, v_conta.id, n.linha, n.data, n.descricao, n.documento, CASE WHEN n.bruto < 0 THEN -1 ELSE 1 END, abs(n.bruto),
  md5(concat_ws('|', n.data::text, n.bruto::text, lower(n.descricao), lower(n.documento), n.ocorrencia::text))
 FROM norm n ORDER BY n.linha
 ON CONFLICT (empresa_id, conta_bancaria_id, impressao) DO NOTHING;
 GET DIAGNOSTICS v_ins = ROW_COUNT;
 IF v_ins = 0 THEN
  RAISE EXCEPTION 'Todos os lançamentos deste arquivo já foram importados para esta conta.' USING ERRCODE = 'NX001';
 END IF;
 UPDATE public.extrato_importacoes i SET quantidade_lancamentos = v_ins, quantidade_duplicados = v_total - v_ins,
  periodo_inicio = s.de, periodo_fim = s.ate, total_entradas = s.entradas, total_saidas = s.saidas
 FROM (SELECT min(l.data_lancamento) AS de, max(l.data_lancamento) AS ate,
   coalesce(sum(l.valor) FILTER (WHERE l.sentido = 1), 0) AS entradas, coalesce(sum(l.valor) FILTER (WHERE l.sentido = -1), 0) AS saidas
  FROM public.extrato_lancamentos l WHERE l.importacao_id = v_id) s
 WHERE i.id = v_id RETURNING i.* INTO v_imp;
 PERFORM public.stock_audit(_empresa, 'importar', 'conciliacao-bancaria', 'extrato_importacoes', v_id, NULL, to_jsonb(v_imp));
 RETURN jsonb_build_object('id', v_id, 'numero', v_numero, 'importados', v_ins, 'duplicados', v_total - v_ins);
END $$;

-- Links one bank line to the movements that make it up; the signed sums must be equal.
CREATE FUNCTION public.statement_link(_empresa uuid, _lancamento public.extrato_lancamentos, _movimentos uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_qtd integer; v_soma numeric(14,2); v_new public.extrato_lancamentos%ROWTYPE; v_nome text := public.stock_user_name();
BEGIN
 IF _movimentos IS NULL OR cardinality(_movimentos) NOT BETWEEN 1 AND 50
  OR cardinality(_movimentos) <> (SELECT count(DISTINCT m) FROM unnest(_movimentos) m) THEN
  RAISE EXCEPTION 'Selecione de 1 a 50 movimentos do financeiro.' USING ERRCODE = 'NX001';
 END IF;
 SELECT count(*), coalesce(sum(mv.sentido * mv.valor), 0) INTO v_qtd, v_soma FROM public.financeiro_movimentos mv
 WHERE mv.id = ANY(_movimentos) AND mv.empresa_id = _empresa AND mv.conta_bancaria_id = _lancamento.conta_bancaria_id
  AND mv.estorno_de IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.financeiro_movimentos r WHERE r.estorno_de = mv.id)
  AND NOT EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = mv.id);
 IF v_qtd <> cardinality(_movimentos) THEN
  RAISE EXCEPTION 'Um dos movimentos selecionados não está disponível: é de outra conta, foi estornado ou já está conciliado.' USING ERRCODE = 'NX001';
 END IF;
 IF v_soma <> _lancamento.sentido * _lancamento.valor THEN
  RAISE EXCEPTION 'A soma dos movimentos selecionados é diferente do valor do lançamento do extrato.' USING ERRCODE = 'NX001';
 END IF;
 INSERT INTO public.extrato_conciliacoes(empresa_id, lancamento_id, movimento_id, user_id, usuario_nome)
 SELECT _empresa, _lancamento.id, m, auth.uid(), v_nome FROM unnest(_movimentos) m;
 UPDATE public.extrato_lancamentos l SET status = 'conciliado', conciliado_em = now(), conciliado_por = auth.uid(), conciliado_por_nome = v_nome
 WHERE l.id = _lancamento.id RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'conciliar', 'conciliacao-bancaria', 'extrato_lancamentos', _lancamento.id, to_jsonb(_lancamento),
  to_jsonb(v_new) || jsonb_build_object('movimentos', to_jsonb(_movimentos)));
END $$;
REVOKE ALL ON FUNCTION public.statement_link(uuid, public.extrato_lancamentos, uuid[]) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.reconcile_statement_entry(_empresa uuid, _lancamento uuid, _movimentos uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_l public.extrato_lancamentos%ROWTYPE;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'editar');
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_l FROM public.extrato_lancamentos l WHERE l.id = _lancamento AND l.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento do extrato não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_l.status <> 'pendente' THEN RAISE EXCEPTION 'Somente lançamentos pendentes podem ser conciliados.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.statement_link(_empresa, v_l, _movimentos);
 RETURN _lancamento;
END $$;

CREATE FUNCTION public.unreconcile_statement_entry(_empresa uuid, _lancamento uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_l public.extrato_lancamentos%ROWTYPE; v_new public.extrato_lancamentos%ROWTYPE;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'editar');
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_l FROM public.extrato_lancamentos l WHERE l.id = _lancamento AND l.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento do extrato não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_l.status <> 'conciliado' THEN RAISE EXCEPTION 'Este lançamento não está conciliado.' USING ERRCODE = 'NX001'; END IF;
 DELETE FROM public.extrato_conciliacoes c WHERE c.lancamento_id = _lancamento;
 UPDATE public.extrato_lancamentos l SET status = 'pendente', conciliado_em = NULL, conciliado_por = NULL, conciliado_por_nome = ''
 WHERE l.id = _lancamento RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'desfazer', 'conciliacao-bancaria', 'extrato_lancamentos', _lancamento, to_jsonb(v_l), to_jsonb(v_new));
 RETURN _lancamento;
END $$;

CREATE FUNCTION public.ignore_statement_entry(_empresa uuid, _lancamento uuid, _ignorar boolean) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_l public.extrato_lancamentos%ROWTYPE; v_new public.extrato_lancamentos%ROWTYPE; v_ign boolean := coalesce(_ignorar, true); v_de text; v_para text;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'editar');
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_l FROM public.extrato_lancamentos l WHERE l.id = _lancamento AND l.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento do extrato não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_ign THEN v_de := 'pendente'; v_para := 'ignorado'; ELSE v_de := 'ignorado'; v_para := 'pendente'; END IF;
 IF v_l.status <> v_de THEN
  IF v_ign THEN RAISE EXCEPTION 'Somente lançamentos pendentes podem ser ignorados.' USING ERRCODE = 'NX001'; END IF;
  RAISE EXCEPTION 'Este lançamento não está ignorado.' USING ERRCODE = 'NX001';
 END IF;
 UPDATE public.extrato_lancamentos l SET status = v_para WHERE l.id = _lancamento RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, v_para, 'conciliacao-bancaria', 'extrato_lancamentos', _lancamento, to_jsonb(v_l), to_jsonb(v_new));
 RETURN v_new.status;
END $$;

-- Automatic matching: only unambiguous pairs (same direction and value, dates up to 3 days apart, one candidate on each side).
CREATE FUNCTION public.auto_reconcile_statement(_empresa uuid, _conta uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_l public.extrato_lancamentos%ROWTYPE; v_ids uuid[]; v_data date; v_rivais integer; v_feitos integer := 0;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'editar');
 PERFORM public.finance_lock(_empresa);
 FOR v_l IN SELECT * FROM public.extrato_lancamentos l
  WHERE l.empresa_id = _empresa AND l.conta_bancaria_id = _conta AND l.status = 'pendente' ORDER BY l.data_lancamento, l.importacao_id, l.linha
 LOOP
  SELECT array_agg(mv.id), min(mv.data_movimento) INTO v_ids, v_data FROM public.financeiro_movimentos mv
  WHERE mv.empresa_id = _empresa AND mv.conta_bancaria_id = _conta AND mv.sentido = v_l.sentido AND mv.valor = v_l.valor
   AND abs(mv.data_movimento - v_l.data_lancamento) <= 3 AND mv.estorno_de IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.financeiro_movimentos r WHERE r.estorno_de = mv.id)
   AND NOT EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = mv.id);
  IF coalesce(cardinality(v_ids), 0) = 1 THEN
   SELECT count(*) INTO v_rivais FROM public.extrato_lancamentos o
   WHERE o.empresa_id = _empresa AND o.conta_bancaria_id = _conta AND o.status = 'pendente' AND o.sentido = v_l.sentido AND o.valor = v_l.valor
    AND abs(o.data_lancamento - v_data) <= 3;
   IF v_rivais = 1 THEN
    PERFORM public.statement_link(_empresa, v_l, v_ids);
    v_feitos := v_feitos + 1;
   END IF;
  END IF;
 END LOOP;
 RETURN v_feitos;
END $$;

CREATE FUNCTION public.delete_statement_import(_empresa uuid, _id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_imp public.extrato_importacoes%ROWTYPE;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'excluir');
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_imp FROM public.extrato_importacoes i WHERE i.id = _id AND i.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Importação não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM public.extrato_lancamentos l WHERE l.importacao_id = _id AND l.status = 'conciliado') THEN
  RAISE EXCEPTION 'Esta importação tem lançamentos conciliados. Desfaça as conciliações antes de excluir.' USING ERRCODE = 'NX001';
 END IF;
 DELETE FROM public.extrato_importacoes i WHERE i.id = _id;
 PERFORM public.stock_audit(_empresa, 'excluir', 'conciliacao-bancaria', 'extrato_importacoes', _id, to_jsonb(v_imp), NULL);
 RETURN _id;
END $$;

-- ===== Read functions =====
CREATE FUNCTION public.statement_reconciliation(_empresa uuid, _conta uuid, _situacao text, _de date, _ate date, _limit integer, _offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_res jsonb;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'visualizar');
 WITH f AS (
  SELECT l.* FROM public.extrato_lancamentos l
  WHERE l.empresa_id = _empresa AND l.conta_bancaria_id = _conta
   AND (_situacao IS NULL OR _situacao = 'todos' OR l.status = _situacao)
   AND (_de IS NULL OR l.data_lancamento >= _de) AND (_ate IS NULL OR l.data_lancamento <= _ate)
 ), livres AS (
  SELECT mv.id, mv.data_movimento, mv.sentido, mv.valor FROM public.financeiro_movimentos mv
  WHERE mv.empresa_id = _empresa AND mv.conta_bancaria_id = _conta AND mv.estorno_de IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.financeiro_movimentos r WHERE r.estorno_de = mv.id)
   AND NOT EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = mv.id)
 )
 SELECT jsonb_build_object(
  'contas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'descricao', c.descricao, 'status', c.status,
    'pendentes', (SELECT count(*) FROM public.extrato_lancamentos l WHERE l.empresa_id = _empresa AND l.conta_bancaria_id = c.id AND l.status = 'pendente')) ORDER BY c.descricao)
   FROM public.contas_bancarias c WHERE c.empresa_id = _empresa), '[]'::jsonb),
  'resumo', (SELECT jsonb_build_object(
    'pendentes', count(*) FILTER (WHERE l.status = 'pendente'),
    'conciliados', count(*) FILTER (WHERE l.status = 'conciliado'),
    'ignorados', count(*) FILTER (WHERE l.status = 'ignorado'),
    'pendente_entradas', coalesce(sum(l.valor) FILTER (WHERE l.status = 'pendente' AND l.sentido = 1), 0)::text,
    'pendente_saidas', coalesce(sum(l.valor) FILTER (WHERE l.status = 'pendente' AND l.sentido = -1), 0)::text)
   FROM public.extrato_lancamentos l WHERE l.empresa_id = _empresa AND l.conta_bancaria_id = _conta),
  'movimentos_livres', (SELECT count(*) FROM livres),
  'total', (SELECT count(*) FROM f),
  'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'data', r.data_lancamento, 'descricao', r.descricao, 'documento', r.documento,
     'sentido', r.sentido, 'valor', r.valor::text, 'status', r.status, 'conciliado_por_nome', r.conciliado_por_nome,
     'compativeis', (SELECT count(*) FROM livres m WHERE r.status = 'pendente' AND m.sentido = r.sentido AND m.valor = r.valor AND abs(m.data_movimento - r.data_lancamento) <= 3),
     'movimentos', coalesce((SELECT jsonb_agg(jsonb_build_object('id', mv.id, 'data', mv.data_movimento, 'descricao', mv.descricao, 'origem', mv.origem,
        'sentido', mv.sentido, 'valor', mv.valor::text) ORDER BY mv.data_movimento, mv.ordem)
       FROM public.extrato_conciliacoes c JOIN public.financeiro_movimentos mv ON mv.id = c.movimento_id WHERE c.lancamento_id = r.id), '[]'::jsonb))
    ORDER BY r.data_lancamento DESC, r.importacao_id, r.linha)
   FROM (SELECT f.* FROM f ORDER BY f.data_lancamento DESC, f.importacao_id, f.linha LIMIT least(greatest(coalesce(_limit, 25), 1), 100) OFFSET greatest(coalesce(_offset, 0), 0)) r), '[]'::jsonb),
  'importacoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'numero', i.numero, 'arquivo', i.arquivo_nome, 'lancamentos', i.quantidade_lancamentos,
     'duplicados', i.quantidade_duplicados, 'periodo_inicio', i.periodo_inicio, 'periodo_fim', i.periodo_fim, 'usuario_nome', i.usuario_nome, 'created_at', i.created_at) ORDER BY i.numero DESC)
   FROM (SELECT x.* FROM public.extrato_importacoes x WHERE x.empresa_id = _empresa AND x.conta_bancaria_id = _conta ORDER BY x.numero DESC LIMIT 20) i), '[]'::jsonb))
 INTO v_res;
 RETURN v_res;
END $$;

-- Movements of the same account still free to be matched with one bank line, best matches first.
CREATE FUNCTION public.statement_candidates(_empresa uuid, _lancamento uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_l public.extrato_lancamentos%ROWTYPE; v_res jsonb;
BEGIN
 PERFORM public.finance_require(_empresa, 'conciliacao-bancaria', 'visualizar');
 SELECT * INTO v_l FROM public.extrato_lancamentos l WHERE l.id = _lancamento AND l.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento do extrato não encontrado.' USING ERRCODE = 'NX001'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'data', q.data_movimento, 'descricao', q.descricao, 'origem', q.origem,
   'sentido', q.sentido, 'valor', q.valor::text, 'exato', q.exato) ORDER BY q.exato DESC, q.distancia, q.ordem), '[]'::jsonb)
 INTO v_res FROM (
  SELECT mv.id, mv.ordem, mv.data_movimento, mv.descricao, mv.origem, mv.sentido, mv.valor,
   (mv.sentido = v_l.sentido AND mv.valor = v_l.valor) AS exato, abs(mv.data_movimento - v_l.data_lancamento) AS distancia
  FROM public.financeiro_movimentos mv
  WHERE mv.empresa_id = _empresa AND mv.conta_bancaria_id = v_l.conta_bancaria_id AND mv.estorno_de IS NULL
   AND abs(mv.data_movimento - v_l.data_lancamento) <= 60
   AND NOT EXISTS (SELECT 1 FROM public.financeiro_movimentos r WHERE r.estorno_de = mv.id)
   AND NOT EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = mv.id)
  ORDER BY (mv.sentido = v_l.sentido AND mv.valor = v_l.valor) DESC, abs(mv.data_movimento - v_l.data_lancamento), mv.ordem LIMIT 100) q;
 RETURN v_res;
END $$;

REVOKE ALL ON FUNCTION public.import_bank_statement(uuid, jsonb), public.reconcile_statement_entry(uuid, uuid, uuid[]), public.unreconcile_statement_entry(uuid, uuid),
 public.ignore_statement_entry(uuid, uuid, boolean), public.auto_reconcile_statement(uuid, uuid), public.delete_statement_import(uuid, uuid),
 public.statement_reconciliation(uuid, uuid, text, date, date, integer, integer), public.statement_candidates(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_bank_statement(uuid, jsonb), public.reconcile_statement_entry(uuid, uuid, uuid[]), public.unreconcile_statement_entry(uuid, uuid),
 public.ignore_statement_entry(uuid, uuid, boolean), public.auto_reconcile_statement(uuid, uuid), public.delete_statement_import(uuid, uuid),
 public.statement_reconciliation(uuid, uuid, text, date, date, integer, integer), public.statement_candidates(uuid, uuid) TO authenticated, service_role;