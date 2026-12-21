-- ===== Permissions =====
INSERT INTO public.permissoes (modulo, acao, disponivel) VALUES
 ('vendas-mobile','visualizar',true),('vendas-mobile','criar',true),('vendas-clientes','visualizar',true),('vendas-estoque','visualizar',true)
ON CONFLICT (modulo, acao) DO UPDATE SET disponivel = true;
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT DISTINCT pp.perfil_id, n.id
FROM public.perfil_permissoes pp
JOIN public.permissoes o ON o.id = pp.permissao_id AND o.modulo = 'permissoes' AND o.acao = 'editar'
CROSS JOIN public.permissoes n
WHERE n.modulo IN ('vendas-mobile','vendas-clientes','vendas-estoque')
ON CONFLICT DO NOTHING;
WITH novos AS (
 INSERT INTO public.perfis (empresa_id, nome, descricao)
 SELECT e.id, 'Vendedor', 'Acesso ao Nexo MK Vendas: carteira de clientes, catálogo e lançamento de pedidos pelo celular.'
 FROM public.empresas e
 ON CONFLICT (empresa_id, nome) DO NOTHING
 RETURNING id)
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT n.id, p.id FROM novos n CROSS JOIN public.permissoes p WHERE p.modulo = 'vendas-mobile'
ON CONFLICT DO NOTHING;

-- ===== Orders: seller, origin and idempotency key =====
ALTER TABLE public.pedidos
 ADD COLUMN vendedor_id uuid,
 ADD COLUMN vendedor_nome text NOT NULL DEFAULT '',
 ADD COLUMN origem text NOT NULL DEFAULT 'erp' CHECK (origem IN ('erp','mobile')),
 ADD COLUMN chave_idempotencia uuid;
ALTER TABLE public.pedidos DISABLE TRIGGER USER;
UPDATE public.pedidos p SET vendedor_id = p.criado_por,
 vendedor_nome = coalesce((SELECT pr.display_name FROM public.profiles pr WHERE pr.id = p.criado_por), '')
WHERE p.criado_por IS NOT NULL;
ALTER TABLE public.pedidos ENABLE TRIGGER USER;
CREATE UNIQUE INDEX pedidos_chave_idempotencia_key ON public.pedidos (empresa_id, chave_idempotencia) WHERE chave_idempotencia IS NOT NULL;
CREATE INDEX pedidos_vendedor_idx ON public.pedidos (empresa_id, vendedor_id, data_pedido DESC) WHERE tipo = 'saida';

-- ===== Seller portfolio =====
CREATE TABLE public.vendedor_clientes (
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
 vendedor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 cliente_id uuid NOT NULL,
 criado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (empresa_id, vendedor_id, cliente_id),
 FOREIGN KEY (cliente_id, empresa_id) REFERENCES public.clientes(id, empresa_id) ON DELETE CASCADE
);
CREATE INDEX vendedor_clientes_cliente_idx ON public.vendedor_clientes (cliente_id, empresa_id);
REVOKE ALL ON public.vendedor_clientes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vendedor_clientes TO authenticated;
GRANT ALL ON public.vendedor_clientes TO service_role;
ALTER TABLE public.vendedor_clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendedor_clientes_read ON public.vendedor_clientes FOR SELECT TO authenticated
USING (vendedor_id = auth.uid() OR empresa_id IN (SELECT public.allowed_companies('usuarios', 'visualizar')));

-- ===== Patches to the existing order functions =====
DO $mig$
DECLARE v_def text; v_new text; r record;
BEGIN
 FOR r IN
  SELECT * FROM (VALUES
   ('save_order', $a$ v_antes jsonb; v_depois jsonb; v_num bigint; v_nome text;$a$,
    $b$ v_antes jsonb; v_depois jsonb; v_num bigint; v_nome text;
 -- Set only by sales_save_order (Nexo MK Vendas) for the current transaction.
 v_chave uuid := nullif(current_setting('nexo.venda_mobile', true), '')::uuid;$b$),
   ('save_order', $a$ IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies(v_modulo, CASE WHEN v_novo THEN 'criar' ELSE 'editar' END)) THEN$a$,
    $b$ IF _empresa IS NULL OR NOT (_empresa IN (SELECT public.allowed_companies(v_modulo, CASE WHEN v_novo THEN 'criar' ELSE 'editar' END))
  OR (v_novo AND _tipo = 'saida' AND v_chave IS NOT NULL AND _empresa IN (SELECT public.allowed_companies('vendas-mobile', 'criar')))) THEN$b$),
   ('save_order', $a$valor_liquido, criado_por, atualizado_por)$a$, $b$valor_liquido, criado_por, atualizado_por, vendedor_id, vendedor_nome, origem, chave_idempotencia)$b$),
   ('save_order', $a$jsonb_array_length(v_linhas), v_total, v_desc, v_acr, v_liq, v_uid, v_uid)$a$,
    $b$jsonb_array_length(v_linhas), v_total, v_desc, v_acr, v_liq, v_uid, v_uid,
   v_uid, coalesce((SELECT pr.display_name FROM public.profiles pr WHERE pr.id = v_uid), ''), CASE WHEN v_chave IS NOT NULL THEN 'mobile' ELSE 'erp' END, v_chave)$b$),
   ('order_guard', $a$ IF NEW.status <> OLD.status AND NOT ($a$,
    $b$ IF NEW.vendedor_id IS DISTINCT FROM OLD.vendedor_id OR NEW.vendedor_nome <> OLD.vendedor_nome OR NEW.origem <> OLD.origem OR NEW.chave_idempotencia IS DISTINCT FROM OLD.chave_idempotencia THEN
  RAISE EXCEPTION 'Vendedor e origem do pedido não podem ser alterados.' USING ERRCODE = 'NX001';
 END IF;
 IF NEW.status <> OLD.status AND NOT ($b$)
  ) AS t(fn, old, new)
 LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT v_def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.fn;
  v_new := replace(v_def, r.old, r.new);
  IF v_new = v_def THEN RAISE EXCEPTION 'Trecho não encontrado em %: %', r.fn, r.old; END IF;
  EXECUTE v_new;
 END LOOP;
END
$mig$;

-- ===== Internal helpers =====
CREATE FUNCTION public.sales_require(_empresa uuid, _acao text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('vendas-mobile', _acao)) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
END $$;
CREATE FUNCTION public.sales_client_visible(_empresa uuid, _cliente uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT _empresa IN (SELECT public.allowed_companies('vendas-mobile', 'visualizar')) AND (
  _empresa IN (SELECT public.allowed_companies('vendas-clientes', 'visualizar'))
  OR EXISTS (SELECT 1 FROM public.vendedor_clientes v WHERE v.empresa_id = _empresa AND v.vendedor_id = auth.uid() AND v.cliente_id = _cliente))
$$;
CREATE FUNCTION public.sales_like(_q text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT '%' || replace(replace(replace(btrim(coalesce(_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;
CREATE FUNCTION public.sales_order_row(p public.pedidos) RETURNS jsonb
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('id', p.id, 'numero', p.numero, 'cliente', p.parceiro_nome, 'data', p.data_pedido, 'valor', p.valor_liquido::text,
  'status', p.status, 'itens', p.quantidade_itens, 'origem', p.origem)
$$;

-- ===== Seller readers =====
CREATE FUNCTION public.sales_home(_empresa uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_hoje date := public.finance_today(); v_ini date; v_fim date;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 v_ini := date_trunc('month', v_hoje)::date; v_fim := (v_ini + interval '1 month')::date;
 RETURN jsonb_build_object(
  'hoje', v_hoje,
  'vendedor', coalesce((SELECT pr.display_name FROM public.profiles pr WHERE pr.id = v_uid), ''),
  'usuario', coalesce((SELECT pr.username FROM public.profiles pr WHERE pr.id = v_uid), ''),
  'pode_criar', _empresa IN (SELECT public.allowed_companies('vendas-mobile', 'criar')),
  'todos_clientes', _empresa IN (SELECT public.allowed_companies('vendas-clientes', 'visualizar')),
  'clientes', (SELECT count(*) FROM public.clientes c WHERE c.empresa_id = _empresa AND c.status = 'ativo' AND public.sales_client_visible(_empresa, c.id)),
  'mes', (SELECT jsonb_build_object('quantidade', count(*), 'total', coalesce(sum(p.valor_liquido), 0)::text)
   FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid AND p.status <> 'cancelado' AND p.data_pedido >= v_ini AND p.data_pedido < v_fim),
  'status', (SELECT jsonb_build_object(
    'rascunho', count(*) FILTER (WHERE p.status = 'rascunho'),
    'confirmado', count(*) FILTER (WHERE p.status = 'confirmado'),
    'em_processamento', count(*) FILTER (WHERE p.status = 'em_processamento'),
    'concluido', count(*) FILTER (WHERE p.status = 'concluido' AND p.data_pedido >= v_ini AND p.data_pedido < v_fim),
    'cancelado', count(*) FILTER (WHERE p.status = 'cancelado' AND p.data_pedido >= v_ini AND p.data_pedido < v_fim))
   FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid),
  'recentes', (SELECT coalesce(jsonb_agg(public.sales_order_row(t) ORDER BY t.created_at DESC), '[]'::jsonb)
   FROM (SELECT p.* FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid ORDER BY p.created_at DESC LIMIT 5) t));
END $$;

CREATE FUNCTION public.sales_clients(_empresa uuid, _q text, _pagina integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_dig text; v_pag integer := greatest(coalesce(_pagina, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 v_dig := regexp_replace(v_q, '\D', '', 'g');
 WITH base AS (
  SELECT c.id, c.nome, c.nome_fantasia, c.cpf_cnpj, c.telefone, c.cidade, c.uf
  FROM public.clientes c
  WHERE c.empresa_id = _empresa AND c.status = 'ativo' AND public.sales_client_visible(_empresa, c.id)
   AND (v_q = '' OR c.nome ILIKE v_like OR c.nome_fantasia ILIKE v_like OR (v_dig <> '' AND regexp_replace(c.cpf_cnpj, '\D', '', 'g') LIKE '%' || v_dig || '%')))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base),
  'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.nome, t.id), '[]'::jsonb) FROM (SELECT * FROM base ORDER BY nome, id LIMIT 20 OFFSET (v_pag - 1) * 20) t))
 INTO v_res;
 RETURN v_res;
END $$;

CREATE FUNCTION public.sales_client(_empresa uuid, _id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF NOT public.sales_client_visible(_empresa, _id) THEN RAISE EXCEPTION 'Cliente não encontrado na sua carteira.' USING ERRCODE = 'NX001'; END IF;
 SELECT jsonb_build_object('id', c.id, 'nome', c.nome, 'nome_fantasia', c.nome_fantasia, 'tipo_pessoa', c.tipo_pessoa, 'cpf_cnpj', c.cpf_cnpj,
  'telefone', c.telefone, 'email', c.email, 'cep', c.cep, 'endereco', c.endereco, 'numero', c.numero, 'complemento', c.complemento,
  'bairro', c.bairro, 'cidade', c.cidade, 'uf', c.uf, 'prazo_pagamento', c.prazo_pagamento, 'status', c.status,
  'resumo', (SELECT jsonb_build_object('quantidade', count(*), 'total', coalesce(sum(p.valor_liquido), 0)::text, 'ultimo', max(p.data_pedido))
   FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid AND p.cliente_id = c.id AND p.status <> 'cancelado'),
  'pedidos', (SELECT coalesce(jsonb_agg(public.sales_order_row(t) ORDER BY t.created_at DESC), '[]'::jsonb)
   FROM (SELECT p.* FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid AND p.cliente_id = c.id ORDER BY p.created_at DESC LIMIT 20) t))
 INTO v_res FROM public.clientes c WHERE c.id = _id AND c.empresa_id = _empresa;
 IF v_res IS NULL THEN RAISE EXCEPTION 'Cliente não encontrado na sua carteira.' USING ERRCODE = 'NX001'; END IF;
 RETURN v_res;
END $$;

CREATE FUNCTION public.sales_products(_empresa uuid, _q text, _categoria uuid, _pagina integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_pag integer := greatest(coalesce(_pagina, 1), 1);
 v_estoque boolean; v_local uuid; v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 v_estoque := _empresa IN (SELECT public.allowed_companies('vendas-estoque', 'visualizar'));
 -- Same location orders post to (see order_stock_available).
 SELECT l.id INTO v_local FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND (l.padrao OR l.status = 'ativo') ORDER BY l.padrao DESC, l.created_at LIMIT 1;
 WITH base AS (
  SELECT p.id, p.codigo_interno AS codigo, p.codigo_barras, p.descricao, p.categoria_id, coalesce(c.nome, '') AS categoria, coalesce(u.unidade, '') AS unidade,
   p.preco_venda::text AS preco_venda, p.status,
   CASE WHEN v_estoque THEN coalesce((SELECT s.quantidade FROM public.estoque_saldos s WHERE s.produto_id = p.id AND s.local_id = v_local), 0)::text END AS estoque
  FROM public.produtos p
  LEFT JOIN public.categorias c ON c.id = p.categoria_id AND c.empresa_id = p.empresa_id
  LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
  WHERE p.empresa_id = _empresa AND p.status = 'ativo' AND (_categoria IS NULL OR p.categoria_id = _categoria)
   AND (v_q = '' OR p.descricao ILIKE v_like OR p.codigo_interno ILIKE v_like OR p.codigo_barras ILIKE v_like))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'ver_estoque', v_estoque,
  'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.descricao, t.id), '[]'::jsonb) FROM (SELECT * FROM base ORDER BY descricao, id LIMIT 20 OFFSET (v_pag - 1) * 20) t))
 INTO v_res;
 RETURN v_res;
END $$;

CREATE FUNCTION public.sales_options(_empresa uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 RETURN jsonb_build_object(
  'categorias', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) ORDER BY c.nome), '[]'::jsonb) FROM public.categorias c
   WHERE c.empresa_id = _empresa AND c.status = 'ativo' AND EXISTS (SELECT 1 FROM public.produtos p WHERE p.categoria_id = c.id AND p.status = 'ativo')),
  'formas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nome', f.nome) ORDER BY f.nome), '[]'::jsonb) FROM public.formas_pagamento f
   WHERE f.empresa_id = _empresa AND f.status = 'ativo'),
  'permitir_desconto', coalesce((SELECT c.permitir_desconto FROM public.pedido_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = 'saida'), true),
  'limite_desconto', (SELECT pf.limite_desconto FROM public.user_roles r JOIN public.perfis pf ON pf.id = r.perfil_id WHERE r.user_id = auth.uid() AND r.empresa_id = _empresa LIMIT 1),
  'observacoes_padrao', coalesce((SELECT c.observacoes_padrao FROM public.pedido_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = 'saida'), ''));
END $$;

CREATE FUNCTION public.sales_orders(_empresa uuid, _q text, _status text, _de date, _ate date, _ordem text, _pagina integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_pag integer := greatest(coalesce(_pagina, 1), 1);
 v_ordem text := coalesce(nullif(_ordem, ''), 'data_desc'); v_num bigint; v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 IF v_ordem NOT IN ('data_desc','data_asc','valor_desc','valor_asc') THEN RAISE EXCEPTION 'Ordenação inválida.' USING ERRCODE = 'NX001'; END IF;
 IF coalesce(_status, '') NOT IN ('', 'todos', 'rascunho', 'confirmado', 'em_processamento', 'concluido', 'cancelado') THEN RAISE EXCEPTION 'Status inválido.' USING ERRCODE = 'NX001'; END IF;
 IF v_q ~ '^\d{1,12}$' THEN v_num := v_q::bigint; END IF;
 WITH base AS (
  SELECT p.* FROM public.pedidos p
  WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid
   AND (coalesce(_status, '') IN ('', 'todos') OR p.status = _status)
   AND (_de IS NULL OR p.data_pedido >= _de) AND (_ate IS NULL OR p.data_pedido <= _ate)
   AND (v_q = '' OR p.parceiro_nome ILIKE v_like OR (v_num IS NOT NULL AND p.numero = v_num)))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'soma', (SELECT coalesce(sum(b.valor_liquido) FILTER (WHERE b.status <> 'cancelado'), 0)::text FROM base b),
  'itens', (SELECT coalesce(jsonb_agg(public.sales_order_row(t) ORDER BY t.ord), '[]'::jsonb) FROM (
   SELECT b.*, row_number() OVER (ORDER BY
     CASE WHEN v_ordem = 'data_asc' THEN b.data_pedido END ASC,
     CASE WHEN v_ordem = 'data_desc' THEN b.data_pedido END DESC,
     CASE WHEN v_ordem = 'valor_asc' THEN b.valor_liquido END ASC,
     CASE WHEN v_ordem = 'valor_desc' THEN b.valor_liquido END DESC,
     b.numero DESC) AS ord
   FROM base b ORDER BY ord LIMIT 20 OFFSET (v_pag - 1) * 20) t))
 INTO v_res;
 RETURN v_res;
END $$;

CREATE FUNCTION public.sales_order(_empresa uuid, _id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 SELECT jsonb_build_object('id', p.id, 'numero', p.numero, 'status', p.status, 'origem', p.origem, 'vendedor', p.vendedor_nome,
  'cliente_id', p.cliente_id, 'cliente', p.parceiro_nome, 'documento', p.parceiro_documento,
  'telefone', coalesce((SELECT c.telefone FROM public.clientes c WHERE c.id = p.cliente_id), ''),
  'data', p.data_pedido, 'previsao_entrega', p.previsao_entrega, 'criado_em', p.created_at,
  'condicao_pagamento', p.condicao_pagamento, 'observacoes', p.observacoes,
  'valor_total', p.valor_total::text, 'desconto', p.desconto::text, 'acrescimo', p.acrescimo::text, 'valor_liquido', p.valor_liquido::text,
  'motivo_cancelamento', p.motivo_cancelamento,
  'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'codigo', i.produto_codigo, 'descricao', i.produto_descricao, 'unidade', i.unidade,
    'quantidade', i.quantidade::text, 'preco_unitario', i.preco_unitario::text, 'desconto', i.desconto::text, 'acrescimo', i.acrescimo::text, 'subtotal', i.subtotal::text) ORDER BY i.sequencia), '[]'::jsonb)
   FROM public.pedido_itens i WHERE i.pedido_id = p.id),
  'parcelas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'vencimento', x.vencimento, 'valor', x.valor::text, 'forma', x.forma_pagamento_nome) ORDER BY x.numero), '[]'::jsonb)
   FROM public.pedido_parcelas x WHERE x.pedido_id = p.id),
  'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'evento', h.evento, 'status', h.status_novo, 'motivo', h.motivo, 'usuario', h.usuario_nome, 'quando', h.created_at) ORDER BY h.created_at DESC), '[]'::jsonb)
   FROM public.pedido_historico h WHERE h.pedido_id = p.id))
 INTO v_res FROM public.pedidos p WHERE p.id = _id AND p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid;
 IF v_res IS NULL THEN RAISE EXCEPTION 'Pedido não encontrado.' USING ERRCODE = 'NX001'; END IF;
 RETURN v_res;
END $$;

-- ===== Order submission from the phone =====
CREATE FUNCTION public.sales_save_order(_empresa uuid, _chave uuid, _dados jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_existente record; v_item jsonb; v_pos bigint; v_preco numeric; v_desc text; v_cliente uuid; v_id uuid; v_num bigint; v_dados jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'criar');
 IF _chave IS NULL THEN RAISE EXCEPTION 'Envio sem identificação. Tente novamente.' USING ERRCODE = 'NX001'; END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados do pedido inválidos.' USING ERRCODE = 'NX001'; END IF;
 -- A repeated request (double tap, retry after a lost answer) returns the order already saved.
 PERFORM pg_advisory_xact_lock(hashtextextended('vendas:' || _empresa::text || ':' || _chave::text, 0));
 SELECT p.id, p.numero, p.vendedor_id INTO v_existente FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.chave_idempotencia = _chave;
 IF FOUND THEN
  IF v_existente.vendedor_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'repetido', true);
 END IF;
 v_cliente := nullif(_dados->>'parceiro_id', '')::uuid;
 IF v_cliente IS NULL OR NOT public.sales_client_visible(_empresa, v_cliente) THEN
  RAISE EXCEPTION 'Selecione um cliente da sua carteira.' USING ERRCODE = 'NX001';
 END IF;
 IF public.order_amount(coalesce(_dados->>'acrescimo', '0'), 2) <> 0 THEN
  RAISE EXCEPTION 'Acréscimo não é permitido em pedidos enviados pelo aplicativo.' USING ERRCODE = 'NX001';
 END IF;
 IF jsonb_typeof(_dados->'itens') = 'array' THEN
  FOR v_item, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_dados->'itens') WITH ORDINALITY AS e(value, ordinality) LOOP
   SELECT p.preco_venda, p.descricao INTO v_preco, v_desc FROM public.produtos p WHERE p.id = nullif(v_item->>'produto_id', '')::uuid AND p.empresa_id = _empresa;
   CONTINUE WHEN NOT FOUND; -- save_order reports the invalid product
   IF public.order_amount(v_item->>'preco_unitario', 2) <> v_preco THEN
    RAISE EXCEPTION 'O preço de "%" mudou para R$ %. Atualize o pedido antes de enviar.', v_desc, replace(v_preco::text, '.', ',') USING ERRCODE = 'NX001';
   END IF;
   IF public.order_amount(coalesce(v_item->>'desconto', '0'), 2) <> 0 OR public.order_amount(coalesce(v_item->>'acrescimo', '0'), 2) <> 0 THEN
    RAISE EXCEPTION 'Desconto ou acréscimo por item não é permitido pelo aplicativo.' USING ERRCODE = 'NX001';
   END IF;
  END LOOP;
 END IF;
 -- The server decides date and registry; the seller, origin and key are stamped by save_order.
 v_dados := _dados || jsonb_build_object('data_pedido', public.finance_today(), 'parceiro_origem', 'clientes');
 PERFORM set_config('nexo.venda_mobile', _chave::text, true);
 v_id := public.save_order(_empresa, 'saida', NULL, v_dados);
 PERFORM set_config('nexo.venda_mobile', '', true);
 SELECT p.numero INTO v_num FROM public.pedidos p WHERE p.id = v_id;
 RETURN jsonb_build_object('id', v_id, 'numero', v_num, 'repetido', false);
END $$;

-- ===== Portfolio management (user screen) =====
CREATE FUNCTION public.sales_portfolio(_empresa uuid, _role uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid;
BEGIN
 IF NOT public.access_has(auth.uid(), _empresa, 'usuarios', 'visualizar') THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
 SELECT r.user_id INTO v_user FROM public.user_roles r WHERE r.id = _role AND r.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado.' USING ERRCODE = 'NX001'; END IF;
 RETURN jsonb_build_object(
  'vendedor', EXISTS (SELECT 1 FROM public.permissoes p WHERE p.modulo = 'vendas-mobile' AND p.acao = 'visualizar' AND p.id IN (SELECT public.role_permissions(_role))),
  'todos', EXISTS (SELECT 1 FROM public.permissoes p WHERE p.modulo = 'vendas-clientes' AND p.acao = 'visualizar' AND p.id IN (SELECT public.role_permissions(_role))),
  'clientes', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'cpf_cnpj', c.cpf_cnpj, 'status', c.status) ORDER BY c.nome, c.id), '[]'::jsonb)
   FROM public.vendedor_clientes v JOIN public.clientes c ON c.id = v.cliente_id WHERE v.empresa_id = _empresa AND v.vendedor_id = v_user));
END $$;

CREATE FUNCTION public.sales_portfolio_set(_empresa uuid, _role uuid, _cliente uuid, _vincular boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_user uuid; v_nome text; v_feito integer;
BEGIN
 IF NOT public.access_has(v_uid, _empresa, 'usuarios', 'editar') THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
 SELECT r.user_id INTO v_user FROM public.user_roles r WHERE r.id = _role AND r.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado.' USING ERRCODE = 'NX001'; END IF;
 SELECT c.nome INTO v_nome FROM public.clientes c WHERE c.id = _cliente AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF coalesce(_vincular, false) THEN
  INSERT INTO public.vendedor_clientes (empresa_id, vendedor_id, cliente_id, criado_por) VALUES (_empresa, v_user, _cliente, v_uid) ON CONFLICT DO NOTHING;
 ELSE
  DELETE FROM public.vendedor_clientes v WHERE v.empresa_id = _empresa AND v.vendedor_id = v_user AND v.cliente_id = _cliente;
 END IF;
 GET DIAGNOSTICS v_feito = ROW_COUNT;
 IF v_feito > 0 THEN
  INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
  VALUES (_empresa, v_uid, CASE WHEN _vincular THEN 'insert' ELSE 'delete' END, 'usuarios', 'vendedor_clientes', _role,
   CASE WHEN _vincular THEN NULL ELSE jsonb_build_object('cliente_id', _cliente, 'cliente', v_nome) END,
   CASE WHEN _vincular THEN jsonb_build_object('cliente_id', _cliente, 'cliente', v_nome) END);
 END IF;
END $$;

-- ===== Grants =====
REVOKE ALL ON FUNCTION public.sales_require(uuid, text), public.sales_client_visible(uuid, uuid), public.sales_like(text), public.sales_order_row(public.pedidos) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sales_home(uuid), public.sales_clients(uuid, text, integer), public.sales_client(uuid, uuid), public.sales_products(uuid, text, uuid, integer),
 public.sales_options(uuid), public.sales_orders(uuid, text, text, date, date, text, integer), public.sales_order(uuid, uuid), public.sales_save_order(uuid, uuid, jsonb),
 public.sales_portfolio(uuid, uuid), public.sales_portfolio_set(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sales_home(uuid), public.sales_clients(uuid, text, integer), public.sales_client(uuid, uuid), public.sales_products(uuid, text, uuid, integer),
 public.sales_options(uuid), public.sales_orders(uuid, text, text, date, date, text, integer), public.sales_order(uuid, uuid), public.sales_save_order(uuid, uuid, jsonb),
 public.sales_portfolio(uuid, uuid), public.sales_portfolio_set(uuid, uuid, uuid, boolean) TO authenticated, service_role;