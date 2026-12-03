CREATE TABLE public.pedidos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
 numero bigint NOT NULL CHECK (numero > 0),
 cliente_id uuid,
 fornecedor_id uuid,
 parceiro_nome text NOT NULL DEFAULT '',
 parceiro_documento text NOT NULL DEFAULT '',
 data_pedido date NOT NULL DEFAULT CURRENT_DATE,
 previsao_entrega date,
 condicao_pagamento text NOT NULL DEFAULT '' CHECK (char_length(condicao_pagamento) <= 200),
 observacoes text NOT NULL DEFAULT '' CHECK (char_length(observacoes) <= 4000),
 status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','confirmado','em_processamento','concluido','cancelado')),
 quantidade_itens integer NOT NULL DEFAULT 0 CHECK (quantidade_itens >= 0),
 valor_total numeric(15,2) NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
 desconto numeric(15,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
 acrescimo numeric(15,2) NOT NULL DEFAULT 0 CHECK (acrescimo >= 0),
 valor_liquido numeric(15,2) NOT NULL DEFAULT 0 CHECK (valor_liquido >= 0),
 criado_por uuid,
 atualizado_por uuid,
 confirmado_em timestamptz,
 confirmado_por uuid,
 concluido_em timestamptz,
 concluido_por uuid,
 cancelado_em timestamptz,
 cancelado_por uuid,
 motivo_cancelamento text NOT NULL DEFAULT '' CHECK (char_length(motivo_cancelamento) <= 500),
 status_antes_cancelamento text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id, tipo, numero),
 UNIQUE (id, empresa_id),
 CONSTRAINT pedidos_formula_liquido_ck CHECK (valor_liquido = valor_total - desconto + acrescimo),
 CONSTRAINT pedidos_limite_desconto_ck CHECK (desconto <= valor_total),
 CONSTRAINT pedidos_parceiro_ck CHECK ((tipo = 'entrada' AND fornecedor_id IS NOT NULL AND cliente_id IS NULL) OR (tipo = 'saida' AND cliente_id IS NOT NULL AND fornecedor_id IS NULL)),
 CONSTRAINT pedidos_previsao_ck CHECK (previsao_entrega IS NULL OR previsao_entrega >= data_pedido),
 CONSTRAINT pedidos_cancelamento_ck CHECK (status <> 'cancelado' OR (cancelado_em IS NOT NULL AND cancelado_por IS NOT NULL AND status_antes_cancelamento IS NOT NULL AND char_length(btrim(motivo_cancelamento)) >= 5)),
 CONSTRAINT pedidos_cliente_fk FOREIGN KEY (cliente_id, empresa_id) REFERENCES public.clientes(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT pedidos_fornecedor_fk FOREIGN KEY (fornecedor_id, empresa_id) REFERENCES public.fornecedores(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX pedidos_empresa_tipo_data_idx ON public.pedidos (empresa_id, tipo, data_pedido DESC, numero DESC);
CREATE INDEX pedidos_empresa_tipo_status_idx ON public.pedidos (empresa_id, tipo, status);
CREATE INDEX pedidos_cliente_idx ON public.pedidos (cliente_id, empresa_id) WHERE cliente_id IS NOT NULL;
CREATE INDEX pedidos_fornecedor_idx ON public.pedidos (fornecedor_id, empresa_id) WHERE fornecedor_id IS NOT NULL;

CREATE TABLE public.pedido_itens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 pedido_id uuid NOT NULL,
 sequencia integer NOT NULL CHECK (sequencia > 0),
 produto_id uuid NOT NULL,
 produto_codigo text NOT NULL DEFAULT '',
 produto_descricao text NOT NULL,
 unidade_medida_id uuid,
 unidade text NOT NULL DEFAULT '',
 quantidade numeric(15,3) NOT NULL CHECK (quantidade > 0),
 preco_unitario numeric(15,2) NOT NULL CHECK (preco_unitario >= 0),
 desconto numeric(15,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
 acrescimo numeric(15,2) NOT NULL DEFAULT 0 CHECK (acrescimo >= 0),
 subtotal numeric(15,2) NOT NULL CHECK (subtotal >= 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (pedido_id, sequencia),
 CONSTRAINT pedido_itens_formula_subtotal_ck CHECK (subtotal = round(quantidade * preco_unitario, 2) - desconto + acrescimo),
 CONSTRAINT pedido_itens_pedido_fk FOREIGN KEY (pedido_id, empresa_id) REFERENCES public.pedidos(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT pedido_itens_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT pedido_itens_unidade_fk FOREIGN KEY (unidade_medida_id, empresa_id) REFERENCES public.unidades_medida(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX pedido_itens_produto_idx ON public.pedido_itens (produto_id, empresa_id);
CREATE INDEX pedido_itens_unidade_idx ON public.pedido_itens (unidade_medida_id, empresa_id) WHERE unidade_medida_id IS NOT NULL;
CREATE INDEX pedido_itens_empresa_idx ON public.pedido_itens (empresa_id);

CREATE TABLE public.pedido_parcelas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 pedido_id uuid NOT NULL,
 numero integer NOT NULL CHECK (numero > 0),
 vencimento date NOT NULL,
 valor numeric(15,2) NOT NULL CHECK (valor > 0),
 forma_pagamento_id uuid,
 forma_pagamento_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (pedido_id, numero),
 CONSTRAINT pedido_parcelas_pedido_fk FOREIGN KEY (pedido_id, empresa_id) REFERENCES public.pedidos(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT pedido_parcelas_forma_fk FOREIGN KEY (forma_pagamento_id, empresa_id) REFERENCES public.formas_pagamento(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX pedido_parcelas_empresa_vencimento_idx ON public.pedido_parcelas (empresa_id, vencimento);
CREATE INDEX pedido_parcelas_forma_idx ON public.pedido_parcelas (forma_pagamento_id, empresa_id) WHERE forma_pagamento_id IS NOT NULL;

CREATE TABLE public.pedido_historico (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 pedido_id uuid NOT NULL,
 evento text NOT NULL CHECK (evento IN ('criacao','edicao','confirmacao','processamento','conclusao','cancelamento')),
 status_anterior text,
 status_novo text NOT NULL,
 motivo text NOT NULL DEFAULT '',
 detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT pedido_historico_pedido_fk FOREIGN KEY (pedido_id, empresa_id) REFERENCES public.pedidos(id, empresa_id) ON DELETE CASCADE
);
CREATE INDEX pedido_historico_pedido_idx ON public.pedido_historico (pedido_id, created_at);
CREATE INDEX pedido_historico_empresa_idx ON public.pedido_historico (empresa_id);

GRANT SELECT ON public.pedidos, public.pedido_itens, public.pedido_parcelas, public.pedido_historico TO authenticated;
GRANT ALL ON public.pedidos, public.pedido_itens, public.pedido_parcelas, public.pedido_historico TO service_role;

ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY pedidos_read ON public.pedidos FOR SELECT TO authenticated USING (
 (tipo = 'entrada' AND empresa_id IN (SELECT public.allowed_companies('pedidos-entrada','visualizar')))
 OR (tipo = 'saida' AND empresa_id IN (SELECT public.allowed_companies('pedidos-saida','visualizar')))
);
CREATE POLICY pedido_itens_read ON public.pedido_itens FOR SELECT TO authenticated USING (pedido_id IN (SELECT p.id FROM public.pedidos p));
CREATE POLICY pedido_parcelas_read ON public.pedido_parcelas FOR SELECT TO authenticated USING (pedido_id IN (SELECT p.id FROM public.pedidos p));
CREATE POLICY pedido_historico_read ON public.pedido_historico FOR SELECT TO authenticated USING (pedido_id IN (SELECT p.id FROM public.pedidos p));

CREATE FUNCTION public.order_amount(_value text, _scale integer) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
BEGIN
 IF _value IS NULL OR _value !~ ('^[0-9]{1,12}(\.[0-9]{1,' || _scale::text || '})?$') THEN
  RAISE EXCEPTION 'Valor numérico inválido.' USING ERRCODE = 'NX001';
 END IF;
 RETURN _value::numeric;
END $$;
REVOKE ALL ON FUNCTION public.order_amount(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_amount(text, integer) TO authenticated, service_role;

CREATE FUNCTION public.order_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
 v_livres text[] := ARRAY['status','confirmado_em','confirmado_por','concluido_em','concluido_por','cancelado_em','cancelado_por','motivo_cancelamento','status_antes_cancelamento','updated_at','atualizado_por'];
 v_itens_total numeric; v_itens_qtd integer; v_parcelas_total numeric;
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF NEW.status <> 'rascunho' THEN RAISE EXCEPTION 'Um pedido deve ser criado como rascunho.' USING ERRCODE = 'NX001'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.id <> OLD.id OR NEW.empresa_id <> OLD.empresa_id OR NEW.tipo <> OLD.tipo OR NEW.numero <> OLD.numero THEN
  RAISE EXCEPTION 'Empresa, tipo e número do pedido não podem ser alterados.' USING ERRCODE = 'NX001';
 END IF;
 IF NEW.status <> OLD.status AND NOT (
  (OLD.status = 'rascunho' AND NEW.status IN ('confirmado','cancelado'))
  OR (OLD.status = 'confirmado' AND NEW.status IN ('em_processamento','cancelado'))
  OR (OLD.status = 'em_processamento' AND NEW.status IN ('concluido','cancelado'))
 ) THEN
  RAISE EXCEPTION 'Transição de status inválida.' USING ERRCODE = 'NX001';
 END IF;
 IF (OLD.status <> 'rascunho' OR NEW.status <> 'rascunho') AND (to_jsonb(NEW) - v_livres) IS DISTINCT FROM (to_jsonb(OLD) - v_livres) THEN
  RAISE EXCEPTION 'Somente pedidos em rascunho podem ser editados.' USING ERRCODE = 'NX001';
 END IF;
 IF OLD.status = 'rascunho' AND NEW.status = 'confirmado' THEN
  SELECT coalesce(sum(i.subtotal), 0), count(*) INTO v_itens_total, v_itens_qtd FROM public.pedido_itens i WHERE i.pedido_id = NEW.id;
  SELECT coalesce(sum(p.valor), 0) INTO v_parcelas_total FROM public.pedido_parcelas p WHERE p.pedido_id = NEW.id;
  IF v_itens_qtd = 0 THEN RAISE EXCEPTION 'Inclua ao menos um item antes de confirmar o pedido.' USING ERRCODE = 'NX001'; END IF;
  IF v_itens_total <> NEW.valor_total OR v_itens_qtd <> NEW.quantidade_itens THEN RAISE EXCEPTION 'Os totais do pedido não conferem com os itens.' USING ERRCODE = 'NX001'; END IF;
  IF v_parcelas_total <> NEW.valor_liquido THEN RAISE EXCEPTION 'A soma das parcelas deve ser igual ao valor líquido do pedido.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.order_child_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_pedido uuid; v_status text;
BEGIN
 IF TG_OP = 'DELETE' THEN v_pedido := OLD.pedido_id; ELSE v_pedido := NEW.pedido_id; END IF;
 IF TG_OP = 'UPDATE' AND (NEW.pedido_id <> OLD.pedido_id OR NEW.empresa_id <> OLD.empresa_id) THEN
  RAISE EXCEPTION 'O vínculo com o pedido não pode ser alterado.' USING ERRCODE = 'NX001';
 END IF;
 SELECT p.status INTO v_status FROM public.pedidos p WHERE p.id = v_pedido;
 IF FOUND AND v_status <> 'rascunho' THEN
  RAISE EXCEPTION 'Itens e parcelas só podem ser alterados em pedidos em rascunho.' USING ERRCODE = 'NX001';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.order_history_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 RAISE EXCEPTION 'O histórico do pedido não pode ser alterado.' USING ERRCODE = 'NX001';
END $$;

CREATE FUNCTION public.order_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes jsonb; v_depois jsonb; v_linha jsonb; v_acao text := lower(TG_OP);
BEGIN
 IF TG_OP <> 'INSERT' THEN v_antes := to_jsonb(OLD); END IF;
 IF TG_OP <> 'DELETE' THEN v_depois := to_jsonb(NEW); END IF;
 v_linha := coalesce(v_depois, v_antes);
 IF TG_OP = 'UPDATE' THEN
  IF NEW.status <> OLD.status THEN
   v_acao := CASE NEW.status WHEN 'confirmado' THEN 'confirmar' WHEN 'em_processamento' THEN 'processar' WHEN 'concluido' THEN 'concluir' ELSE 'cancelar' END;
  END IF;
 END IF;
 INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
 VALUES ((v_linha->>'empresa_id')::uuid, auth.uid(), v_acao, 'pedidos-' || (v_linha->>'tipo'), 'pedidos', (v_linha->>'id')::uuid, v_antes, v_depois);
 RETURN coalesce(NEW, OLD);
END $$;

REVOKE ALL ON FUNCTION public.order_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.order_child_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.order_history_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.order_audit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_guard(), public.order_child_guard(), public.order_history_guard(), public.order_audit() TO service_role;

CREATE TRIGGER pedidos_guard BEFORE INSERT OR UPDATE ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.order_guard();
CREATE TRIGGER pedidos_touch BEFORE UPDATE ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER pedidos_audit AFTER INSERT OR UPDATE OR DELETE ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.order_audit();
CREATE TRIGGER pedido_itens_guard BEFORE INSERT OR UPDATE OR DELETE ON public.pedido_itens FOR EACH ROW EXECUTE FUNCTION public.order_child_guard();
CREATE TRIGGER pedido_parcelas_guard BEFORE INSERT OR UPDATE OR DELETE ON public.pedido_parcelas FOR EACH ROW EXECUTE FUNCTION public.order_child_guard();
CREATE TRIGGER pedido_historico_guard BEFORE UPDATE ON public.pedido_historico FOR EACH ROW EXECUTE FUNCTION public.order_history_guard();

CREATE FUNCTION public.save_order(_empresa uuid, _tipo text, _id uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_novo boolean := _id IS NULL;
 v_modulo text;
 v_atual public.pedidos%ROWTYPE;
 v_pid uuid;
 v_parceiro uuid; v_pnome text; v_pdoc text; v_pstatus text;
 v_data date; v_prev date;
 v_desc numeric; v_acr numeric; v_total numeric := 0; v_liq numeric; v_soma numeric := 0;
 v_item jsonb; v_pos bigint; v_prod record;
 v_q numeric; v_pr numeric; v_d numeric; v_a numeric; v_sub numeric;
 v_linhas jsonb := '[]'::jsonb; v_parc jsonb := '[]'::jsonb; v_antigos uuid[] := '{}';
 v_venc date; v_val numeric; v_forma uuid; v_fnome text;
 v_antes jsonb; v_depois jsonb; v_num bigint; v_nome text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _tipo IS NULL OR _tipo NOT IN ('entrada','saida') THEN RAISE EXCEPTION 'Tipo de pedido inválido.' USING ERRCODE = 'NX001'; END IF;
 v_modulo := 'pedidos-' || _tipo;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies(v_modulo, CASE WHEN v_novo THEN 'criar' ELSE 'editar' END)) THEN
  RAISE EXCEPTION 'Você não tem permissão para salvar este pedido.' USING ERRCODE = '42501';
 END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados do pedido inválidos.' USING ERRCODE = 'NX001'; END IF;
 IF v_novo THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('pedidos:' || _empresa::text || ':' || _tipo, 0));
 ELSE
  SELECT * INTO v_atual FROM public.pedidos p WHERE p.id = _id AND p.empresa_id = _empresa AND p.tipo = _tipo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING ERRCODE = 'NX001'; END IF;
  IF v_atual.status <> 'rascunho' THEN RAISE EXCEPTION 'Somente pedidos em rascunho podem ser editados.' USING ERRCODE = 'NX001'; END IF;
  SELECT coalesce(array_agg(i.produto_id), '{}') INTO v_antigos FROM public.pedido_itens i WHERE i.pedido_id = _id;
  v_antes := jsonb_build_object(
   'itens', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.sequencia), '[]'::jsonb) FROM public.pedido_itens i WHERE i.pedido_id = _id),
   'parcelas', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.numero), '[]'::jsonb) FROM public.pedido_parcelas p WHERE p.pedido_id = _id));
 END IF;

 v_parceiro := nullif(_dados->>'parceiro_id', '')::uuid;
 IF _tipo = 'entrada' THEN
  SELECT f.nome, f.cpf_cnpj, f.status INTO v_pnome, v_pdoc, v_pstatus FROM public.fornecedores f WHERE f.id = v_parceiro AND f.empresa_id = _empresa;
 ELSE
  SELECT c.nome, c.cpf_cnpj, c.status INTO v_pnome, v_pdoc, v_pstatus FROM public.clientes c WHERE c.id = v_parceiro AND c.empresa_id = _empresa;
 END IF;
 IF NOT FOUND THEN
  RAISE EXCEPTION '%', CASE WHEN _tipo = 'entrada' THEN 'Selecione um fornecedor válido.' ELSE 'Selecione um cliente válido.' END USING ERRCODE = 'NX001';
 END IF;
 IF v_pstatus <> 'ativo' AND (v_novo OR v_parceiro IS DISTINCT FROM coalesce(v_atual.cliente_id, v_atual.fornecedor_id)) THEN
  RAISE EXCEPTION '%', CASE WHEN _tipo = 'entrada' THEN 'O fornecedor selecionado está inativo.' ELSE 'O cliente selecionado está inativo.' END USING ERRCODE = 'NX001';
 END IF;

 v_data := nullif(_dados->>'data_pedido', '')::date;
 IF v_data IS NULL THEN RAISE EXCEPTION 'Informe a data do pedido.' USING ERRCODE = 'NX001'; END IF;
 v_prev := nullif(_dados->>'previsao_entrega', '')::date;
 IF v_prev IS NOT NULL AND v_prev < v_data THEN RAISE EXCEPTION 'A previsão de entrega não pode ser anterior à data do pedido.' USING ERRCODE = 'NX001'; END IF;
 v_desc := public.order_amount(coalesce(_dados->>'desconto', '0'), 2);
 v_acr := public.order_amount(coalesce(_dados->>'acrescimo', '0'), 2);

 IF jsonb_typeof(_dados->'itens') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Informe de 1 a 200 itens no pedido.' USING ERRCODE = 'NX001';
 END IF;
 IF jsonb_array_length(_dados->'itens') NOT BETWEEN 1 AND 200 THEN
  RAISE EXCEPTION 'Informe de 1 a 200 itens no pedido.' USING ERRCODE = 'NX001';
 END IF;
 FOR v_item, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_dados->'itens') WITH ORDINALITY AS e(value, ordinality) LOOP
  SELECT p.id, p.codigo_interno, p.descricao, p.status, p.unidade_medida_id, coalesce(u.unidade, '') AS unidade INTO v_prod
  FROM public.produtos p LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
  WHERE p.id = nullif(v_item->>'produto_id', '')::uuid AND p.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um produto válido no item %.', v_pos USING ERRCODE = 'NX001'; END IF;
  IF v_prod.status <> 'ativo' AND NOT (v_prod.id = ANY (v_antigos)) THEN RAISE EXCEPTION 'O produto do item % está inativo.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_q := public.order_amount(v_item->>'quantidade', 3);
  IF v_q <= 0 THEN RAISE EXCEPTION 'A quantidade do item % deve ser maior que zero.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_pr := public.order_amount(v_item->>'preco_unitario', 2);
  v_d := public.order_amount(coalesce(v_item->>'desconto', '0'), 2);
  v_a := public.order_amount(coalesce(v_item->>'acrescimo', '0'), 2);
  v_sub := round(v_q * v_pr, 2) - v_d + v_a;
  IF v_sub < 0 THEN RAISE EXCEPTION 'O desconto do item % é maior que o valor do item.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_total := v_total + v_sub;
  v_linhas := v_linhas || jsonb_build_array(jsonb_build_object('sequencia', v_pos, 'produto_id', v_prod.id, 'produto_codigo', v_prod.codigo_interno, 'produto_descricao', v_prod.descricao,
   'unidade_medida_id', v_prod.unidade_medida_id, 'unidade', v_prod.unidade, 'quantidade', v_q, 'preco_unitario', v_pr, 'desconto', v_d, 'acrescimo', v_a, 'subtotal', v_sub));
 END LOOP;
 IF v_total > 9999999999999.99 THEN RAISE EXCEPTION 'O valor total do pedido excede o limite permitido.' USING ERRCODE = 'NX001'; END IF;
 IF v_desc > v_total THEN RAISE EXCEPTION 'O desconto não pode ser maior que o total dos itens.' USING ERRCODE = 'NX001'; END IF;
 v_liq := v_total - v_desc + v_acr;
 IF v_liq > 9999999999999.99 THEN RAISE EXCEPTION 'O valor líquido do pedido excede o limite permitido.' USING ERRCODE = 'NX001'; END IF;

 IF jsonb_typeof(_dados->'parcelas') = 'array' THEN
  IF jsonb_array_length(_dados->'parcelas') > 120 THEN
   RAISE EXCEPTION 'Informe no máximo 120 parcelas.' USING ERRCODE = 'NX001';
  END IF;
  FOR v_item, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_dados->'parcelas') WITH ORDINALITY AS e(value, ordinality) LOOP
   v_venc := nullif(v_item->>'vencimento', '')::date;
   IF v_venc IS NULL OR v_venc < v_data THEN RAISE EXCEPTION 'O vencimento da parcela % não pode ser anterior à data do pedido.', v_pos USING ERRCODE = 'NX001'; END IF;
   v_val := public.order_amount(v_item->>'valor', 2);
   IF v_val <= 0 THEN RAISE EXCEPTION 'O valor da parcela % deve ser maior que zero.', v_pos USING ERRCODE = 'NX001'; END IF;
   v_forma := nullif(v_item->>'forma_pagamento_id', '')::uuid;
   v_fnome := '';
   IF v_forma IS NOT NULL THEN
    SELECT f.nome INTO v_fnome FROM public.formas_pagamento f WHERE f.id = v_forma AND f.empresa_id = _empresa;
    IF NOT FOUND THEN RAISE EXCEPTION 'Selecione uma forma de pagamento válida na parcela %.', v_pos USING ERRCODE = 'NX001'; END IF;
   END IF;
   v_soma := v_soma + v_val;
   v_parc := v_parc || jsonb_build_array(jsonb_build_object('numero', v_pos, 'vencimento', v_venc, 'valor', v_val, 'forma_pagamento_id', v_forma, 'forma_pagamento_nome', v_fnome));
  END LOOP;
  IF jsonb_array_length(v_parc) > 0 AND v_soma <> v_liq THEN
   RAISE EXCEPTION 'A soma das parcelas (%) deve ser igual ao valor líquido do pedido (%).', v_soma, v_liq USING ERRCODE = 'NX001';
  END IF;
 ELSIF _dados ? 'parcelas' AND jsonb_typeof(_dados->'parcelas') <> 'null' THEN
  RAISE EXCEPTION 'Parcelas inválidas.' USING ERRCODE = 'NX001';
 END IF;

 IF v_novo THEN
  SELECT coalesce(max(p.numero), 0) + 1 INTO v_num FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = _tipo;
  INSERT INTO public.pedidos(empresa_id, tipo, numero, cliente_id, fornecedor_id, parceiro_nome, parceiro_documento, data_pedido, previsao_entrega, condicao_pagamento, observacoes,
   quantidade_itens, valor_total, desconto, acrescimo, valor_liquido, criado_por, atualizado_por)
  VALUES (_empresa, _tipo, v_num, CASE WHEN _tipo = 'saida' THEN v_parceiro END, CASE WHEN _tipo = 'entrada' THEN v_parceiro END, v_pnome, v_pdoc, v_data, v_prev,
   btrim(coalesce(_dados->>'condicao_pagamento', '')), btrim(coalesce(_dados->>'observacoes', '')),
   jsonb_array_length(v_linhas), v_total, v_desc, v_acr, v_liq, v_uid, v_uid)
  RETURNING id INTO v_pid;
 ELSE
  v_pid := _id;
  DELETE FROM public.pedido_parcelas p WHERE p.pedido_id = v_pid;
  DELETE FROM public.pedido_itens i WHERE i.pedido_id = v_pid;
  UPDATE public.pedidos p SET cliente_id = CASE WHEN _tipo = 'saida' THEN v_parceiro END, fornecedor_id = CASE WHEN _tipo = 'entrada' THEN v_parceiro END,
   parceiro_nome = v_pnome, parceiro_documento = v_pdoc, data_pedido = v_data, previsao_entrega = v_prev,
   condicao_pagamento = btrim(coalesce(_dados->>'condicao_pagamento', '')), observacoes = btrim(coalesce(_dados->>'observacoes', '')),
   quantidade_itens = jsonb_array_length(v_linhas), valor_total = v_total, desconto = v_desc, acrescimo = v_acr, valor_liquido = v_liq, atualizado_por = v_uid
  WHERE p.id = v_pid;
 END IF;

 INSERT INTO public.pedido_itens(empresa_id, pedido_id, sequencia, produto_id, produto_codigo, produto_descricao, unidade_medida_id, unidade, quantidade, preco_unitario, desconto, acrescimo, subtotal)
 SELECT _empresa, v_pid, x.sequencia, x.produto_id, x.produto_codigo, x.produto_descricao, x.unidade_medida_id, x.unidade, x.quantidade, x.preco_unitario, x.desconto, x.acrescimo, x.subtotal
 FROM jsonb_to_recordset(v_linhas) AS x(sequencia integer, produto_id uuid, produto_codigo text, produto_descricao text, unidade_medida_id uuid, unidade text, quantidade numeric, preco_unitario numeric, desconto numeric, acrescimo numeric, subtotal numeric);
 INSERT INTO public.pedido_parcelas(empresa_id, pedido_id, numero, vencimento, valor, forma_pagamento_id, forma_pagamento_nome)
 SELECT _empresa, v_pid, x.numero, x.vencimento, x.valor, x.forma_pagamento_id, x.forma_pagamento_nome
 FROM jsonb_to_recordset(v_parc) AS x(numero integer, vencimento date, valor numeric, forma_pagamento_id uuid, forma_pagamento_nome text);

 SELECT coalesce(pr.display_name, '') INTO v_nome FROM public.profiles pr WHERE pr.id = v_uid;
 INSERT INTO public.pedido_historico(empresa_id, pedido_id, evento, status_anterior, status_novo, detalhes, user_id, usuario_nome)
 VALUES (_empresa, v_pid, CASE WHEN v_novo THEN 'criacao' ELSE 'edicao' END, CASE WHEN v_novo THEN NULL ELSE 'rascunho' END, 'rascunho',
  jsonb_strip_nulls(jsonb_build_object('valor_liquido', v_liq, 'itens', jsonb_array_length(v_linhas), 'parcelas', jsonb_array_length(v_parc),
   'valor_liquido_anterior', CASE WHEN v_novo THEN NULL ELSE v_atual.valor_liquido END, 'itens_anterior', CASE WHEN v_novo THEN NULL ELSE v_atual.quantidade_itens END)),
  v_uid, coalesce(v_nome, ''));

 v_depois := jsonb_build_object(
  'itens', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.sequencia), '[]'::jsonb) FROM public.pedido_itens i WHERE i.pedido_id = v_pid),
  'parcelas', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.numero), '[]'::jsonb) FROM public.pedido_parcelas p WHERE p.pedido_id = v_pid));
 INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
 VALUES (_empresa, v_uid, CASE WHEN v_novo THEN 'insert' ELSE 'update' END, v_modulo, 'pedido_itens', v_pid, v_antes, v_depois);
 RETURN v_pid;
END $$;

CREATE FUNCTION public.change_order_status(_empresa uuid, _id uuid, _status text, _motivo text DEFAULT '') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_atual public.pedidos%ROWTYPE;
 v_motivo text := btrim(coalesce(_motivo, ''));
 v_pstatus text; v_nome text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _status IS NULL OR _status NOT IN ('confirmado','em_processamento','concluido','cancelado') THEN RAISE EXCEPTION 'Status inválido.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_atual FROM public.pedidos p WHERE p.id = _id AND p.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Você não tem permissão para alterar o status deste pedido.' USING ERRCODE = '42501';
 END IF;
 IF _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_atual.tipo, CASE WHEN _status = 'cancelado' THEN 'cancelar' ELSE 'aprovar' END)) THEN
  RAISE EXCEPTION 'Você não tem permissão para alterar o status deste pedido.' USING ERRCODE = '42501';
 END IF;
 IF v_atual.status = 'cancelado' THEN RAISE EXCEPTION 'Um pedido cancelado não pode mudar de status.' USING ERRCODE = 'NX001'; END IF;
 IF v_atual.status = 'concluido' THEN RAISE EXCEPTION 'Um pedido concluído não pode ser alterado.' USING ERRCODE = 'NX001'; END IF;
 IF NOT ((v_atual.status = 'rascunho' AND _status IN ('confirmado','cancelado'))
  OR (v_atual.status = 'confirmado' AND _status IN ('em_processamento','cancelado'))
  OR (v_atual.status = 'em_processamento' AND _status IN ('concluido','cancelado'))) THEN
  RAISE EXCEPTION 'Esta mudança de status não é permitida para o pedido.' USING ERRCODE = 'NX001';
 END IF;
 IF _status = 'cancelado' AND char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN
  RAISE EXCEPTION 'Informe o motivo do cancelamento (de 5 a 500 caracteres).' USING ERRCODE = 'NX001';
 END IF;
 IF _status = 'confirmado' THEN
  IF v_atual.tipo = 'entrada' THEN SELECT f.status INTO v_pstatus FROM public.fornecedores f WHERE f.id = v_atual.fornecedor_id;
  ELSE SELECT c.status INTO v_pstatus FROM public.clientes c WHERE c.id = v_atual.cliente_id; END IF;
  IF v_pstatus IS DISTINCT FROM 'ativo' THEN
   RAISE EXCEPTION '%', CASE WHEN v_atual.tipo = 'entrada' THEN 'O fornecedor do pedido está inativo.' ELSE 'O cliente do pedido está inativo.' END USING ERRCODE = 'NX001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.pedido_itens i JOIN public.produtos p ON p.id = i.produto_id WHERE i.pedido_id = _id AND p.status <> 'ativo') THEN
   RAISE EXCEPTION 'O pedido possui produtos inativos.' USING ERRCODE = 'NX001';
  END IF;
 END IF;
 UPDATE public.pedidos p SET status = _status, atualizado_por = v_uid,
  confirmado_em = CASE WHEN _status = 'confirmado' THEN now() ELSE p.confirmado_em END,
  confirmado_por = CASE WHEN _status = 'confirmado' THEN v_uid ELSE p.confirmado_por END,
  concluido_em = CASE WHEN _status = 'concluido' THEN now() ELSE p.concluido_em END,
  concluido_por = CASE WHEN _status = 'concluido' THEN v_uid ELSE p.concluido_por END,
  cancelado_em = CASE WHEN _status = 'cancelado' THEN now() ELSE p.cancelado_em END,
  cancelado_por = CASE WHEN _status = 'cancelado' THEN v_uid ELSE p.cancelado_por END,
  motivo_cancelamento = CASE WHEN _status = 'cancelado' THEN v_motivo ELSE p.motivo_cancelamento END,
  status_antes_cancelamento = CASE WHEN _status = 'cancelado' THEN v_atual.status ELSE p.status_antes_cancelamento END
 WHERE p.id = _id;
 SELECT coalesce(pr.display_name, '') INTO v_nome FROM public.profiles pr WHERE pr.id = v_uid;
 INSERT INTO public.pedido_historico(empresa_id, pedido_id, evento, status_anterior, status_novo, motivo, detalhes, user_id, usuario_nome)
 VALUES (_empresa, _id, CASE _status WHEN 'confirmado' THEN 'confirmacao' WHEN 'em_processamento' THEN 'processamento' WHEN 'concluido' THEN 'conclusao' ELSE 'cancelamento' END,
  v_atual.status, _status, CASE WHEN _status = 'cancelado' THEN v_motivo ELSE '' END,
  jsonb_build_object('valor_liquido', v_atual.valor_liquido, 'itens', v_atual.quantidade_itens), v_uid, coalesce(v_nome, ''));
 RETURN _status;
END $$;

REVOKE ALL ON FUNCTION public.save_order(uuid, text, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.change_order_status(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_order(uuid, text, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.change_order_status(uuid, uuid, text, text) TO authenticated, service_role;