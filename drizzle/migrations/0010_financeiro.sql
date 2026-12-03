-- ===== Permissions for the two new finance modules =====
INSERT INTO public.permissoes(modulo, acao)
SELECT m, a FROM unnest(ARRAY['categorias-financeiras','transferencias-financeiras']) m
CROSS JOIN unnest(ARRAY['visualizar','criar','editar','excluir','aprovar','cancelar','baixar','estornar']) a
WHERE NOT EXISTS (SELECT 1 FROM public.permissoes p WHERE p.modulo = m AND p.acao = a);

-- Profiles that already hold every earlier permission (administrators) receive the new ones.
INSERT INTO public.perfil_permissoes(perfil_id, permissao_id)
SELECT pf.id, p.id FROM public.perfis pf CROSS JOIN public.permissoes p
WHERE p.modulo IN ('categorias-financeiras','transferencias-financeiras')
 AND NOT EXISTS (SELECT 1 FROM public.permissoes o WHERE o.modulo NOT IN ('categorias-financeiras','transferencias-financeiras')
  AND NOT EXISTS (SELECT 1 FROM public.perfil_permissoes pp WHERE pp.perfil_id = pf.id AND pp.permissao_id = o.id))
 AND NOT EXISTS (SELECT 1 FROM public.perfil_permissoes pp WHERE pp.perfil_id = pf.id AND pp.permissao_id = p.id);

-- ===== Tables =====
CREATE TABLE public.categorias_financeiras (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 100),
 tipo text NOT NULL CHECK (tipo IN ('receita','despesa','transferencia')),
 categoria_pai_id uuid,
 descricao text NOT NULL DEFAULT '' CHECK (length(descricao) <= 500),
 status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 CONSTRAINT categorias_financeiras_pai_fk FOREIGN KEY (categoria_pai_id, empresa_id) REFERENCES public.categorias_financeiras(id, empresa_id) ON DELETE RESTRICT,
 CHECK (categoria_pai_id IS NULL OR categoria_pai_id <> id)
);
CREATE INDEX categorias_financeiras_empresa_idx ON public.categorias_financeiras (empresa_id, tipo, nome);
CREATE INDEX categorias_financeiras_pai_idx ON public.categorias_financeiras (categoria_pai_id);

CREATE TABLE public.financeiro_titulos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 tipo text NOT NULL CHECK (tipo IN ('pagar','receber')),
 numero bigint NOT NULL CHECK (numero > 0),
 cliente_id uuid,
 fornecedor_id uuid,
 parceiro_nome text NOT NULL DEFAULT '',
 parceiro_documento text NOT NULL DEFAULT '',
 origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual','pedido_entrada','pedido_saida')),
 origem_id uuid,
 documento text NOT NULL DEFAULT '' CHECK (length(documento) <= 60),
 descricao text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 2 AND 200),
 categoria_id uuid,
 data_emissao date NOT NULL,
 observacoes text NOT NULL DEFAULT '' CHECK (length(observacoes) <= 2000),
 valor_original numeric(14,2) NOT NULL CHECK (valor_original > 0),
 juros numeric(14,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
 multa numeric(14,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
 desconto numeric(14,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
 valor_baixado numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_baixado >= 0),
 valor_atualizado numeric(14,2) GENERATED ALWAYS AS (valor_original + juros + multa - desconto) STORED,
 saldo numeric(14,2) GENERATED ALWAYS AS (valor_original - valor_baixado) STORED,
 quantidade_parcelas integer NOT NULL CHECK (quantidade_parcelas > 0),
 status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','parcial','quitado','cancelado')),
 criado_por uuid,
 criado_por_nome text NOT NULL DEFAULT '',
 atualizado_por uuid,
 cancelado_em timestamptz,
 cancelado_por uuid,
 motivo_cancelamento text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (empresa_id, tipo, numero),
 CHECK (valor_baixado <= valor_original),
 CHECK ((tipo = 'pagar' AND cliente_id IS NULL) OR (tipo = 'receber' AND fornecedor_id IS NULL)),
 CHECK ((origem = 'manual') = (origem_id IS NULL)),
 CONSTRAINT financeiro_titulos_cliente_fk FOREIGN KEY (cliente_id, empresa_id) REFERENCES public.clientes(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_titulos_fornecedor_fk FOREIGN KEY (fornecedor_id, empresa_id) REFERENCES public.fornecedores(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_titulos_categoria_fk FOREIGN KEY (categoria_id, empresa_id) REFERENCES public.categorias_financeiras(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_titulos_pedido_fk FOREIGN KEY (origem_id, empresa_id) REFERENCES public.pedidos(id, empresa_id) ON DELETE RESTRICT
);
-- One active financial document per source order: duplicate generation is impossible.
CREATE UNIQUE INDEX financeiro_titulos_origem_key ON public.financeiro_titulos (empresa_id, origem, origem_id) WHERE origem_id IS NOT NULL AND status <> 'cancelado';
CREATE INDEX financeiro_titulos_cliente_idx ON public.financeiro_titulos (cliente_id);
CREATE INDEX financeiro_titulos_fornecedor_idx ON public.financeiro_titulos (fornecedor_id);
CREATE INDEX financeiro_titulos_categoria_idx ON public.financeiro_titulos (categoria_id);
CREATE INDEX financeiro_titulos_origem_idx ON public.financeiro_titulos (origem_id);

CREATE TABLE public.financeiro_parcelas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 titulo_id uuid NOT NULL,
 tipo text NOT NULL CHECK (tipo IN ('pagar','receber')),
 numero integer NOT NULL CHECK (numero > 0),
 pedido_parcela_id uuid REFERENCES public.pedido_parcelas(id) ON DELETE SET NULL,
 vencimento date NOT NULL,
 valor_original numeric(14,2) NOT NULL CHECK (valor_original > 0),
 juros numeric(14,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
 multa numeric(14,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
 desconto numeric(14,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
 valor_baixado numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_baixado >= 0),
 valor_atualizado numeric(14,2) GENERATED ALWAYS AS (valor_original + juros + multa - desconto) STORED,
 saldo numeric(14,2) GENERATED ALWAYS AS (valor_original - valor_baixado) STORED,
 forma_pagamento_id uuid,
 forma_pagamento_nome text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','parcial','quitado','cancelado')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (titulo_id, numero),
 CHECK (valor_baixado <= valor_original),
 CONSTRAINT financeiro_parcelas_titulo_fk FOREIGN KEY (titulo_id, empresa_id) REFERENCES public.financeiro_titulos(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT financeiro_parcelas_forma_fk FOREIGN KEY (forma_pagamento_id, empresa_id) REFERENCES public.formas_pagamento(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX financeiro_parcelas_lista_idx ON public.financeiro_parcelas (empresa_id, tipo, status, vencimento);
CREATE INDEX financeiro_parcelas_forma_idx ON public.financeiro_parcelas (forma_pagamento_id);
CREATE INDEX financeiro_parcelas_pedido_parcela_idx ON public.financeiro_parcelas (pedido_parcela_id);

CREATE TABLE public.financeiro_baixas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 tipo text NOT NULL CHECK (tipo IN ('pagar','receber')),
 titulo_id uuid NOT NULL,
 parcela_id uuid NOT NULL,
 titulo_numero bigint NOT NULL,
 parcela_numero integer NOT NULL,
 parceiro_nome text NOT NULL DEFAULT '',
 data_baixa date NOT NULL,
 conta_bancaria_id uuid NOT NULL,
 conta_nome text NOT NULL DEFAULT '',
 forma_pagamento_id uuid,
 forma_pagamento_nome text NOT NULL DEFAULT '',
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 juros numeric(14,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
 multa numeric(14,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
 desconto numeric(14,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
 valor_movimento numeric(14,2) GENERATED ALWAYS AS (valor + juros + multa - desconto) STORED,
 observacao text NOT NULL DEFAULT '' CHECK (length(observacao) <= 1000),
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 chave_idempotencia uuid NOT NULL,
 estornada_em timestamptz,
 estornada_por uuid,
 estornada_por_nome text NOT NULL DEFAULT '',
 motivo_estorno text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (empresa_id, numero),
 UNIQUE (empresa_id, chave_idempotencia),
 CHECK (valor + juros + multa - desconto > 0),
 CONSTRAINT financeiro_baixas_titulo_fk FOREIGN KEY (titulo_id, empresa_id) REFERENCES public.financeiro_titulos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_baixas_parcela_fk FOREIGN KEY (parcela_id, empresa_id) REFERENCES public.financeiro_parcelas(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_baixas_conta_fk FOREIGN KEY (conta_bancaria_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_baixas_forma_fk FOREIGN KEY (forma_pagamento_id, empresa_id) REFERENCES public.formas_pagamento(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX financeiro_baixas_lista_idx ON public.financeiro_baixas (empresa_id, tipo, data_baixa DESC, numero DESC);
CREATE INDEX financeiro_baixas_titulo_idx ON public.financeiro_baixas (titulo_id);
CREATE INDEX financeiro_baixas_parcela_idx ON public.financeiro_baixas (parcela_id);
CREATE INDEX financeiro_baixas_conta_idx ON public.financeiro_baixas (conta_bancaria_id);
CREATE INDEX financeiro_baixas_forma_idx ON public.financeiro_baixas (forma_pagamento_id);

CREATE TABLE public.financeiro_transferencias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 conta_origem_id uuid NOT NULL,
 conta_destino_id uuid NOT NULL,
 conta_origem_nome text NOT NULL DEFAULT '',
 conta_destino_nome text NOT NULL DEFAULT '',
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 data_transferencia date NOT NULL,
 categoria_id uuid,
 descricao text NOT NULL DEFAULT '' CHECK (length(descricao) <= 200),
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 chave_idempotencia uuid NOT NULL,
 estornada_em timestamptz,
 estornada_por uuid,
 estornada_por_nome text NOT NULL DEFAULT '',
 motivo_estorno text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 UNIQUE (empresa_id, numero),
 UNIQUE (empresa_id, chave_idempotencia),
 CHECK (conta_origem_id <> conta_destino_id),
 CONSTRAINT financeiro_transferencias_origem_fk FOREIGN KEY (conta_origem_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_transferencias_destino_fk FOREIGN KEY (conta_destino_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_transferencias_categoria_fk FOREIGN KEY (categoria_id, empresa_id) REFERENCES public.categorias_financeiras(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX financeiro_transferencias_origem_idx ON public.financeiro_transferencias (conta_origem_id);
CREATE INDEX financeiro_transferencias_destino_idx ON public.financeiro_transferencias (conta_destino_id);
CREATE INDEX financeiro_transferencias_categoria_idx ON public.financeiro_transferencias (categoria_id);

CREATE TABLE public.financeiro_movimentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ordem bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 conta_bancaria_id uuid NOT NULL,
 data_movimento date NOT NULL,
 sentido smallint NOT NULL CHECK (sentido IN (1, -1)),
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 origem text NOT NULL CHECK (origem IN ('baixa_pagar','baixa_receber','transferencia')),
 baixa_id uuid,
 transferencia_id uuid,
 estorno_de uuid REFERENCES public.financeiro_movimentos(id) ON DELETE RESTRICT,
 categoria_id uuid,
 descricao text NOT NULL DEFAULT '',
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((baixa_id IS NOT NULL) <> (transferencia_id IS NOT NULL)),
 CHECK ((origem = 'transferencia') = (transferencia_id IS NOT NULL)),
 CONSTRAINT financeiro_movimentos_conta_fk FOREIGN KEY (conta_bancaria_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_movimentos_baixa_fk FOREIGN KEY (baixa_id, empresa_id) REFERENCES public.financeiro_baixas(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_movimentos_transferencia_fk FOREIGN KEY (transferencia_id, empresa_id) REFERENCES public.financeiro_transferencias(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT financeiro_movimentos_categoria_fk FOREIGN KEY (categoria_id, empresa_id) REFERENCES public.categorias_financeiras(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX financeiro_movimentos_extrato_idx ON public.financeiro_movimentos (empresa_id, conta_bancaria_id, data_movimento, ordem);
CREATE INDEX financeiro_movimentos_data_idx ON public.financeiro_movimentos (empresa_id, data_movimento);
CREATE INDEX financeiro_movimentos_conta_idx ON public.financeiro_movimentos (conta_bancaria_id);
CREATE INDEX financeiro_movimentos_baixa_idx ON public.financeiro_movimentos (baixa_id);
CREATE INDEX financeiro_movimentos_transferencia_idx ON public.financeiro_movimentos (transferencia_id);
CREATE INDEX financeiro_movimentos_categoria_idx ON public.financeiro_movimentos (categoria_id);
-- A movement can be reversed only once.
CREATE UNIQUE INDEX financeiro_movimentos_estorno_key ON public.financeiro_movimentos (estorno_de) WHERE estorno_de IS NOT NULL;

-- ===== Grants and row-level security: read-only for users =====
GRANT SELECT ON public.categorias_financeiras, public.financeiro_titulos, public.financeiro_parcelas, public.financeiro_baixas, public.financeiro_transferencias, public.financeiro_movimentos TO authenticated;
GRANT ALL ON public.categorias_financeiras, public.financeiro_titulos, public.financeiro_parcelas, public.financeiro_baixas, public.financeiro_transferencias, public.financeiro_movimentos TO service_role;
ALTER TABLE public.categorias_financeiras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_titulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_baixas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_transferencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_movimentos ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.finance_companies() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT DISTINCT r.empresa_id FROM public.user_roles r
 JOIN public.empresas e ON e.id = r.empresa_id
 JOIN public.perfil_permissoes pp ON pp.perfil_id = r.perfil_id
 JOIN public.permissoes p ON p.id = pp.permissao_id
 WHERE r.user_id = auth.uid() AND r.status = 'ativo' AND e.status = 'ativa' AND p.acao = 'visualizar'
  AND p.modulo IN ('contas-pagar','contas-receber','baixa-documentos','contas-bancarias','fluxo-caixa','categorias-financeiras','transferencias-financeiras')
$$;
REVOKE ALL ON FUNCTION public.finance_companies() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_companies() TO authenticated, service_role;

CREATE POLICY categorias_financeiras_read ON public.categorias_financeiras FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.finance_companies()));
CREATE POLICY financeiro_titulos_read ON public.financeiro_titulos FOR SELECT TO authenticated
 USING ((tipo = 'pagar' AND empresa_id IN (SELECT public.allowed_companies('contas-pagar','visualizar')))
  OR (tipo = 'receber' AND empresa_id IN (SELECT public.allowed_companies('contas-receber','visualizar'))));
CREATE POLICY financeiro_parcelas_read ON public.financeiro_parcelas FOR SELECT TO authenticated
 USING ((tipo = 'pagar' AND empresa_id IN (SELECT public.allowed_companies('contas-pagar','visualizar')))
  OR (tipo = 'receber' AND empresa_id IN (SELECT public.allowed_companies('contas-receber','visualizar'))));
CREATE POLICY financeiro_baixas_read ON public.financeiro_baixas FOR SELECT TO authenticated
 USING ((tipo = 'pagar' AND empresa_id IN (SELECT public.allowed_companies('contas-pagar','visualizar')))
  OR (tipo = 'receber' AND empresa_id IN (SELECT public.allowed_companies('contas-receber','visualizar'))));
CREATE POLICY financeiro_transferencias_read ON public.financeiro_transferencias FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.allowed_companies('transferencias-financeiras','visualizar')));
CREATE POLICY financeiro_movimentos_read ON public.financeiro_movimentos FOR SELECT TO authenticated
 USING (empresa_id IN (SELECT public.allowed_companies('contas-bancarias','visualizar'))
  OR empresa_id IN (SELECT public.allowed_companies('fluxo-caixa','visualizar')));

-- ===== Guards: effective settlements, transfers and movements are never deleted or rewritten =====
CREATE FUNCTION public.finance_ledger_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
  RAISE EXCEPTION 'Um registro financeiro efetivado não pode ser excluído; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 IF TG_TABLE_NAME = 'financeiro_movimentos' THEN
  RAISE EXCEPTION 'Um movimento financeiro não pode ser alterado; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 IF OLD.estornada_em IS NOT NULL OR NEW.estornada_em IS NULL
  OR (to_jsonb(NEW) - ARRAY['estornada_em','estornada_por','estornada_por_nome','motivo_estorno'])
   IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['estornada_em','estornada_por','estornada_por_nome','motivo_estorno']) THEN
  RAISE EXCEPTION 'Um registro financeiro efetivado não pode ser alterado; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER financeiro_movimentos_guard BEFORE UPDATE OR DELETE ON public.financeiro_movimentos FOR EACH ROW EXECUTE FUNCTION public.finance_ledger_guard();
CREATE TRIGGER financeiro_baixas_guard BEFORE UPDATE OR DELETE ON public.financeiro_baixas FOR EACH ROW EXECUTE FUNCTION public.finance_ledger_guard();
CREATE TRIGGER financeiro_transferencias_guard BEFORE UPDATE OR DELETE ON public.financeiro_transferencias FOR EACH ROW EXECUTE FUNCTION public.finance_ledger_guard();
CREATE TRIGGER categorias_financeiras_touch BEFORE UPDATE ON public.categorias_financeiras FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER financeiro_titulos_touch BEFORE UPDATE ON public.financeiro_titulos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER financeiro_parcelas_touch BEFORE UPDATE ON public.financeiro_parcelas FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Internal helpers (not callable by users) =====
CREATE FUNCTION public.finance_lock(_empresa uuid) RETURNS void LANGUAGE sql SET search_path TO 'public' AS $$
 SELECT pg_advisory_xact_lock(hashtextextended('financeiro:' || _empresa::text, 0))
$$;
CREATE FUNCTION public.finance_today() RETURNS date LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date
$$;
CREATE FUNCTION public.finance_money(_value text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
BEGIN
 IF _value IS NULL OR btrim(_value) = '' THEN RETURN 0; END IF;
 IF _value !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' THEN RAISE EXCEPTION 'Informe valores com até 2 casas decimais.' USING ERRCODE = 'NX001'; END IF;
 RETURN _value::numeric(14,2);
END $$;
CREATE FUNCTION public.finance_require(_empresa uuid, _modulo text, _acao text) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies(_modulo, _acao)) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
END $$;

CREATE FUNCTION public.finance_insert_installments(_empresa uuid, _titulo uuid, _tipo text, _parcelas jsonb) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_p jsonb; v_i bigint; v_valor numeric(14,2); v_total numeric(14,2) := 0; v_forma uuid; v_forma_nome text;
BEGIN
 IF _parcelas IS NULL OR jsonb_typeof(_parcelas) <> 'array' OR jsonb_array_length(_parcelas) NOT BETWEEN 1 AND 120 THEN
  RAISE EXCEPTION 'Informe de 1 a 120 parcelas.' USING ERRCODE = 'NX001';
 END IF;
 FOR v_p, v_i IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_parcelas) WITH ORDINALITY e LOOP
  v_valor := public.finance_money(v_p ->> 'valor');
  IF v_valor <= 0 THEN RAISE EXCEPTION 'O valor da parcela % deve ser maior que zero.', v_i USING ERRCODE = 'NX001'; END IF;
  IF coalesce(v_p ->> 'vencimento', '') = '' THEN RAISE EXCEPTION 'Informe o vencimento da parcela %.', v_i USING ERRCODE = 'NX001'; END IF;
  v_forma := nullif(v_p ->> 'forma_pagamento_id', '')::uuid; v_forma_nome := '';
  IF v_forma IS NOT NULL THEN
   SELECT f.nome INTO v_forma_nome FROM public.formas_pagamento f WHERE f.id = v_forma AND f.empresa_id = _empresa;
   IF NOT FOUND THEN RAISE EXCEPTION 'A forma de pagamento da parcela % não foi encontrada.', v_i USING ERRCODE = 'NX001'; END IF;
  END IF;
  INSERT INTO public.financeiro_parcelas(empresa_id, titulo_id, tipo, numero, vencimento, valor_original, forma_pagamento_id, forma_pagamento_nome)
  VALUES (_empresa, _titulo, _tipo, v_i::integer, (v_p ->> 'vencimento')::date, v_valor, v_forma, coalesce(v_forma_nome, ''));
  v_total := v_total + v_valor;
 END LOOP;
 RETURN v_total;
END $$;

-- Recomputes the document totals and status from its installments (never typed by hand).
CREATE FUNCTION public.finance_refresh_title(_titulo uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 UPDATE public.financeiro_titulos t SET juros = s.juros, multa = s.multa, desconto = s.desconto, valor_baixado = s.baixado,
  status = CASE WHEN t.status = 'cancelado' THEN 'cancelado' WHEN s.baixado = t.valor_original THEN 'quitado' WHEN s.baixado > 0 THEN 'parcial' ELSE 'aberto' END
 FROM (SELECT coalesce(sum(p.juros), 0) juros, coalesce(sum(p.multa), 0) multa, coalesce(sum(p.desconto), 0) desconto, coalesce(sum(p.valor_baixado), 0) baixado
  FROM public.financeiro_parcelas p WHERE p.titulo_id = _titulo) s
 WHERE t.id = _titulo
$$;

CREATE FUNCTION public.finance_cancel_title_internal(_empresa uuid, _titulo uuid, _motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_old public.financeiro_titulos%ROWTYPE; v_new public.financeiro_titulos%ROWTYPE;
BEGIN
 SELECT * INTO v_old FROM public.financeiro_titulos t WHERE t.id = _titulo AND t.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_old.status = 'cancelado' THEN RAISE EXCEPTION 'Esta conta já está cancelada.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM public.financeiro_baixas b WHERE b.titulo_id = _titulo AND b.estornada_em IS NULL) THEN
  RAISE EXCEPTION 'Esta conta possui baixas. Estorne as baixas antes de cancelar.' USING ERRCODE = 'NX001';
 END IF;
 UPDATE public.financeiro_parcelas p SET status = 'cancelado' WHERE p.titulo_id = _titulo;
 UPDATE public.financeiro_titulos t SET status = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid(), motivo_cancelamento = _motivo, atualizado_por = auth.uid()
 WHERE t.id = _titulo RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'cancelar', 'contas-' || v_old.tipo, 'financeiro_titulos', _titulo, to_jsonb(v_old), to_jsonb(v_new));
END $$;

-- Generates the payable/receivable of an order exactly once (idempotent).
CREATE FUNCTION public.finance_post_order(_empresa uuid, _pedido uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ped public.pedidos%ROWTYPE; v_tipo text; v_id uuid; v_numero bigint; v_soma numeric(14,2); v_qtd integer; v_descricao text; v_new public.financeiro_titulos%ROWTYPE;
BEGIN
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_ped FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_ped.status NOT IN ('confirmado','em_processamento','concluido') THEN
  RAISE EXCEPTION 'Somente pedidos confirmados geram contas financeiras.' USING ERRCODE = 'NX001';
 END IF;
 SELECT t.id INTO v_id FROM public.financeiro_titulos t
 WHERE t.empresa_id = _empresa AND t.origem = 'pedido_' || v_ped.tipo AND t.origem_id = _pedido AND t.status <> 'cancelado';
 IF FOUND THEN RETURN v_id; END IF;
 IF v_ped.valor_liquido <= 0 THEN RETURN NULL; END IF;
 IF v_ped.tipo = 'entrada' THEN v_tipo := 'pagar'; v_descricao := 'Pedido de entrada nº ' || v_ped.numero;
 ELSE v_tipo := 'receber'; v_descricao := 'Pedido de saída nº ' || v_ped.numero; END IF;
 SELECT coalesce(sum(pp.valor), 0), count(*) INTO v_soma, v_qtd FROM public.pedido_parcelas pp WHERE pp.pedido_id = _pedido;
 IF v_qtd > 0 AND v_soma <> v_ped.valor_liquido THEN
  RAISE EXCEPTION 'As parcelas do pedido não correspondem ao valor do pedido.' USING ERRCODE = 'NX001';
 END IF;
 SELECT coalesce(max(t.numero), 0) + 1 INTO v_numero FROM public.financeiro_titulos t WHERE t.empresa_id = _empresa AND t.tipo = v_tipo;
 INSERT INTO public.financeiro_titulos(empresa_id, tipo, numero, cliente_id, fornecedor_id, parceiro_nome, parceiro_documento, origem, origem_id,
  documento, descricao, data_emissao, valor_original, quantidade_parcelas, criado_por, criado_por_nome)
 VALUES (_empresa, v_tipo, v_numero, v_ped.cliente_id, v_ped.fornecedor_id, v_ped.parceiro_nome, v_ped.parceiro_documento, 'pedido_' || v_ped.tipo, _pedido,
  'Pedido nº ' || v_ped.numero, v_descricao, v_ped.data_pedido, v_ped.valor_liquido, greatest(v_qtd, 1), auth.uid(), public.stock_user_name())
 RETURNING id INTO v_id;
 IF v_qtd > 0 THEN
  INSERT INTO public.financeiro_parcelas(empresa_id, titulo_id, tipo, numero, pedido_parcela_id, vencimento, valor_original, forma_pagamento_id, forma_pagamento_nome)
  SELECT _empresa, v_id, v_tipo, (row_number() OVER (ORDER BY pp.numero))::integer, pp.id, pp.vencimento, pp.valor, pp.forma_pagamento_id, pp.forma_pagamento_nome
  FROM public.pedido_parcelas pp WHERE pp.pedido_id = _pedido;
 ELSE
  INSERT INTO public.financeiro_parcelas(empresa_id, titulo_id, tipo, numero, vencimento, valor_original)
  VALUES (_empresa, v_id, v_tipo, 1, v_ped.data_pedido, v_ped.valor_liquido);
 END IF;
 SELECT * INTO v_new FROM public.financeiro_titulos t WHERE t.id = v_id;
 PERFORM public.stock_audit(_empresa, 'criar', 'contas-' || v_tipo, 'financeiro_titulos', v_id, NULL, to_jsonb(v_new));
 RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.finance_lock(uuid), public.finance_today(), public.finance_money(text), public.finance_require(uuid, text, text),
 public.finance_insert_installments(uuid, uuid, text, jsonb), public.finance_refresh_title(uuid), public.finance_cancel_title_internal(uuid, uuid, text),
 public.finance_post_order(uuid, uuid), public.finance_ledger_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_lock(uuid), public.finance_today(), public.finance_money(text), public.finance_require(uuid, text, text),
 public.finance_insert_installments(uuid, uuid, text, jsonb), public.finance_refresh_title(uuid), public.finance_cancel_title_internal(uuid, uuid, text),
 public.finance_post_order(uuid, uuid) TO service_role;

-- ===== Operations callable by users (permission-checked, transactional, audited) =====
CREATE FUNCTION public.save_finance_category(_empresa uuid, _id uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_nome text := btrim(coalesce(_dados ->> 'nome', ''));
 v_tipo text := _dados ->> 'tipo';
 v_pai uuid := nullif(_dados ->> 'categoria_pai_id', '')::uuid;
 v_desc text := btrim(coalesce(_dados ->> 'descricao', ''));
 v_status text := coalesce(_dados ->> 'status', 'ativo');
 v_acao text := 'editar';
 v_pai_tipo text; v_ciclo boolean;
 v_old public.categorias_financeiras%ROWTYPE; v_new public.categorias_financeiras%ROWTYPE;
BEGIN
 IF _id IS NULL THEN v_acao := 'criar'; END IF;
 PERFORM public.finance_require(_empresa, 'categorias-financeiras', v_acao);
 IF char_length(v_nome) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Informe o nome da categoria (de 2 a 100 caracteres).' USING ERRCODE = 'NX001'; END IF;
 IF v_tipo IS NULL OR v_tipo NOT IN ('receita','despesa','transferencia') THEN RAISE EXCEPTION 'Selecione o tipo da categoria.' USING ERRCODE = 'NX001'; END IF;
 IF v_status NOT IN ('ativo','inativo') THEN RAISE EXCEPTION 'Status inválido.' USING ERRCODE = 'NX001'; END IF;
 IF char_length(v_desc) > 500 THEN RAISE EXCEPTION 'Use no máximo 500 caracteres na descrição.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 IF v_pai IS NOT NULL THEN
  SELECT c.tipo INTO v_pai_tipo FROM public.categorias_financeiras c WHERE c.id = v_pai AND c.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'A categoria superior não foi encontrada.' USING ERRCODE = 'NX001'; END IF;
  IF v_pai_tipo <> v_tipo THEN RAISE EXCEPTION 'A categoria superior deve ser do mesmo tipo.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 IF EXISTS (SELECT 1 FROM public.categorias_financeiras c WHERE c.empresa_id = _empresa AND c.tipo = v_tipo
  AND c.categoria_pai_id IS NOT DISTINCT FROM v_pai AND lower(btrim(c.nome)) = lower(v_nome) AND c.id IS DISTINCT FROM _id) THEN
  RAISE EXCEPTION 'Já existe uma categoria com este nome neste nível.' USING ERRCODE = 'NX001';
 END IF;
 IF _id IS NULL THEN
  INSERT INTO public.categorias_financeiras(empresa_id, nome, tipo, categoria_pai_id, descricao, status)
  VALUES (_empresa, v_nome, v_tipo, v_pai, v_desc, v_status) RETURNING * INTO v_new;
  PERFORM public.stock_audit(_empresa, 'criar', 'categorias-financeiras', 'categorias_financeiras', v_new.id, NULL, to_jsonb(v_new));
  RETURN v_new.id;
 END IF;
 SELECT * INTO v_old FROM public.categorias_financeiras c WHERE c.id = _id AND c.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Categoria não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_old.tipo <> v_tipo THEN RAISE EXCEPTION 'O tipo de uma categoria não pode ser alterado.' USING ERRCODE = 'NX001'; END IF;
 IF v_pai IS NOT NULL THEN
  WITH RECURSIVE parents AS (
   SELECT c.id, c.categoria_pai_id FROM public.categorias_financeiras c WHERE c.id = v_pai AND c.empresa_id = _empresa
   UNION SELECT c.id, c.categoria_pai_id FROM public.categorias_financeiras c JOIN parents p ON c.id = p.categoria_pai_id WHERE c.empresa_id = _empresa
  ) SELECT EXISTS (SELECT 1 FROM parents WHERE parents.id = _id) INTO v_ciclo;
  IF v_ciclo THEN RAISE EXCEPTION 'A hierarquia de categorias não pode conter ciclos.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 UPDATE public.categorias_financeiras c SET nome = v_nome, categoria_pai_id = v_pai, descricao = v_desc, status = v_status WHERE c.id = _id RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'editar', 'categorias-financeiras', 'categorias_financeiras', _id, to_jsonb(v_old), to_jsonb(v_new));
 RETURN _id;
END $$;

CREATE FUNCTION public.save_finance_title(_empresa uuid, _tipo text, _id uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_parceiro uuid := nullif(_dados ->> 'parceiro_id', '')::uuid;
 v_categoria uuid := nullif(_dados ->> 'categoria_id', '')::uuid;
 v_descricao text := btrim(coalesce(_dados ->> 'descricao', ''));
 v_documento text := btrim(coalesce(_dados ->> 'documento', ''));
 v_obs text := btrim(coalesce(_dados ->> 'observacoes', ''));
 v_acao text := 'editar'; v_cat_esperada text := 'receita';
 v_cliente uuid; v_fornecedor uuid;
 v_emissao date;
 v_nome text := ''; v_doc text := ''; v_pstatus text; v_cat public.categorias_financeiras%ROWTYPE;
 v_id uuid; v_numero bigint; v_total numeric(14,2); v_livre boolean; v_tem_parcelas boolean;
 v_old public.financeiro_titulos%ROWTYPE; v_new public.financeiro_titulos%ROWTYPE;
BEGIN
 IF _tipo IS NULL OR _tipo NOT IN ('pagar','receber') THEN RAISE EXCEPTION 'Tipo de conta inválido.' USING ERRCODE = 'NX001'; END IF;
 IF _id IS NULL THEN v_acao := 'criar'; END IF;
 IF _tipo = 'pagar' THEN v_cat_esperada := 'despesa'; v_fornecedor := v_parceiro; ELSE v_cliente := v_parceiro; END IF;
 PERFORM public.finance_require(_empresa, 'contas-' || _tipo, v_acao);
 IF char_length(v_descricao) NOT BETWEEN 2 AND 200 THEN RAISE EXCEPTION 'Informe a descrição (de 2 a 200 caracteres).' USING ERRCODE = 'NX001'; END IF;
 IF char_length(v_documento) > 60 THEN RAISE EXCEPTION 'Use no máximo 60 caracteres no documento.' USING ERRCODE = 'NX001'; END IF;
 IF char_length(v_obs) > 2000 THEN RAISE EXCEPTION 'Use no máximo 2000 caracteres nas observações.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 IF _id IS NOT NULL THEN
  SELECT * INTO v_old FROM public.financeiro_titulos t WHERE t.id = _id AND t.empresa_id = _empresa AND t.tipo = _tipo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conta não encontrada.' USING ERRCODE = 'NX001'; END IF;
  IF v_old.status IN ('cancelado','quitado') THEN RAISE EXCEPTION 'Uma conta quitada ou cancelada não pode ser alterada.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 IF v_parceiro IS NOT NULL THEN
  IF _tipo = 'pagar' THEN
   SELECT f.nome, f.cpf_cnpj, f.status INTO v_nome, v_doc, v_pstatus FROM public.fornecedores f WHERE f.id = v_parceiro AND f.empresa_id = _empresa;
   IF NOT FOUND THEN RAISE EXCEPTION 'Fornecedor não encontrado.' USING ERRCODE = 'NX001'; END IF;
   IF _id IS NULL AND v_pstatus <> 'ativo' THEN RAISE EXCEPTION 'O fornecedor está inativo.' USING ERRCODE = 'NX001'; END IF;
  ELSE
   SELECT c.nome, c.cpf_cnpj, c.status INTO v_nome, v_doc, v_pstatus FROM public.clientes c WHERE c.id = v_parceiro AND c.empresa_id = _empresa;
   IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não encontrado.' USING ERRCODE = 'NX001'; END IF;
   IF _id IS NULL AND v_pstatus <> 'ativo' THEN RAISE EXCEPTION 'O cliente está inativo.' USING ERRCODE = 'NX001'; END IF;
  END IF;
 END IF;
 IF v_categoria IS NOT NULL THEN
  SELECT * INTO v_cat FROM public.categorias_financeiras c WHERE c.id = v_categoria AND c.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Categoria financeira não encontrada.' USING ERRCODE = 'NX001'; END IF;
  IF v_cat.tipo <> v_cat_esperada THEN
   IF _tipo = 'pagar' THEN RAISE EXCEPTION 'Use uma categoria de despesa.' USING ERRCODE = 'NX001'; END IF;
   RAISE EXCEPTION 'Use uma categoria de receita.' USING ERRCODE = 'NX001';
  END IF;
  IF v_cat.status <> 'ativo' AND (_id IS NULL OR v_categoria IS DISTINCT FROM v_old.categoria_id) THEN RAISE EXCEPTION 'A categoria financeira está inativa.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 IF _id IS NULL THEN
  IF coalesce(_dados ->> 'data_emissao', '') = '' THEN RAISE EXCEPTION 'Informe a data de emissão.' USING ERRCODE = 'NX001'; END IF;
  v_emissao := (_dados ->> 'data_emissao')::date;
  SELECT coalesce(max(t.numero), 0) + 1 INTO v_numero FROM public.financeiro_titulos t WHERE t.empresa_id = _empresa AND t.tipo = _tipo;
  v_id := gen_random_uuid();
  -- The header needs a positive total before the installments exist; it is replaced right below.
  INSERT INTO public.financeiro_titulos(id, empresa_id, tipo, numero, cliente_id, fornecedor_id, parceiro_nome, parceiro_documento, documento, descricao,
   categoria_id, data_emissao, observacoes, valor_original, quantidade_parcelas, criado_por, criado_por_nome)
  VALUES (v_id, _empresa, _tipo, v_numero, v_cliente, v_fornecedor,
   coalesce(v_nome, ''), coalesce(v_doc, ''), v_documento, v_descricao, v_categoria, v_emissao, v_obs, 0.01, 1, auth.uid(), public.stock_user_name());
  v_total := public.finance_insert_installments(_empresa, v_id, _tipo, _dados -> 'parcelas');
  UPDATE public.financeiro_titulos t SET valor_original = v_total, quantidade_parcelas = jsonb_array_length(_dados -> 'parcelas') WHERE t.id = v_id RETURNING * INTO v_new;
  PERFORM public.stock_audit(_empresa, 'criar', 'contas-' || _tipo, 'financeiro_titulos', v_id, NULL, to_jsonb(v_new));
  RETURN v_id;
 END IF;
 -- Partner, issue date and installments can change only on manual documents that never had a settlement.
 v_livre := (v_old.origem = 'manual') AND NOT EXISTS (SELECT 1 FROM public.financeiro_baixas b WHERE b.titulo_id = _id);
 v_tem_parcelas := jsonb_typeof(_dados -> 'parcelas') = 'array';
 IF v_tem_parcelas THEN
  IF v_old.origem <> 'manual' THEN RAISE EXCEPTION 'As parcelas de uma conta gerada por pedido não podem ser alteradas.' USING ERRCODE = 'NX001'; END IF;
  IF NOT v_livre THEN RAISE EXCEPTION 'Esta conta já teve baixas; as parcelas não podem ser alteradas.' USING ERRCODE = 'NX001'; END IF;
  DELETE FROM public.financeiro_parcelas p WHERE p.titulo_id = _id;
  v_total := public.finance_insert_installments(_empresa, _id, _tipo, _dados -> 'parcelas');
  UPDATE public.financeiro_titulos t SET valor_original = v_total, quantidade_parcelas = jsonb_array_length(_dados -> 'parcelas') WHERE t.id = _id;
 END IF;
 IF v_livre THEN
  UPDATE public.financeiro_titulos t SET cliente_id = v_cliente, fornecedor_id = v_fornecedor,
   parceiro_nome = coalesce(v_nome, ''), parceiro_documento = coalesce(v_doc, ''),
   documento = v_documento,
   data_emissao = coalesce(nullif(_dados ->> 'data_emissao', '')::date, t.data_emissao)
  WHERE t.id = _id;
 END IF;
 UPDATE public.financeiro_titulos t SET descricao = v_descricao, categoria_id = v_categoria, observacoes = v_obs, atualizado_por = auth.uid()
 WHERE t.id = _id RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'editar', 'contas-' || _tipo, 'financeiro_titulos', _id, to_jsonb(v_old), to_jsonb(v_new));
 RETURN _id;
END $$;

CREATE FUNCTION public.cancel_finance_title(_empresa uuid, _id uuid, _motivo text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tipo text; v_motivo text := btrim(coalesce(_motivo, ''));
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT t.tipo INTO v_tipo FROM public.financeiro_titulos t WHERE t.id = _id AND t.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
 PERFORM public.finance_require(_empresa, 'contas-' || v_tipo, 'cancelar');
 IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Informe o motivo do cancelamento (de 5 a 500 caracteres).' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 PERFORM public.finance_cancel_title_internal(_empresa, _id, v_motivo);
 RETURN 'cancelado';
END $$;

-- Settlement: validates, records the settlement and its financial movement, updates balances and status, audits.
CREATE FUNCTION public.finance_settle(_empresa uuid, _parcela uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_chave uuid := nullif(_dados ->> 'chave', '')::uuid;
 v_conta_id uuid := nullif(_dados ->> 'conta_bancaria_id', '')::uuid;
 v_forma uuid := nullif(_dados ->> 'forma_pagamento_id', '')::uuid;
 v_obs text := btrim(coalesce(_dados ->> 'observacao', ''));
 v_valor numeric(14,2); v_juros numeric(14,2); v_multa numeric(14,2); v_desconto numeric(14,2); v_caixa numeric(14,2);
 v_data date; v_tipo text; v_id uuid; v_numero bigint; v_forma_nome text := ''; v_usuario text; v_restante numeric(14,2);
 v_sentido smallint := -1; v_verbo text := 'Pagamento'; v_quem text; v_status text := 'parcial'; v_acao text := 'baixa_parcial';
 v_parc public.financeiro_parcelas%ROWTYPE; v_tit public.financeiro_titulos%ROWTYPE; v_conta public.contas_bancarias%ROWTYPE; v_new public.financeiro_baixas%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT p.tipo INTO v_tipo FROM public.financeiro_parcelas p WHERE p.id = _parcela AND p.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
 PERFORM public.finance_require(_empresa, 'contas-' || v_tipo, 'baixar');
 IF v_chave IS NULL THEN RAISE EXCEPTION 'Operação inválida.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 SELECT b.id INTO v_id FROM public.financeiro_baixas b WHERE b.empresa_id = _empresa AND b.chave_idempotencia = v_chave;
 IF FOUND THEN RETURN v_id; END IF;
 SELECT * INTO v_parc FROM public.financeiro_parcelas p WHERE p.id = _parcela FOR UPDATE;
 SELECT * INTO v_tit FROM public.financeiro_titulos t WHERE t.id = v_parc.titulo_id FOR UPDATE;
 IF v_parc.status = 'cancelado' OR v_tit.status = 'cancelado' THEN RAISE EXCEPTION 'Esta conta está cancelada.' USING ERRCODE = 'NX001'; END IF;
 IF v_parc.status = 'quitado' THEN RAISE EXCEPTION 'Esta parcela já foi quitada.' USING ERRCODE = 'NX001'; END IF;
 v_valor := public.finance_money(_dados ->> 'valor'); v_juros := public.finance_money(_dados ->> 'juros');
 v_multa := public.finance_money(_dados ->> 'multa'); v_desconto := public.finance_money(_dados ->> 'desconto');
 IF v_valor <= 0 THEN RAISE EXCEPTION 'O valor baixado deve ser maior que zero.' USING ERRCODE = 'NX001'; END IF;
 IF v_valor > v_parc.saldo THEN RAISE EXCEPTION 'O valor baixado é maior que o saldo da parcela (R$ %).', replace(v_parc.saldo::text, '.', ',') USING ERRCODE = 'NX001'; END IF;
 v_caixa := v_valor + v_juros + v_multa - v_desconto;
 IF v_caixa <= 0 THEN RAISE EXCEPTION 'O desconto não pode zerar o valor do movimento.' USING ERRCODE = 'NX001'; END IF;
 IF coalesce(_dados ->> 'data_baixa', '') = '' THEN RAISE EXCEPTION 'Informe a data da baixa.' USING ERRCODE = 'NX001'; END IF;
 v_data := (_dados ->> 'data_baixa')::date;
 IF v_data > public.finance_today() THEN RAISE EXCEPTION 'A data da baixa não pode ser futura.' USING ERRCODE = 'NX001'; END IF;
 IF char_length(v_obs) > 1000 THEN RAISE EXCEPTION 'Use no máximo 1000 caracteres na observação.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_conta FROM public.contas_bancarias c WHERE c.id = v_conta_id AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione a conta bancária ou o caixa.' USING ERRCODE = 'NX001'; END IF;
 IF v_conta.status <> 'ativo' THEN RAISE EXCEPTION 'A conta bancária está inativa.' USING ERRCODE = 'NX001'; END IF;
 IF v_conta.data_saldo_inicial IS NOT NULL AND v_data < v_conta.data_saldo_inicial THEN
  RAISE EXCEPTION 'A data não pode ser anterior ao saldo inicial da conta bancária.' USING ERRCODE = 'NX001';
 END IF;
 IF v_forma IS NOT NULL THEN
  SELECT f.nome INTO v_forma_nome FROM public.formas_pagamento f WHERE f.id = v_forma AND f.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Forma de pagamento não encontrada.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 v_usuario := public.stock_user_name();
 v_restante := v_parc.saldo - v_valor;
 IF v_restante = 0 THEN v_status := 'quitado'; v_acao := 'baixa'; END IF;
 IF v_tipo = 'receber' THEN v_sentido := 1; v_verbo := 'Recebimento'; END IF;
 v_quem := v_tit.parceiro_nome;
 IF v_quem = '' THEN v_quem := v_tit.descricao; END IF;
 SELECT coalesce(max(b.numero), 0) + 1 INTO v_numero FROM public.financeiro_baixas b WHERE b.empresa_id = _empresa;
 INSERT INTO public.financeiro_baixas(empresa_id, numero, tipo, titulo_id, parcela_id, titulo_numero, parcela_numero, parceiro_nome, data_baixa,
  conta_bancaria_id, conta_nome, forma_pagamento_id, forma_pagamento_nome, valor, juros, multa, desconto, observacao, user_id, usuario_nome, chave_idempotencia)
 VALUES (_empresa, v_numero, v_tipo, v_tit.id, _parcela, v_tit.numero, v_parc.numero, v_tit.parceiro_nome, v_data,
  v_conta.id, v_conta.descricao, v_forma, coalesce(v_forma_nome, ''), v_valor, v_juros, v_multa, v_desconto, v_obs, auth.uid(), v_usuario, v_chave)
 RETURNING * INTO v_new;
 INSERT INTO public.financeiro_movimentos(empresa_id, conta_bancaria_id, data_movimento, sentido, valor, origem, baixa_id, categoria_id, descricao, user_id, usuario_nome)
 VALUES (_empresa, v_conta.id, v_data, v_sentido, v_caixa, 'baixa_' || v_tipo, v_new.id, v_tit.categoria_id,
  v_verbo || ' da conta nº ' || v_tit.numero || ', parcela ' || v_parc.numero || '/' || v_tit.quantidade_parcelas || ' — ' || v_quem, auth.uid(), v_usuario);
 UPDATE public.financeiro_parcelas p SET valor_baixado = p.valor_baixado + v_valor, juros = p.juros + v_juros, multa = p.multa + v_multa, desconto = p.desconto + v_desconto,
  status = v_status WHERE p.id = _parcela;
 PERFORM public.finance_refresh_title(v_tit.id);
 PERFORM public.stock_audit(_empresa, v_acao, 'contas-' || v_tipo, 'financeiro_baixas', v_new.id, NULL, to_jsonb(v_new));
 RETURN v_new.id;
END $$;

-- Reversal: the settlement stays on record; an inverse movement is posted and balances and status are restored.
CREATE FUNCTION public.finance_reverse_settlement(_empresa uuid, _baixa uuid, _motivo text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tipo text; v_motivo text := btrim(coalesce(_motivo, '')); v_usuario text; v_mov_id uuid; v_status text := 'parcial';
 v_b public.financeiro_baixas%ROWTYPE; v_new public.financeiro_baixas%ROWTYPE; v_mov public.financeiro_movimentos%ROWTYPE; v_parc public.financeiro_parcelas%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT b.tipo INTO v_tipo FROM public.financeiro_baixas b WHERE b.id = _baixa AND b.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
 PERFORM public.finance_require(_empresa, 'contas-' || v_tipo, 'estornar');
 IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Informe o motivo do estorno (de 5 a 500 caracteres).' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_b FROM public.financeiro_baixas b WHERE b.id = _baixa FOR UPDATE;
 IF v_b.estornada_em IS NOT NULL THEN RAISE EXCEPTION 'Esta baixa já foi estornada.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_mov FROM public.financeiro_movimentos m WHERE m.baixa_id = _baixa AND m.estorno_de IS NULL;
 SELECT * INTO v_parc FROM public.financeiro_parcelas p WHERE p.id = v_b.parcela_id FOR UPDATE;
 v_usuario := public.stock_user_name();
 INSERT INTO public.financeiro_movimentos(empresa_id, conta_bancaria_id, data_movimento, sentido, valor, origem, baixa_id, estorno_de, categoria_id, descricao, user_id, usuario_nome)
 VALUES (_empresa, v_mov.conta_bancaria_id, public.finance_today(), -v_mov.sentido, v_mov.valor, v_mov.origem, _baixa, v_mov.id, v_mov.categoria_id,
  'Estorno da baixa nº ' || v_b.numero || ' (conta nº ' || v_b.titulo_numero || ', parcela ' || v_b.parcela_numero || '): ' || v_motivo, auth.uid(), v_usuario)
 RETURNING id INTO v_mov_id;
 UPDATE public.financeiro_baixas b SET estornada_em = now(), estornada_por = auth.uid(), estornada_por_nome = v_usuario, motivo_estorno = v_motivo
 WHERE b.id = _baixa RETURNING * INTO v_new;
 IF v_parc.valor_baixado - v_b.valor = 0 THEN v_status := 'aberto'; END IF;
 UPDATE public.financeiro_parcelas p SET valor_baixado = p.valor_baixado - v_b.valor, juros = p.juros - v_b.juros, multa = p.multa - v_b.multa, desconto = p.desconto - v_b.desconto,
  status = v_status
 WHERE p.id = v_b.parcela_id;
 PERFORM public.finance_refresh_title(v_b.titulo_id);
 PERFORM public.stock_audit(_empresa, 'estorno', 'contas-' || v_tipo, 'financeiro_baixas', _baixa, to_jsonb(v_b), to_jsonb(v_new) || jsonb_build_object('movimento_estorno_id', v_mov_id));
 RETURN v_mov_id;
END $$;

-- Transfer between accounts: one operation, two linked movements.
CREATE FUNCTION public.finance_transfer(_empresa uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_chave uuid := nullif(_dados ->> 'chave', '')::uuid;
 v_origem_id uuid := nullif(_dados ->> 'conta_origem_id', '')::uuid;
 v_destino_id uuid := nullif(_dados ->> 'conta_destino_id', '')::uuid;
 v_categoria uuid := nullif(_dados ->> 'categoria_id', '')::uuid;
 v_desc text := btrim(coalesce(_dados ->> 'descricao', ''));
 v_valor numeric(14,2); v_data date; v_id uuid; v_numero bigint; v_usuario text; v_cat_tipo text;
 v_o public.contas_bancarias%ROWTYPE; v_d public.contas_bancarias%ROWTYPE; v_new public.financeiro_transferencias%ROWTYPE;
BEGIN
 PERFORM public.finance_require(_empresa, 'transferencias-financeiras', 'criar');
 IF v_chave IS NULL THEN RAISE EXCEPTION 'Operação inválida.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 SELECT t.id INTO v_id FROM public.financeiro_transferencias t WHERE t.empresa_id = _empresa AND t.chave_idempotencia = v_chave;
 IF FOUND THEN RETURN v_id; END IF;
 IF v_origem_id IS NULL OR v_destino_id IS NULL THEN RAISE EXCEPTION 'Selecione a conta de origem e a conta de destino.' USING ERRCODE = 'NX001'; END IF;
 IF v_origem_id = v_destino_id THEN RAISE EXCEPTION 'A conta de destino deve ser diferente da conta de origem.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_o FROM public.contas_bancarias c WHERE c.id = v_origem_id AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta de origem não encontrada.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO v_d FROM public.contas_bancarias c WHERE c.id = v_destino_id AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta de destino não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_o.status <> 'ativo' OR v_d.status <> 'ativo' THEN RAISE EXCEPTION 'As duas contas precisam estar ativas.' USING ERRCODE = 'NX001'; END IF;
 v_valor := public.finance_money(_dados ->> 'valor');
 IF v_valor <= 0 THEN RAISE EXCEPTION 'O valor da transferência deve ser maior que zero.' USING ERRCODE = 'NX001'; END IF;
 IF coalesce(_dados ->> 'data_transferencia', '') = '' THEN RAISE EXCEPTION 'Informe a data da transferência.' USING ERRCODE = 'NX001'; END IF;
 v_data := (_dados ->> 'data_transferencia')::date;
 IF v_data > public.finance_today() THEN RAISE EXCEPTION 'A data da transferência não pode ser futura.' USING ERRCODE = 'NX001'; END IF;
 IF (v_o.data_saldo_inicial IS NOT NULL AND v_data < v_o.data_saldo_inicial) OR (v_d.data_saldo_inicial IS NOT NULL AND v_data < v_d.data_saldo_inicial) THEN
  RAISE EXCEPTION 'A data não pode ser anterior ao saldo inicial das contas.' USING ERRCODE = 'NX001';
 END IF;
 IF char_length(v_desc) > 200 THEN RAISE EXCEPTION 'Use no máximo 200 caracteres na descrição.' USING ERRCODE = 'NX001'; END IF;
 IF v_categoria IS NOT NULL THEN
  SELECT c.tipo INTO v_cat_tipo FROM public.categorias_financeiras c WHERE c.id = v_categoria AND c.empresa_id = _empresa AND c.status = 'ativo';
  IF NOT FOUND OR v_cat_tipo <> 'transferencia' THEN RAISE EXCEPTION 'Use uma categoria ativa do tipo transferência.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 v_usuario := public.stock_user_name();
 SELECT coalesce(max(t.numero), 0) + 1 INTO v_numero FROM public.financeiro_transferencias t WHERE t.empresa_id = _empresa;
 INSERT INTO public.financeiro_transferencias(empresa_id, numero, conta_origem_id, conta_destino_id, conta_origem_nome, conta_destino_nome, valor, data_transferencia,
  categoria_id, descricao, user_id, usuario_nome, chave_idempotencia)
 VALUES (_empresa, v_numero, v_o.id, v_d.id, v_o.descricao, v_d.descricao, v_valor, v_data, v_categoria, v_desc, auth.uid(), v_usuario, v_chave)
 RETURNING * INTO v_new;
 INSERT INTO public.financeiro_movimentos(empresa_id, conta_bancaria_id, data_movimento, sentido, valor, origem, transferencia_id, categoria_id, descricao, user_id, usuario_nome)
 VALUES (_empresa, v_o.id, v_data, -1, v_valor, 'transferencia', v_new.id, v_categoria, 'Transferência nº ' || v_numero || ' para ' || v_d.descricao, auth.uid(), v_usuario),
  (_empresa, v_d.id, v_data, 1, v_valor, 'transferencia', v_new.id, v_categoria, 'Transferência nº ' || v_numero || ' de ' || v_o.descricao, auth.uid(), v_usuario);
 PERFORM public.stock_audit(_empresa, 'transferencia', 'transferencias-financeiras', 'financeiro_transferencias', v_new.id, NULL, to_jsonb(v_new));
 RETURN v_new.id;
END $$;

CREATE FUNCTION public.finance_reverse_transfer(_empresa uuid, _id uuid, _motivo text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_motivo text := btrim(coalesce(_motivo, '')); v_usuario text;
 v_t public.financeiro_transferencias%ROWTYPE; v_new public.financeiro_transferencias%ROWTYPE;
BEGIN
 PERFORM public.finance_require(_empresa, 'transferencias-financeiras', 'estornar');
 IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Informe o motivo do estorno (de 5 a 500 caracteres).' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.finance_lock(_empresa);
 SELECT * INTO v_t FROM public.financeiro_transferencias t WHERE t.id = _id AND t.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transferência não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_t.estornada_em IS NOT NULL THEN RAISE EXCEPTION 'Esta transferência já foi estornada.' USING ERRCODE = 'NX001'; END IF;
 v_usuario := public.stock_user_name();
 INSERT INTO public.financeiro_movimentos(empresa_id, conta_bancaria_id, data_movimento, sentido, valor, origem, transferencia_id, estorno_de, categoria_id, descricao, user_id, usuario_nome)
 SELECT _empresa, m.conta_bancaria_id, public.finance_today(), (-m.sentido)::smallint, m.valor, 'transferencia', _id, m.id, m.categoria_id,
  'Estorno da transferência nº ' || v_t.numero || ': ' || v_motivo, auth.uid(), v_usuario
 FROM public.financeiro_movimentos m WHERE m.transferencia_id = _id AND m.estorno_de IS NULL ORDER BY m.ordem;
 UPDATE public.financeiro_transferencias t SET estornada_em = now(), estornada_por = auth.uid(), estornada_por_nome = v_usuario, motivo_estorno = v_motivo
 WHERE t.id = _id RETURNING * INTO v_new;
 PERFORM public.stock_audit(_empresa, 'estorno', 'transferencias-financeiras', 'financeiro_transferencias', _id, to_jsonb(v_t), to_jsonb(v_new));
 RETURN _id;
END $$;

-- Manual generation for an order that was confirmed before (or whose document was cancelled).
CREATE FUNCTION public.post_order_finance(_empresa uuid, _pedido uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tipo text; v_modulo text := 'contas-receber';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT p.tipo INTO v_tipo FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF v_tipo = 'entrada' THEN v_modulo := 'contas-pagar'; END IF;
 IF v_tipo IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar'))
  OR _empresa NOT IN (SELECT public.allowed_companies(v_modulo, 'criar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para gerar as contas deste pedido.' USING ERRCODE = '42501';
 END IF;
 RETURN public.finance_post_order(_empresa, _pedido);
END $$;

CREATE FUNCTION public.order_finance_state(_empresa uuid, _pedido uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tipo text; v_res jsonb;
BEGIN
 SELECT p.tipo INTO v_tipo FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF v_tipo IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar')) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('id', t.id, 'numero', t.numero, 'tipo', t.tipo, 'status', t.status, 'parcelas', t.quantidade_parcelas,
  'valor_original', t.valor_original::text, 'valor_baixado', t.valor_baixado::text, 'saldo', t.saldo::text)
 INTO v_res FROM public.financeiro_titulos t
 WHERE t.empresa_id = _empresa AND t.origem = 'pedido_' || v_tipo AND t.origem_id = _pedido
 ORDER BY (t.status <> 'cancelado') DESC, t.created_at DESC LIMIT 1;
 RETURN v_res;
END $$;

-- ===== Read functions =====
CREATE FUNCTION public.finance_installments(_empresa uuid, _tipo text, _situacao text, _parceiro uuid, _categoria uuid, _q text, _de date, _ate date, _limit integer, _offset integer)
RETURNS TABLE(parcela_id uuid, titulo_id uuid, tipo text, titulo_numero bigint, parcela_numero integer, quantidade_parcelas integer, parceiro_nome text, descricao text,
 documento text, origem text, categoria text, vencimento date, valor_original text, juros text, multa text, desconto text, valor_atualizado text, valor_baixado text,
 saldo text, situacao text, total bigint, soma_saldo text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_pagar boolean := _empresa IN (SELECT public.allowed_companies('contas-pagar', 'visualizar'));
 v_receber boolean := _empresa IN (SELECT public.allowed_companies('contas-receber', 'visualizar'));
 v_hoje date := public.finance_today(); v_q text := btrim(coalesce(_q, '')); v_sit text := coalesce(_situacao, 'todos');
BEGIN
 IF auth.uid() IS NULL OR NOT (v_pagar OR v_receber) OR (_tipo = 'pagar' AND NOT v_pagar) OR (_tipo = 'receber' AND NOT v_receber) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar estas contas.' USING ERRCODE = '42501';
 END IF;
 RETURN QUERY
 WITH base AS (
  SELECT p.id AS pid, t.id AS tid, p.tipo AS ptipo, t.numero AS tnumero, p.numero AS pnumero, t.quantidade_parcelas AS qtd, t.parceiro_nome AS pnome, t.descricao AS tdesc,
   t.documento AS tdoc, t.origem AS torigem, coalesce(c.nome, '') AS cnome, p.vencimento AS pvenc, p.valor_original AS vo, p.juros AS vj, p.multa AS vm, p.desconto AS vd,
   p.valor_atualizado AS va, p.valor_baixado AS vb, p.saldo AS vs,
   (CASE WHEN p.status IN ('aberto','parcial') AND p.vencimento < v_hoje THEN 'vencido' ELSE p.status END) AS sit, p.status AS pstatus
  FROM public.financeiro_parcelas p
  JOIN public.financeiro_titulos t ON t.id = p.titulo_id
  LEFT JOIN public.categorias_financeiras c ON c.id = t.categoria_id
  WHERE p.empresa_id = _empresa
   AND ((p.tipo = 'pagar' AND v_pagar) OR (p.tipo = 'receber' AND v_receber))
   AND (_tipo IS NULL OR p.tipo = _tipo)
   AND (_parceiro IS NULL OR t.cliente_id = _parceiro OR t.fornecedor_id = _parceiro)
   AND (_categoria IS NULL OR t.categoria_id = _categoria)
   AND (_de IS NULL OR p.vencimento >= _de) AND (_ate IS NULL OR p.vencimento <= _ate)
   AND (v_q = '' OR t.parceiro_nome ILIKE '%' || v_q || '%' OR t.descricao ILIKE '%' || v_q || '%' OR t.documento ILIKE '%' || v_q || '%' OR t.numero::text = v_q)
 ), filtered AS (
  SELECT b.* FROM base b WHERE v_sit = 'todos'
   OR (v_sit = 'pendente' AND b.pstatus IN ('aberto','parcial'))
   OR (v_sit IN ('vencido','aberto','parcial') AND b.sit = v_sit)
   OR (v_sit IN ('quitado','cancelado') AND b.pstatus = v_sit)
 )
 SELECT f.pid, f.tid, f.ptipo, f.tnumero, f.pnumero, f.qtd, f.pnome, f.tdesc, f.tdoc, f.torigem, f.cnome, f.pvenc,
  f.vo::text, f.vj::text, f.vm::text, f.vd::text, f.va::text, f.vb::text, f.vs::text, f.sit,
  count(*) OVER (), (sum(CASE WHEN f.pstatus IN ('aberto','parcial') THEN f.vs ELSE 0 END) OVER ())::text
 FROM filtered f
 ORDER BY (f.pstatus IN ('aberto','parcial')) DESC, f.pvenc, f.tnumero, f.pnumero
 LIMIT least(greatest(coalesce(_limit, 25), 1), 100) OFFSET greatest(coalesce(_offset, 0), 0);
END $$;

CREATE FUNCTION public.finance_title_detail(_empresa uuid, _id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_t public.financeiro_titulos%ROWTYPE; v_hoje date := public.finance_today();
BEGIN
 SELECT * INTO v_t FROM public.financeiro_titulos t WHERE t.id = _id AND t.empresa_id = _empresa;
 IF NOT FOUND OR auth.uid() IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('contas-' || v_t.tipo, 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar esta conta.' USING ERRCODE = '42501';
 END IF;
 RETURN jsonb_build_object(
  'id', v_t.id, 'tipo', v_t.tipo, 'numero', v_t.numero, 'status', v_t.status, 'origem', v_t.origem, 'origem_id', v_t.origem_id,
  'parceiro_id', coalesce(v_t.cliente_id, v_t.fornecedor_id), 'parceiro_nome', v_t.parceiro_nome, 'parceiro_documento', v_t.parceiro_documento,
  'documento', v_t.documento, 'descricao', v_t.descricao, 'categoria_id', v_t.categoria_id,
  'categoria', coalesce((SELECT c.nome FROM public.categorias_financeiras c WHERE c.id = v_t.categoria_id), ''),
  'data_emissao', v_t.data_emissao, 'observacoes', v_t.observacoes,
  'valor_original', v_t.valor_original::text, 'juros', v_t.juros::text, 'multa', v_t.multa::text, 'desconto', v_t.desconto::text,
  'valor_atualizado', v_t.valor_atualizado::text, 'valor_baixado', v_t.valor_baixado::text, 'saldo', v_t.saldo::text,
  'criado_por_nome', v_t.criado_por_nome, 'created_at', v_t.created_at, 'cancelado_em', v_t.cancelado_em, 'motivo_cancelamento', v_t.motivo_cancelamento,
  'teve_baixas', EXISTS (SELECT 1 FROM public.financeiro_baixas b WHERE b.titulo_id = _id),
  'parcelas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'numero', p.numero, 'vencimento', p.vencimento,
    'valor_original', p.valor_original::text, 'juros', p.juros::text, 'multa', p.multa::text, 'desconto', p.desconto::text,
    'valor_atualizado', p.valor_atualizado::text, 'valor_baixado', p.valor_baixado::text, 'saldo', p.saldo::text,
    'forma_pagamento_id', p.forma_pagamento_id, 'forma_pagamento_nome', p.forma_pagamento_nome,
    'situacao', (CASE WHEN p.status IN ('aberto','parcial') AND p.vencimento < v_hoje THEN 'vencido' ELSE p.status END)) ORDER BY p.numero)
   FROM public.financeiro_parcelas p WHERE p.titulo_id = _id), '[]'::jsonb),
  'baixas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'numero', b.numero, 'parcela_numero', b.parcela_numero, 'data_baixa', b.data_baixa,
    'conta_nome', b.conta_nome, 'forma_pagamento_nome', b.forma_pagamento_nome, 'valor', b.valor::text, 'juros', b.juros::text, 'multa', b.multa::text,
    'desconto', b.desconto::text, 'valor_movimento', b.valor_movimento::text, 'observacao', b.observacao, 'usuario_nome', b.usuario_nome,
    'estornada_em', b.estornada_em, 'estornada_por_nome', b.estornada_por_nome, 'motivo_estorno', b.motivo_estorno) ORDER BY b.numero DESC)
   FROM public.financeiro_baixas b WHERE b.titulo_id = _id), '[]'::jsonb));
END $$;

-- Bank accounts with the balance derived from the opening balance plus every movement.
CREATE FUNCTION public.finance_accounts(_empresa uuid)
RETURNS TABLE(id uuid, descricao text, banco text, tipo text, status text, saldo_inicial text, data_saldo_inicial date, entradas text, saidas text, saldo text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_saldos boolean := _empresa IN (SELECT public.allowed_companies('contas-bancarias', 'visualizar'));
BEGIN
 IF auth.uid() IS NULL OR _empresa NOT IN (SELECT public.finance_companies()) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar as contas bancárias.' USING ERRCODE = '42501';
 END IF;
 RETURN QUERY
 SELECT c.id, c.descricao, c.banco, c.tipo, c.status,
  (CASE WHEN v_saldos THEN c.saldo_inicial::text END), (CASE WHEN v_saldos THEN c.data_saldo_inicial END),
  (CASE WHEN v_saldos THEN coalesce(m.tot_e, 0)::text END), (CASE WHEN v_saldos THEN coalesce(m.tot_s, 0)::text END),
  (CASE WHEN v_saldos THEN (c.saldo_inicial + coalesce(m.tot_e, 0) - coalesce(m.tot_s, 0))::text END)
 FROM public.contas_bancarias c
 LEFT JOIN (SELECT mv.conta_bancaria_id AS conta, sum(mv.valor) FILTER (WHERE mv.sentido = 1) AS tot_e, sum(mv.valor) FILTER (WHERE mv.sentido = -1) AS tot_s
  FROM public.financeiro_movimentos mv WHERE mv.empresa_id = _empresa GROUP BY mv.conta_bancaria_id) m ON m.conta = c.id
 WHERE c.empresa_id = _empresa
 ORDER BY (c.status = 'ativo') DESC, c.descricao;
END $$;

CREATE FUNCTION public.finance_statement(_empresa uuid, _conta uuid, _de date, _ate date, _limit integer, _offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_c public.contas_bancarias%ROWTYPE; v_res jsonb;
BEGIN
 PERFORM public.finance_require(_empresa, 'contas-bancarias', 'visualizar');
 SELECT * INTO v_c FROM public.contas_bancarias c WHERE c.id = _conta AND c.empresa_id = _empresa;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta bancária não encontrada.' USING ERRCODE = 'NX001'; END IF;
 WITH m AS (
  SELECT mv.id, mv.ordem, mv.data_movimento, mv.sentido, mv.valor, mv.origem, mv.descricao, mv.usuario_nome, mv.estorno_de,
   v_c.saldo_inicial + sum(mv.sentido * mv.valor) OVER (ORDER BY mv.data_movimento, mv.ordem) AS saldo
  FROM public.financeiro_movimentos mv WHERE mv.empresa_id = _empresa AND mv.conta_bancaria_id = _conta
 ), f AS (
  SELECT m.* FROM m WHERE (_de IS NULL OR m.data_movimento >= _de) AND (_ate IS NULL OR m.data_movimento <= _ate)
 )
 SELECT jsonb_build_object(
  'conta', jsonb_build_object('id', v_c.id, 'descricao', v_c.descricao, 'banco', v_c.banco, 'tipo', v_c.tipo, 'status', v_c.status,
   'saldo_inicial', v_c.saldo_inicial::text, 'data_saldo_inicial', v_c.data_saldo_inicial),
  'total', (SELECT count(*) FROM f),
  'entradas', (SELECT coalesce(sum(f.valor) FILTER (WHERE f.sentido = 1), 0)::text FROM f),
  'saidas', (SELECT coalesce(sum(f.valor) FILTER (WHERE f.sentido = -1), 0)::text FROM f),
  'saldo_anterior', (v_c.saldo_inicial + coalesce((SELECT sum(m.sentido * m.valor) FROM m WHERE _de IS NOT NULL AND m.data_movimento < _de), 0))::text,
  'saldo_final', (v_c.saldo_inicial + coalesce((SELECT sum(m.sentido * m.valor) FROM m WHERE _ate IS NULL OR m.data_movimento <= _ate), 0))::text,
  'saldo_atual', (v_c.saldo_inicial + coalesce((SELECT sum(m.sentido * m.valor) FROM m), 0))::text,
  'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'data', r.data_movimento, 'descricao', r.descricao, 'origem', r.origem, 'estorno', r.estorno_de IS NOT NULL,
    'sentido', r.sentido, 'valor', r.valor::text, 'saldo', r.saldo::text, 'usuario_nome', r.usuario_nome) ORDER BY r.data_movimento, r.ordem)
   FROM (SELECT f.* FROM f ORDER BY f.data_movimento, f.ordem LIMIT least(greatest(coalesce(_limit, 25), 1), 100) OFFSET greatest(coalesce(_offset, 0), 0)) r), '[]'::jsonb))
 INTO v_res;
 RETURN v_res;
END $$;

-- Cash flow: realized = posted movements; forecast = open balances of installments not yet settled.
CREATE FUNCTION public.finance_cash_flow(_empresa uuid, _de date, _ate date, _conta uuid, _categoria uuid, _tipo text, _visao text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 v_unit text := 'month';
 v_tipo text := coalesce(_tipo, 'todos'); v_cats uuid[]; v_inicial numeric; v_res jsonb;
BEGIN
 PERFORM public.finance_require(_empresa, 'fluxo-caixa', 'visualizar');
 IF _visao = 'diaria' THEN v_unit := 'day'; ELSIF _visao = 'semanal' THEN v_unit := 'week'; END IF;
 IF _de IS NULL OR _ate IS NULL OR _ate < _de OR _ate - _de > 1100 OR (v_unit = 'day' AND _ate - _de > 366) THEN
  RAISE EXCEPTION 'Informe um período válido (até 1 ano na visão diária e até 3 anos nas demais).' USING ERRCODE = 'NX001';
 END IF;
 IF _categoria IS NOT NULL THEN
  WITH RECURSIVE tree AS (
   SELECT c.id FROM public.categorias_financeiras c WHERE c.id = _categoria AND c.empresa_id = _empresa
   UNION SELECT c.id FROM public.categorias_financeiras c JOIN tree t ON c.categoria_pai_id = t.id WHERE c.empresa_id = _empresa
  ) SELECT coalesce(array_agg(tree.id), '{}'::uuid[]) INTO v_cats FROM tree;
 END IF;
 SELECT coalesce(sum(c.saldo_inicial), 0) + coalesce((SELECT sum(m.sentido * m.valor) FROM public.financeiro_movimentos m
  WHERE m.empresa_id = _empresa AND (_conta IS NULL OR m.conta_bancaria_id = _conta) AND m.data_movimento < _de), 0)
 INTO v_inicial FROM public.contas_bancarias c WHERE c.empresa_id = _empresa AND (_conta IS NULL OR c.id = _conta);
 WITH buckets AS (
  SELECT g::date AS inicio FROM generate_series(date_trunc(v_unit, _de::timestamp), _ate::timestamp, ('1 ' || v_unit)::interval) g
 ), r AS (
  SELECT date_trunc(v_unit, m.data_movimento::timestamp)::date AS inicio,
   sum(m.valor) FILTER (WHERE m.sentido = 1) AS e, sum(m.valor) FILTER (WHERE m.sentido = -1) AS s
  FROM public.financeiro_movimentos m
  WHERE m.empresa_id = _empresa AND m.data_movimento BETWEEN _de AND _ate
   AND (_conta IS NULL OR m.conta_bancaria_id = _conta)
   AND (_conta IS NOT NULL OR m.transferencia_id IS NULL)
   AND (_categoria IS NULL OR m.categoria_id = ANY (v_cats))
   AND (v_tipo = 'todos' OR (v_tipo = 'entradas' AND m.sentido = 1) OR (v_tipo = 'saidas' AND m.sentido = -1))
  GROUP BY 1
 ), abertas AS (
  SELECT pa.vencimento, pa.tipo, pa.saldo FROM public.financeiro_parcelas pa JOIN public.financeiro_titulos t ON t.id = pa.titulo_id
  WHERE pa.empresa_id = _empresa AND pa.status IN ('aberto','parcial') AND pa.vencimento <= _ate
   AND (_categoria IS NULL OR t.categoria_id = ANY (v_cats))
   AND (v_tipo = 'todos' OR (v_tipo = 'entradas' AND pa.tipo = 'receber') OR (v_tipo = 'saidas' AND pa.tipo = 'pagar'))
 ), prev AS (
  SELECT date_trunc(v_unit, a.vencimento::timestamp)::date AS inicio,
   sum(a.saldo) FILTER (WHERE a.tipo = 'receber') AS e, sum(a.saldo) FILTER (WHERE a.tipo = 'pagar') AS s
  FROM abertas a WHERE a.vencimento >= _de GROUP BY 1
 )
 SELECT jsonb_build_object(
  'saldo_inicial', v_inicial::text,
  'atrasado_entradas', (SELECT coalesce(sum(a.saldo) FILTER (WHERE a.tipo = 'receber'), 0)::text FROM abertas a WHERE a.vencimento < _de),
  'atrasado_saidas', (SELECT coalesce(sum(a.saldo) FILTER (WHERE a.tipo = 'pagar'), 0)::text FROM abertas a WHERE a.vencimento < _de),
  'periodos', coalesce(jsonb_agg(jsonb_build_object('inicio', b.inicio, 'entradas', coalesce(r.e, 0)::text, 'saidas', coalesce(r.s, 0)::text,
   'previsto_entradas', coalesce(prev.e, 0)::text, 'previsto_saidas', coalesce(prev.s, 0)::text) ORDER BY b.inicio), '[]'::jsonb))
 INTO v_res FROM buckets b LEFT JOIN r ON r.inicio = b.inicio LEFT JOIN prev ON prev.inicio = b.inicio;
 RETURN v_res;
END $$;

REVOKE ALL ON FUNCTION public.save_finance_category(uuid, uuid, jsonb), public.save_finance_title(uuid, text, uuid, jsonb), public.cancel_finance_title(uuid, uuid, text),
 public.finance_settle(uuid, uuid, jsonb), public.finance_reverse_settlement(uuid, uuid, text), public.finance_transfer(uuid, jsonb), public.finance_reverse_transfer(uuid, uuid, text),
 public.post_order_finance(uuid, uuid), public.order_finance_state(uuid, uuid),
 public.finance_installments(uuid, text, text, uuid, uuid, text, date, date, integer, integer), public.finance_title_detail(uuid, uuid), public.finance_accounts(uuid),
 public.finance_statement(uuid, uuid, date, date, integer, integer), public.finance_cash_flow(uuid, date, date, uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_finance_category(uuid, uuid, jsonb), public.save_finance_title(uuid, text, uuid, jsonb), public.cancel_finance_title(uuid, uuid, text),
 public.finance_settle(uuid, uuid, jsonb), public.finance_reverse_settlement(uuid, uuid, text), public.finance_transfer(uuid, jsonb), public.finance_reverse_transfer(uuid, uuid, text),
 public.post_order_finance(uuid, uuid), public.order_finance_state(uuid, uuid),
 public.finance_installments(uuid, text, text, uuid, uuid, text, date, date, integer, integer), public.finance_title_detail(uuid, uuid), public.finance_accounts(uuid),
 public.finance_statement(uuid, uuid, date, date, integer, integer), public.finance_cash_flow(uuid, date, date, uuid, uuid, text, text) TO authenticated, service_role;

-- ===== Orders: confirmation generates the financial document, cancellation cancels it =====
CREATE OR REPLACE FUNCTION public.change_order_status(_empresa uuid, _id uuid, _status text, _motivo text DEFAULT ''::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_atual public.pedidos%ROWTYPE;
 v_motivo text := btrim(coalesce(_motivo, ''));
 v_pstatus text; v_nome text; v_doc uuid; v_titulo uuid;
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
 -- Stock integration: concluding posts the order once; cancelling reverses a posting that is still in effect.
 IF _status = 'concluido' THEN
  PERFORM public.stock_post_order(_empresa, _id);
 ELSIF _status = 'cancelado' THEN
  SELECT d.id INTO v_doc FROM public.estoque_documentos d
  WHERE d.empresa_id = _empresa AND d.origem = 'pedido_' || v_atual.tipo AND d.origem_id = _id AND d.estornado_por IS NULL;
  IF FOUND THEN
   PERFORM public.stock_reverse_internal(_empresa, v_doc, 'Cancelamento do pedido ' || v_atual.numero || ': ' || v_motivo);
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
 -- Finance integration: confirming generates the payable/receivable once; cancelling cancels it,
 -- and is refused while a settlement of that document is still in effect.
 IF _status = 'confirmado' THEN
  PERFORM public.finance_post_order(_empresa, _id);
 ELSIF _status = 'cancelado' THEN
  PERFORM public.finance_lock(_empresa);
  SELECT t.id INTO v_titulo FROM public.financeiro_titulos t
  WHERE t.empresa_id = _empresa AND t.origem = 'pedido_' || v_atual.tipo AND t.origem_id = _id AND t.status <> 'cancelado';
  IF FOUND THEN
   IF EXISTS (SELECT 1 FROM public.financeiro_baixas b WHERE b.titulo_id = v_titulo AND b.estornada_em IS NULL) THEN
    RAISE EXCEPTION 'Este pedido possui baixas financeiras. Estorne as baixas antes de cancelar o pedido.' USING ERRCODE = 'NX001';
   END IF;
   PERFORM public.finance_cancel_title_internal(_empresa, v_titulo, 'Cancelamento do pedido ' || v_atual.numero || ': ' || v_motivo);
  END IF;
 END IF;
 SELECT coalesce(pr.display_name, '') INTO v_nome FROM public.profiles pr WHERE pr.id = v_uid;
 INSERT INTO public.pedido_historico(empresa_id, pedido_id, evento, status_anterior, status_novo, motivo, detalhes, user_id, usuario_nome)
 VALUES (_empresa, _id, CASE _status WHEN 'confirmado' THEN 'confirmacao' WHEN 'em_processamento' THEN 'processamento' WHEN 'concluido' THEN 'conclusao' ELSE 'cancelamento' END,
  v_atual.status, _status, CASE WHEN _status = 'cancelado' THEN v_motivo ELSE '' END,
  jsonb_build_object('valor_liquido', v_atual.valor_liquido, 'itens', v_atual.quantidade_itens), v_uid, coalesce(v_nome, ''));
 RETURN _status;
END $function$;