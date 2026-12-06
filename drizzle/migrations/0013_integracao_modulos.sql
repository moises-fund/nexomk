-- ===== A concluded order can be cancelled: the existing cancel branch reverses stock and cancels the financial document =====
DO $mig$
DECLARE v_def text; v_new text;
BEGIN
 SELECT pg_get_functiondef('public.change_order_status(uuid,uuid,text,text)'::regprocedure) INTO v_def;
 v_new := replace(v_def, 'IF v_atual.status = ''concluido'' THEN RAISE EXCEPTION ''Um pedido concluído não pode ser alterado.''',
  'IF v_atual.status = ''concluido'' AND _status <> ''cancelado'' THEN RAISE EXCEPTION ''Um pedido concluído só pode ser cancelado.''');
 IF v_new = v_def THEN RAISE EXCEPTION 'change_order_status: concluded rule not found'; END IF;
 v_def := v_new;
 v_new := replace(v_def, 'OR (v_atual.status = ''em_processamento'' AND _status IN (''concluido'',''cancelado''))) THEN',
  'OR (v_atual.status = ''em_processamento'' AND _status IN (''concluido'',''cancelado''))
  OR (v_atual.status = ''concluido'' AND _status = ''cancelado'')) THEN');
 IF v_new = v_def THEN RAISE EXCEPTION 'change_order_status: transition rule not found'; END IF;
 EXECUTE v_new;

 SELECT pg_get_functiondef('public.order_guard()'::regprocedure) INTO v_def;
 v_new := replace(v_def, 'OR (OLD.status = ''em_processamento'' AND NEW.status IN (''concluido'',''cancelado''))',
  'OR (OLD.status = ''em_processamento'' AND NEW.status IN (''concluido'',''cancelado''))
  OR (OLD.status = ''concluido'' AND NEW.status = ''cancelado'')');
 IF v_new = v_def THEN RAISE EXCEPTION 'order_guard: transition rule not found'; END IF;
 EXECUTE v_new;
END $mig$;

-- ===== Everything an order generated, for navigation and traceability =====
CREATE FUNCTION public.order_trace(_empresa uuid, _pedido uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tipo text; v_mod text := 'contas-receber'; v_est boolean; v_fin boolean; v_docs uuid[]; v_tits uuid[]; v_baixas uuid[]; v_res jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT p.tipo INTO v_tipo FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF v_tipo IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar este pedido.' USING ERRCODE = '42501';
 END IF;
 IF v_tipo = 'entrada' THEN v_mod := 'contas-pagar'; END IF;
 v_est := _empresa IN (SELECT public.allowed_companies('movimentacoes', 'visualizar'));
 v_fin := _empresa IN (SELECT public.allowed_companies(v_mod, 'visualizar'));
 SELECT coalesce(array_agg(d.id), '{}') INTO v_docs FROM public.estoque_documentos d
 WHERE v_est AND d.empresa_id = _empresa AND ((d.origem = 'pedido_' || v_tipo AND d.origem_id = _pedido)
  OR d.estorno_de IN (SELECT o.id FROM public.estoque_documentos o WHERE o.empresa_id = _empresa AND o.origem = 'pedido_' || v_tipo AND o.origem_id = _pedido));
 SELECT coalesce(array_agg(t.id), '{}') INTO v_tits FROM public.financeiro_titulos t
 WHERE v_fin AND t.empresa_id = _empresa AND t.origem = 'pedido_' || v_tipo AND t.origem_id = _pedido;
 SELECT coalesce(array_agg(b.id), '{}') INTO v_baixas FROM public.financeiro_baixas b WHERE b.empresa_id = _empresa AND b.titulo_id = ANY(v_tits);
 SELECT jsonb_build_object(
  'ver_estoque', v_est, 'ver_financeiro', v_fin,
  'estoque', coalesce((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'numero', d.numero, 'tipo', d.tipo, 'data', d.data_movimento, 'itens', d.quantidade_itens,
     'usuario_nome', d.usuario_nome, 'estorno', d.estorno_de IS NOT NULL, 'estornado', d.estornado_por IS NOT NULL) ORDER BY d.numero)
   FROM public.estoque_documentos d WHERE d.id = ANY(v_docs)), '[]'::jsonb),
  'titulos', coalesce((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'numero', t.numero, 'tipo', t.tipo, 'status', t.status,
     'valor_original', t.valor_original::text, 'valor_baixado', t.valor_baixado::text, 'saldo', t.saldo::text,
     'criado_por_nome', t.criado_por_nome, 'created_at', t.created_at, 'cancelado_em', t.cancelado_em,
     'parcelas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', pa.id, 'numero', pa.numero, 'vencimento', pa.vencimento,
        'valor_original', pa.valor_original::text, 'valor_baixado', pa.valor_baixado::text, 'saldo', pa.saldo::text, 'status', pa.status) ORDER BY pa.numero)
       FROM public.financeiro_parcelas pa WHERE pa.titulo_id = t.id), '[]'::jsonb),
     'baixas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'numero', b.numero, 'parcela_numero', b.parcela_numero, 'data', b.data_baixa,
        'valor', b.valor_movimento::text, 'conta_id', b.conta_bancaria_id, 'conta_nome', b.conta_nome, 'usuario_nome', b.usuario_nome,
        'estornada_em', b.estornada_em, 'estornada_por_nome', b.estornada_por_nome,
        'movimentos', coalesce((SELECT jsonb_agg(jsonb_build_object('id', mv.id, 'data', mv.data_movimento, 'sentido', mv.sentido, 'valor', mv.valor::text,
           'estorno', mv.estorno_de IS NOT NULL, 'usuario_nome', mv.usuario_nome,
           'conciliado', EXISTS (SELECT 1 FROM public.extrato_conciliacoes c WHERE c.movimento_id = mv.id)) ORDER BY mv.ordem)
          FROM public.financeiro_movimentos mv WHERE mv.baixa_id = b.id), '[]'::jsonb)) ORDER BY b.numero)
       FROM public.financeiro_baixas b WHERE b.titulo_id = t.id), '[]'::jsonb)) ORDER BY t.created_at)
   FROM public.financeiro_titulos t WHERE t.id = ANY(v_tits)), '[]'::jsonb),
  'eventos', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.created_at, 'acao', a.acao, 'modulo', a.modulo, 'tabela', a.tabela,
     'usuario_nome', coalesce(pr.display_name, '')) ORDER BY a.created_at, a.id)
   FROM public.auditoria a LEFT JOIN public.profiles pr ON pr.id = a.user_id
   WHERE a.empresa_id = _empresa AND a.tabela IN ('estoque_documentos', 'financeiro_titulos', 'financeiro_baixas')
    AND a.registro_id = ANY(v_docs || v_tits || v_baixas)), '[]'::jsonb))
 INTO v_res;
 RETURN v_res;
END $$;

-- ===== Dashboard indicators derived from the data; each block only for users who may view its module =====
CREATE FUNCTION public.dashboard_summary(_empresa uuid, _de date, _ate date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_hoje date := public.finance_today(); v_res jsonb; v_visao text := 'mensal'; v_tipo text; v_chave text; v_mod text;
BEGIN
 PERFORM public.finance_require(_empresa, 'dashboard', 'visualizar');
 IF _de IS NULL OR _ate IS NULL OR _ate < _de OR _ate - _de > 400 THEN
  RAISE EXCEPTION 'Período inválido.' USING ERRCODE = 'NX001';
 END IF;
 v_res := jsonb_build_object('hoje', v_hoje, 'de', _de, 'ate', _ate);
 -- Sales and purchases: orders concluded in the period (a cancelled order no longer counts).
 FOREACH v_tipo IN ARRAY ARRAY['saida', 'entrada'] LOOP
  IF _empresa IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar')) THEN
   IF v_tipo = 'saida' THEN v_chave := 'vendas'; ELSE v_chave := 'compras'; END IF;
   v_res := v_res || jsonb_build_object(v_chave, (SELECT jsonb_build_object('total', coalesce(sum(p.valor_liquido), 0)::text, 'quantidade', count(*),
     'em_andamento', (SELECT count(*) FROM public.pedidos o WHERE o.empresa_id = _empresa AND o.tipo = v_tipo AND o.status IN ('confirmado', 'em_processamento')))
    FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = v_tipo AND p.status = 'concluido'
     AND (p.concluido_em AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN _de AND _ate));
  END IF;
 END LOOP;
 -- Payables and receivables: open balances, overdue and due in the rest of the period.
 FOREACH v_tipo IN ARRAY ARRAY['receber', 'pagar'] LOOP
  v_mod := 'contas-' || v_tipo;
  IF _empresa IN (SELECT public.allowed_companies(v_mod, 'visualizar')) THEN
   v_res := v_res || jsonb_build_object(v_tipo, (SELECT jsonb_build_object(
     'aberto', coalesce(sum(pa.saldo), 0)::text, 'parcelas', count(*),
     'vencido', coalesce(sum(pa.saldo) FILTER (WHERE pa.vencimento < v_hoje), 0)::text,
     'vencidas', count(*) FILTER (WHERE pa.vencimento < v_hoje),
     'previsto', coalesce(sum(pa.saldo) FILTER (WHERE pa.vencimento >= v_hoje AND pa.vencimento BETWEEN _de AND _ate), 0)::text)
    FROM public.financeiro_parcelas pa WHERE pa.empresa_id = _empresa AND pa.tipo = v_tipo AND pa.status IN ('aberto', 'parcial')));
  END IF;
 END LOOP;
 -- Low stock: same rule as the stock position screen.
 IF _empresa IN (SELECT public.allowed_companies('estoque-atual', 'visualizar')) THEN
  v_res := v_res || jsonb_build_object('estoque', (
   WITH base AS (
    SELECT p.id, p.codigo_interno, p.descricao, coalesce(e.quantidade, 0) AS qtd, p.estoque_minimo AS minimo
    FROM public.produtos p LEFT JOIN public.estoque_produtos e ON e.produto_id = p.id
    WHERE p.empresa_id = _empresa AND p.status = 'ativo')
   SELECT jsonb_build_object(
    'baixo', (SELECT count(*) FROM base b WHERE b.qtd > 0 AND b.minimo > 0 AND b.qtd < b.minimo),
    'sem_estoque', (SELECT count(*) FROM base b WHERE b.qtd <= 0),
    'produtos', (SELECT count(*) FROM base),
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'codigo', x.codigo_interno, 'descricao', x.descricao, 'quantidade', x.qtd::text, 'minimo', x.minimo::text))
     FROM (SELECT b.* FROM base b WHERE b.minimo > 0 AND b.qtd < b.minimo ORDER BY b.qtd / b.minimo, b.descricao LIMIT 5) x), '[]'::jsonb))));
 END IF;
 -- Financial balance: opening balances plus posted movements of the active accounts.
 IF _empresa IN (SELECT public.allowed_companies('contas-bancarias', 'visualizar')) THEN
  v_res := v_res || jsonb_build_object('saldo', (SELECT jsonb_build_object('contas', count(*),
    'total', coalesce(sum(c.saldo_inicial + coalesce((SELECT sum(mv.sentido * mv.valor) FROM public.financeiro_movimentos mv WHERE mv.conta_bancaria_id = c.id), 0)), 0)::text)
   FROM public.contas_bancarias c WHERE c.empresa_id = _empresa AND c.status = 'ativo'));
 END IF;
 IF _empresa IN (SELECT public.allowed_companies('fluxo-caixa', 'visualizar')) THEN
  IF _ate - _de <= 31 THEN v_visao := 'diaria'; ELSIF _ate - _de <= 120 THEN v_visao := 'semanal'; END IF;
  v_res := v_res || jsonb_build_object('fluxo', public.finance_cash_flow(_empresa, _de, _ate, NULL, NULL, 'todos', v_visao) || jsonb_build_object('visao', v_visao));
 END IF;
 RETURN v_res;
END $$;

REVOKE ALL ON FUNCTION public.order_trace(uuid, uuid), public.dashboard_summary(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_trace(uuid, uuid), public.dashboard_summary(uuid, date, date) TO authenticated, service_role;