CREATE FUNCTION public.stock_companies() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT DISTINCT r.empresa_id FROM public.user_roles r
 JOIN public.empresas e ON e.id = r.empresa_id
 JOIN public.perfil_permissoes pp ON pp.perfil_id = r.perfil_id
 JOIN public.permissoes p ON p.id = pp.permissao_id
 WHERE r.user_id = auth.uid() AND r.status = 'ativo' AND e.status = 'ativa' AND p.acao = 'visualizar'
  AND p.modulo IN ('estoque-atual','movimentacoes','transferencias','inventario')
$$;
REVOKE ALL ON FUNCTION public.stock_companies() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_companies() TO authenticated, service_role;

CREATE TABLE public.estoque_locais (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 100),
 descricao text NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 500),
 padrao boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (id, empresa_id),
 CONSTRAINT estoque_locais_padrao_ativo_ck CHECK (NOT padrao OR status = 'ativo')
);
CREATE UNIQUE INDEX estoque_locais_nome_uk ON public.estoque_locais (empresa_id, lower(btrim(nome)));
CREATE UNIQUE INDEX estoque_locais_padrao_uk ON public.estoque_locais (empresa_id) WHERE padrao;

CREATE TABLE public.estoque_configuracoes (
 empresa_id uuid PRIMARY KEY REFERENCES public.empresas(id) ON DELETE RESTRICT,
 permitir_estoque_negativo boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.estoque_documentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 tipo text NOT NULL CHECK (tipo IN ('entrada','saida','ajuste','transferencia','inventario','estorno')),
 origem text NOT NULL CHECK (origem IN ('manual','ajuste','pedido_entrada','pedido_saida','transferencia','inventario','estorno')),
 origem_id uuid,
 documento text NOT NULL DEFAULT '' CHECK (char_length(documento) <= 300),
 motivo text NOT NULL DEFAULT '' CHECK (char_length(motivo) <= 500),
 observacao text NOT NULL DEFAULT '' CHECK (char_length(observacao) <= 1000),
 chave_idempotencia uuid,
 quantidade_itens integer NOT NULL DEFAULT 0 CHECK (quantidade_itens >= 0),
 data_movimento timestamptz NOT NULL DEFAULT now(),
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 estorno_de uuid,
 estornado_por uuid,
 estornado_em timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id, numero),
 UNIQUE (id, empresa_id),
 CONSTRAINT estoque_documentos_estorno_de_fk FOREIGN KEY (estorno_de, empresa_id) REFERENCES public.estoque_documentos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_documentos_estornado_por_fk FOREIGN KEY (estornado_por, empresa_id) REFERENCES public.estoque_documentos(id, empresa_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX estoque_documentos_origem_uk ON public.estoque_documentos (empresa_id, origem, origem_id) WHERE origem_id IS NOT NULL;
CREATE UNIQUE INDEX estoque_documentos_chave_uk ON public.estoque_documentos (empresa_id, chave_idempotencia) WHERE chave_idempotencia IS NOT NULL;
CREATE INDEX estoque_documentos_data_idx ON public.estoque_documentos (empresa_id, data_movimento DESC);
CREATE INDEX estoque_documentos_estorno_de_idx ON public.estoque_documentos (estorno_de, empresa_id) WHERE estorno_de IS NOT NULL;
CREATE INDEX estoque_documentos_estornado_por_idx ON public.estoque_documentos (estornado_por, empresa_id) WHERE estornado_por IS NOT NULL;

CREATE TABLE public.estoque_movimentacoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ordem bigint GENERATED ALWAYS AS IDENTITY,
 empresa_id uuid NOT NULL,
 documento_id uuid NOT NULL,
 sequencia integer NOT NULL CHECK (sequencia > 0),
 produto_id uuid NOT NULL,
 local_id uuid NOT NULL,
 tipo text NOT NULL,
 origem text NOT NULL,
 documento text NOT NULL DEFAULT '',
 documento_numero bigint NOT NULL,
 data_movimento timestamptz NOT NULL,
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 produto_codigo text NOT NULL DEFAULT '',
 produto_descricao text NOT NULL DEFAULT '',
 unidade text NOT NULL DEFAULT '',
 local_nome text NOT NULL DEFAULT '',
 sentido smallint NOT NULL CHECK (sentido IN (1, -1)),
 quantidade numeric(15,3) NOT NULL CHECK (quantidade > 0),
 custo_unitario numeric(15,4) NOT NULL DEFAULT 0 CHECK (custo_unitario >= 0),
 saldo_local numeric(15,3) NOT NULL,
 saldo_produto numeric(15,3) NOT NULL,
 custo_medio numeric(15,4) NOT NULL DEFAULT 0,
 pedido_item_id uuid REFERENCES public.pedido_itens(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (documento_id, sequencia),
 CONSTRAINT estoque_movimentacoes_documento_fk FOREIGN KEY (documento_id, empresa_id) REFERENCES public.estoque_documentos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_movimentacoes_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_movimentacoes_local_fk FOREIGN KEY (local_id, empresa_id) REFERENCES public.estoque_locais(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_movimentacoes_produto_idx ON public.estoque_movimentacoes (produto_id, ordem);
CREATE INDEX estoque_movimentacoes_produto_empresa_idx ON public.estoque_movimentacoes (produto_id, empresa_id);
CREATE INDEX estoque_movimentacoes_empresa_idx ON public.estoque_movimentacoes (empresa_id, ordem);
CREATE INDEX estoque_movimentacoes_documento_idx ON public.estoque_movimentacoes (documento_id, empresa_id);
CREATE INDEX estoque_movimentacoes_local_idx ON public.estoque_movimentacoes (local_id, empresa_id);
CREATE INDEX estoque_movimentacoes_pedido_item_idx ON public.estoque_movimentacoes (pedido_item_id) WHERE pedido_item_id IS NOT NULL;

CREATE TABLE public.estoque_produtos (
 produto_id uuid PRIMARY KEY,
 empresa_id uuid NOT NULL,
 quantidade numeric(15,3) NOT NULL DEFAULT 0,
 custo_medio numeric(15,4) NOT NULL DEFAULT 0 CHECK (custo_medio >= 0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT estoque_produtos_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_produtos_empresa_idx ON public.estoque_produtos (empresa_id);
CREATE INDEX estoque_produtos_produto_empresa_idx ON public.estoque_produtos (produto_id, empresa_id);

CREATE TABLE public.estoque_saldos (
 produto_id uuid NOT NULL,
 local_id uuid NOT NULL,
 empresa_id uuid NOT NULL,
 quantidade numeric(15,3) NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (produto_id, local_id),
 CONSTRAINT estoque_saldos_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_saldos_local_fk FOREIGN KEY (local_id, empresa_id) REFERENCES public.estoque_locais(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_saldos_local_idx ON public.estoque_saldos (local_id, empresa_id);
CREATE INDEX estoque_saldos_produto_empresa_idx ON public.estoque_saldos (produto_id, empresa_id);
CREATE INDEX estoque_saldos_empresa_idx ON public.estoque_saldos (empresa_id);

CREATE TABLE public.estoque_transferencias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 local_origem_id uuid NOT NULL,
 local_destino_id uuid NOT NULL,
 local_origem_nome text NOT NULL DEFAULT '',
 local_destino_nome text NOT NULL DEFAULT '',
 data_transferencia date NOT NULL DEFAULT CURRENT_DATE,
 observacao text NOT NULL DEFAULT '' CHECK (char_length(observacao) <= 1000),
 status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','efetivada','cancelada','estornada')),
 quantidade_itens integer NOT NULL DEFAULT 0,
 criado_por uuid,
 criado_por_nome text NOT NULL DEFAULT '',
 efetivado_em timestamptz,
 efetivado_por uuid,
 efetivado_por_nome text NOT NULL DEFAULT '',
 cancelado_em timestamptz,
 cancelado_por uuid,
 documento_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id, numero),
 UNIQUE (id, empresa_id),
 CONSTRAINT estoque_transferencias_locais_ck CHECK (local_origem_id <> local_destino_id),
 CONSTRAINT estoque_transferencias_origem_fk FOREIGN KEY (local_origem_id, empresa_id) REFERENCES public.estoque_locais(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_transferencias_destino_fk FOREIGN KEY (local_destino_id, empresa_id) REFERENCES public.estoque_locais(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_transferencias_documento_fk FOREIGN KEY (documento_id, empresa_id) REFERENCES public.estoque_documentos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_transferencias_origem_idx ON public.estoque_transferencias (local_origem_id, empresa_id);
CREATE INDEX estoque_transferencias_destino_idx ON public.estoque_transferencias (local_destino_id, empresa_id);
CREATE INDEX estoque_transferencias_documento_idx ON public.estoque_transferencias (documento_id, empresa_id) WHERE documento_id IS NOT NULL;

CREATE TABLE public.estoque_transferencia_itens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 transferencia_id uuid NOT NULL,
 sequencia integer NOT NULL CHECK (sequencia > 0),
 produto_id uuid NOT NULL,
 produto_codigo text NOT NULL DEFAULT '',
 produto_descricao text NOT NULL DEFAULT '',
 unidade text NOT NULL DEFAULT '',
 quantidade numeric(15,3) NOT NULL CHECK (quantidade > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (transferencia_id, sequencia),
 UNIQUE (transferencia_id, produto_id),
 CONSTRAINT estoque_transferencia_itens_transferencia_fk FOREIGN KEY (transferencia_id, empresa_id) REFERENCES public.estoque_transferencias(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT estoque_transferencia_itens_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_transferencia_itens_transferencia_idx ON public.estoque_transferencia_itens (transferencia_id, empresa_id);
CREATE INDEX estoque_transferencia_itens_produto_idx ON public.estoque_transferencia_itens (produto_id, empresa_id);

CREATE TABLE public.estoque_inventarios (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 numero bigint NOT NULL CHECK (numero > 0),
 local_id uuid NOT NULL,
 local_nome text NOT NULL DEFAULT '',
 observacao text NOT NULL DEFAULT '' CHECK (char_length(observacao) <= 1000),
 status text NOT NULL DEFAULT 'em_contagem' CHECK (status IN ('em_contagem','aprovado','cancelado')),
 quantidade_itens integer NOT NULL DEFAULT 0,
 iniciado_em timestamptz NOT NULL DEFAULT now(),
 iniciado_por uuid,
 iniciado_por_nome text NOT NULL DEFAULT '',
 aprovado_em timestamptz,
 aprovado_por uuid,
 aprovado_por_nome text NOT NULL DEFAULT '',
 cancelado_em timestamptz,
 cancelado_por uuid,
 cancelado_por_nome text NOT NULL DEFAULT '',
 documento_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id, numero),
 UNIQUE (id, empresa_id),
 CONSTRAINT estoque_inventarios_local_fk FOREIGN KEY (local_id, empresa_id) REFERENCES public.estoque_locais(id, empresa_id) ON DELETE RESTRICT,
 CONSTRAINT estoque_inventarios_documento_fk FOREIGN KEY (documento_id, empresa_id) REFERENCES public.estoque_documentos(id, empresa_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX estoque_inventarios_aberto_uk ON public.estoque_inventarios (local_id) WHERE status = 'em_contagem';
CREATE INDEX estoque_inventarios_local_idx ON public.estoque_inventarios (local_id, empresa_id);
CREATE INDEX estoque_inventarios_documento_idx ON public.estoque_inventarios (documento_id, empresa_id) WHERE documento_id IS NOT NULL;

CREATE TABLE public.estoque_inventario_itens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 inventario_id uuid NOT NULL,
 produto_id uuid NOT NULL,
 produto_codigo text NOT NULL DEFAULT '',
 produto_descricao text NOT NULL DEFAULT '',
 unidade text NOT NULL DEFAULT '',
 quantidade_sistema numeric(15,3) NOT NULL DEFAULT 0,
 quantidade_contada numeric(15,3) CHECK (quantidade_contada IS NULL OR quantidade_contada >= 0),
 diferenca numeric(15,3),
 contado_em timestamptz,
 contado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (inventario_id, produto_id),
 CONSTRAINT estoque_inventario_itens_inventario_fk FOREIGN KEY (inventario_id, empresa_id) REFERENCES public.estoque_inventarios(id, empresa_id) ON DELETE CASCADE,
 CONSTRAINT estoque_inventario_itens_produto_fk FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX estoque_inventario_itens_inventario_idx ON public.estoque_inventario_itens (inventario_id, empresa_id);
CREATE INDEX estoque_inventario_itens_produto_idx ON public.estoque_inventario_itens (produto_id, empresa_id);

GRANT SELECT ON public.estoque_locais, public.estoque_configuracoes, public.estoque_documentos, public.estoque_movimentacoes, public.estoque_produtos, public.estoque_saldos, public.estoque_transferencias, public.estoque_transferencia_itens, public.estoque_inventarios, public.estoque_inventario_itens TO authenticated;
GRANT ALL ON public.estoque_locais, public.estoque_configuracoes, public.estoque_documentos, public.estoque_movimentacoes, public.estoque_produtos, public.estoque_saldos, public.estoque_transferencias, public.estoque_transferencia_itens, public.estoque_inventarios, public.estoque_inventario_itens TO service_role;

ALTER TABLE public.estoque_locais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_movimentacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_saldos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_transferencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_transferencia_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_inventarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_inventario_itens ENABLE ROW LEVEL SECURITY;

CREATE POLICY estoque_locais_read ON public.estoque_locais FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.stock_companies()));
CREATE POLICY estoque_configuracoes_read ON public.estoque_configuracoes FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.stock_companies()));
CREATE POLICY estoque_produtos_read ON public.estoque_produtos FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.stock_companies()));
CREATE POLICY estoque_saldos_read ON public.estoque_saldos FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.stock_companies()));
CREATE POLICY estoque_documentos_read ON public.estoque_documentos FOR SELECT TO authenticated USING (
 empresa_id IN (SELECT public.allowed_companies('movimentacoes','visualizar')) OR empresa_id IN (SELECT public.allowed_companies('estoque-atual','visualizar')));
CREATE POLICY estoque_movimentacoes_read ON public.estoque_movimentacoes FOR SELECT TO authenticated USING (
 empresa_id IN (SELECT public.allowed_companies('movimentacoes','visualizar')) OR empresa_id IN (SELECT public.allowed_companies('estoque-atual','visualizar')));
CREATE POLICY estoque_transferencias_read ON public.estoque_transferencias FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('transferencias','visualizar')));
CREATE POLICY estoque_transferencia_itens_read ON public.estoque_transferencia_itens FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('transferencias','visualizar')));
CREATE POLICY estoque_inventarios_read ON public.estoque_inventarios FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('inventario','visualizar')));
CREATE POLICY estoque_inventario_itens_read ON public.estoque_inventario_itens FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('inventario','visualizar')));

INSERT INTO public.estoque_locais (empresa_id, nome, descricao, padrao)
SELECT e.id, 'Estoque principal', 'Local padrão da empresa', true FROM public.empresas e;

-- Guards: the ledger is append-only and the balance caches change only while a movement is being posted.
CREATE FUNCTION public.stock_ledger_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_TABLE_NAME = 'estoque_movimentacoes' AND TG_OP <> 'INSERT' THEN
  RAISE EXCEPTION 'Uma movimentação efetivada não pode ser alterada nem excluída; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 IF TG_TABLE_NAME = 'estoque_documentos' THEN
  IF TG_OP = 'DELETE' THEN
   RAISE EXCEPTION 'Uma movimentação efetivada não pode ser excluída; registre um estorno.' USING ERRCODE = 'NX001';
  END IF;
  IF TG_OP = 'UPDATE' THEN
   IF OLD.estornado_por IS NOT NULL OR NEW.estornado_por IS NULL
    OR (to_jsonb(NEW) - ARRAY['estornado_por','estornado_em']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['estornado_por','estornado_em']) THEN
    RAISE EXCEPTION 'Uma movimentação efetivada não pode ser alterada; registre um estorno.' USING ERRCODE = 'NX001';
   END IF;
  END IF;
 END IF;
 IF coalesce(current_setting('nexo.stock_post', true), '') <> '1' THEN
  RAISE EXCEPTION 'O estoque só pode ser alterado por uma movimentação registrada.' USING ERRCODE = 'NX001';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stock_ledger_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_documentos_guard BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_documentos FOR EACH ROW EXECUTE FUNCTION public.stock_ledger_guard();
CREATE TRIGGER estoque_movimentacoes_guard BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_movimentacoes FOR EACH ROW EXECUTE FUNCTION public.stock_ledger_guard();
CREATE TRIGGER estoque_produtos_guard BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_produtos FOR EACH ROW EXECUTE FUNCTION public.stock_ledger_guard();
CREATE TRIGGER estoque_saldos_guard BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_saldos FOR EACH ROW EXECUTE FUNCTION public.stock_ledger_guard();
CREATE TRIGGER estoque_locais_touch BEFORE UPDATE ON public.estoque_locais FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER estoque_transferencias_touch BEFORE UPDATE ON public.estoque_transferencias FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER estoque_inventarios_touch BEFORE UPDATE ON public.estoque_inventarios FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE FUNCTION public.stock_user_name() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce((SELECT nullif(btrim(pr.display_name), '') FROM public.profiles pr WHERE pr.id = auth.uid()), nullif(auth.jwt() ->> 'email', ''), '')
$$;

CREATE FUNCTION public.stock_audit(_empresa uuid, _acao text, _modulo text, _tabela text, _id uuid, _antes jsonb, _depois jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
 VALUES (_empresa, auth.uid(), _acao, _modulo, _tabela, _id, _antes, _depois)
$$;

CREATE FUNCTION public.stock_lock(_empresa uuid) RETURNS void
LANGUAGE sql SET search_path = public AS $$
 SELECT pg_advisory_xact_lock(hashtextextended('estoque:' || _empresa::text, 0))
$$;

CREATE FUNCTION public.stock_default_location(_empresa uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
 SELECT l.id INTO v_id FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND l.padrao;
 IF FOUND THEN RETURN v_id; END IF;
 SELECT l.id INTO v_id FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND l.status = 'ativo' ORDER BY l.created_at LIMIT 1;
 IF FOUND THEN
  UPDATE public.estoque_locais SET padrao = true WHERE id = v_id;
  RETURN v_id;
 END IF;
 INSERT INTO public.estoque_locais(empresa_id, nome, descricao, padrao) VALUES (_empresa, 'Estoque principal', 'Local padrão da empresa', true) RETURNING id INTO v_id;
 RETURN v_id;
END $$;

-- Single entry point that writes the ledger and the derived balances in one transaction.
CREATE FUNCTION public.stock_post(_empresa uuid, _tipo text, _origem text, _origem_id uuid, _documento text, _motivo text, _observacao text, _chave uuid, _estorno_de uuid, _linhas jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid(); v_nome text := public.stock_user_name(); v_agora timestamptz := now();
 v_doc uuid; v_num bigint; v_neg boolean;
 v_l jsonb; v_pos bigint; v_prod record; v_lnome text; v_local uuid;
 v_q numeric; v_s smallint; v_c numeric;
 v_total numeric; v_avg numeric; v_loc numeric; v_ntotal numeric; v_nloc numeric; v_navg numeric;
BEGIN
 IF _linhas IS NULL OR jsonb_typeof(_linhas) <> 'array' THEN
  RAISE EXCEPTION 'Informe ao menos um produto na movimentação.' USING ERRCODE = 'NX001';
 END IF;
 IF jsonb_array_length(_linhas) NOT BETWEEN 1 AND 5000 THEN
  RAISE EXCEPTION 'Informe ao menos um produto na movimentação.' USING ERRCODE = 'NX001';
 END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT coalesce(max(d.numero), 0) + 1 INTO v_num FROM public.estoque_documentos d WHERE d.empresa_id = _empresa;
 v_neg := coalesce((SELECT c.permitir_estoque_negativo FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), false);
 PERFORM set_config('nexo.stock_post', '1', true);
 INSERT INTO public.estoque_documentos(empresa_id, numero, tipo, origem, origem_id, documento, motivo, observacao, chave_idempotencia, quantidade_itens, data_movimento, user_id, usuario_nome, estorno_de)
 VALUES (_empresa, v_num, _tipo, _origem, _origem_id, coalesce(_documento, ''), coalesce(_motivo, ''), coalesce(_observacao, ''), _chave,
  (SELECT count(DISTINCT e.value->>'produto_id') FROM jsonb_array_elements(_linhas) e), v_agora, v_uid, v_nome, _estorno_de)
 RETURNING id INTO v_doc;
 FOR v_l, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_linhas) WITH ORDINALITY AS e(value, ordinality) LOOP
  SELECT p.id, p.codigo_interno, p.descricao, coalesce(u.unidade, '') AS unidade INTO v_prod
  FROM public.produtos p LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
  WHERE p.id = (v_l->>'produto_id')::uuid AND p.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado nesta empresa (linha %).', v_pos USING ERRCODE = 'NX001'; END IF;
  v_local := (v_l->>'local_id')::uuid;
  SELECT l.nome INTO v_lnome FROM public.estoque_locais l WHERE l.id = v_local AND l.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Local de estoque não encontrado nesta empresa.' USING ERRCODE = 'NX001'; END IF;
  v_q := (v_l->>'quantidade')::numeric;
  v_s := (v_l->>'sentido')::smallint;
  v_c := (v_l->>'custo_unitario')::numeric;
  IF v_q IS NULL OR v_q <= 0 OR v_s IS NULL OR v_s NOT IN (1, -1) OR (v_c IS NOT NULL AND v_c < 0) THEN
   RAISE EXCEPTION 'Quantidade ou custo inválido na linha %.', v_pos USING ERRCODE = 'NX001';
  END IF;
  INSERT INTO public.estoque_produtos(produto_id, empresa_id) VALUES (v_prod.id, _empresa) ON CONFLICT (produto_id) DO NOTHING;
  SELECT e.quantidade, e.custo_medio INTO v_total, v_avg FROM public.estoque_produtos e WHERE e.produto_id = v_prod.id FOR UPDATE;
  INSERT INTO public.estoque_saldos(produto_id, local_id, empresa_id) VALUES (v_prod.id, v_local, _empresa) ON CONFLICT (produto_id, local_id) DO NOTHING;
  SELECT s.quantidade INTO v_loc FROM public.estoque_saldos s WHERE s.produto_id = v_prod.id AND s.local_id = v_local FOR UPDATE;
  v_nloc := v_loc + v_s * v_q;
  v_ntotal := v_total + v_s * v_q;
  IF v_s = -1 AND v_nloc < 0 AND NOT v_neg THEN
   RAISE EXCEPTION 'Estoque insuficiente de "%" em "%": disponível %, solicitado %.', v_prod.descricao, v_lnome, trim_scale(v_loc), trim_scale(v_q) USING ERRCODE = 'NX001';
  END IF;
  v_navg := v_avg;
  IF v_s = 1 AND v_c IS NOT NULL AND coalesce((v_l->>'recalcula')::boolean, false) THEN
   v_navg := CASE WHEN v_total <= 0 THEN round(v_c, 4) ELSE round((v_total * v_avg + v_q * v_c) / (v_total + v_q), 4) END;
  END IF;
  UPDATE public.estoque_produtos SET quantidade = v_ntotal, custo_medio = v_navg, updated_at = v_agora WHERE produto_id = v_prod.id;
  UPDATE public.estoque_saldos SET quantidade = v_nloc, updated_at = v_agora WHERE produto_id = v_prod.id AND local_id = v_local;
  INSERT INTO public.estoque_movimentacoes(empresa_id, documento_id, sequencia, produto_id, local_id, tipo, origem, documento, documento_numero, data_movimento, user_id, usuario_nome,
   produto_codigo, produto_descricao, unidade, local_nome, sentido, quantidade, custo_unitario, saldo_local, saldo_produto, custo_medio, pedido_item_id)
  VALUES (_empresa, v_doc, v_pos, v_prod.id, v_local, _tipo, _origem, coalesce(_documento, ''), v_num, v_agora, v_uid, v_nome,
   v_prod.codigo_interno, v_prod.descricao, v_prod.unidade, v_lnome, v_s, v_q, round(coalesce(v_c, v_avg), 4), v_nloc, v_ntotal, v_navg, (v_l->>'pedido_item_id')::uuid);
 END LOOP;
 PERFORM set_config('nexo.stock_post', '', true);
 PERFORM public.stock_audit(_empresa, _tipo, 'movimentacoes', 'estoque_documentos', v_doc, NULL, jsonb_build_object(
  'documento', (SELECT to_jsonb(d) FROM public.estoque_documentos d WHERE d.id = v_doc),
  'movimentacoes', (SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sequencia) FROM public.estoque_movimentacoes m WHERE m.documento_id = v_doc)));
 RETURN v_doc;
END $$;

CREATE FUNCTION public.stock_reverse_internal(_empresa uuid, _documento uuid, _motivo text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_d public.estoque_documentos%ROWTYPE; v_linhas jsonb; v_novo uuid;
BEGIN
 PERFORM public.stock_lock(_empresa);
 SELECT * INTO v_d FROM public.estoque_documentos d WHERE d.id = _documento AND d.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Movimentação não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_d.tipo = 'estorno' THEN RAISE EXCEPTION 'Um estorno não pode ser estornado; registre uma nova movimentação.' USING ERRCODE = 'NX001'; END IF;
 IF v_d.estornado_por IS NOT NULL THEN RAISE EXCEPTION 'Esta movimentação já foi estornada.' USING ERRCODE = 'NX001'; END IF;
 IF v_d.origem = 'inventario' THEN RAISE EXCEPTION 'O ajuste de um inventário aprovado não pode ser estornado; faça um novo inventário ou um ajuste.' USING ERRCODE = 'NX001'; END IF;
 SELECT jsonb_agg(jsonb_build_object('produto_id', m.produto_id, 'local_id', m.local_id, 'sentido', -m.sentido, 'quantidade', m.quantidade,
  'custo_unitario', m.custo_unitario, 'pedido_item_id', m.pedido_item_id) ORDER BY m.sequencia DESC)
 INTO v_linhas FROM public.estoque_movimentacoes m WHERE m.documento_id = _documento;
 v_novo := public.stock_post(_empresa, 'estorno', 'estorno', _documento,
  left('Estorno da movimentação ' || v_d.numero || CASE WHEN v_d.documento <> '' THEN ' — ' || v_d.documento ELSE '' END, 300),
  left(coalesce(_motivo, ''), 500), '', NULL, _documento, v_linhas);
 PERFORM set_config('nexo.stock_post', '1', true);
 UPDATE public.estoque_documentos SET estornado_por = v_novo, estornado_em = now() WHERE id = _documento;
 PERFORM set_config('nexo.stock_post', '', true);
 IF v_d.origem = 'transferencia' THEN
  UPDATE public.estoque_transferencias SET status = 'estornada' WHERE id = v_d.origem_id AND empresa_id = _empresa;
 END IF;
 RETURN v_novo;
END $$;

CREATE FUNCTION public.stock_reverse(_empresa uuid, _documento uuid, _motivo text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_motivo text := btrim(coalesce(_motivo, ''));
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('movimentacoes', 'estornar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para estornar movimentações.' USING ERRCODE = '42501';
 END IF;
 IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN
  RAISE EXCEPTION 'Informe o motivo do estorno (de 5 a 500 caracteres).' USING ERRCODE = 'NX001';
 END IF;
 RETURN public.stock_reverse_internal(_empresa, _documento, v_motivo);
END $$;

CREATE FUNCTION public.stock_manual(_empresa uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_tipo text; v_sentido smallint; v_local uuid; v_motivo text; v_obs text; v_chave uuid; v_doc uuid;
 v_item jsonb; v_pos bigint; v_q numeric; v_c numeric; v_pid uuid; v_pstatus text; v_vistos uuid[] := '{}'; v_linhas jsonb := '[]'::jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados da movimentação inválidos.' USING ERRCODE = 'NX001'; END IF;
 v_tipo := _dados->>'tipo';
 IF v_tipo IS NULL OR v_tipo NOT IN ('entrada','saida','ajuste') THEN RAISE EXCEPTION 'Tipo de movimentação inválido.' USING ERRCODE = 'NX001'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('movimentacoes', CASE WHEN v_tipo = 'ajuste' THEN 'editar' ELSE 'criar' END)) THEN
  RAISE EXCEPTION '%', CASE WHEN v_tipo = 'ajuste' THEN 'Você não tem permissão para ajustar o estoque.' ELSE 'Você não tem permissão para movimentar o estoque.' END USING ERRCODE = '42501';
 END IF;
 v_sentido := CASE WHEN v_tipo = 'entrada' THEN 1 WHEN v_tipo = 'saida' THEN -1 WHEN _dados->>'sentido' = 'entrada' THEN 1 WHEN _dados->>'sentido' = 'saida' THEN -1 END;
 IF v_sentido IS NULL THEN RAISE EXCEPTION 'Informe se o ajuste é de entrada ou de saída.' USING ERRCODE = 'NX001'; END IF;
 v_motivo := btrim(coalesce(_dados->>'motivo', ''));
 v_obs := btrim(coalesce(_dados->>'observacao', ''));
 IF char_length(v_motivo) > 200 OR char_length(v_obs) > 1000 THEN RAISE EXCEPTION 'Motivo ou observação muito longos.' USING ERRCODE = 'NX001'; END IF;
 IF v_tipo = 'ajuste' AND char_length(v_motivo) < 3 THEN RAISE EXCEPTION 'Informe o motivo do ajuste.' USING ERRCODE = 'NX001'; END IF;
 IF v_tipo = 'ajuste' AND char_length(v_obs) < 5 THEN RAISE EXCEPTION 'Descreva o ajuste na observação (mínimo de 5 caracteres).' USING ERRCODE = 'NX001'; END IF;
 v_chave := nullif(_dados->>'chave', '')::uuid;
 PERFORM public.stock_lock(_empresa);
 IF v_chave IS NOT NULL THEN
  SELECT d.id INTO v_doc FROM public.estoque_documentos d WHERE d.empresa_id = _empresa AND d.chave_idempotencia = v_chave;
  IF FOUND THEN RETURN v_doc; END IF;
 END IF;
 v_local := nullif(_dados->>'local_id', '')::uuid;
 IF v_local IS NULL THEN
  v_local := public.stock_default_location(_empresa);
 ELSIF NOT EXISTS (SELECT 1 FROM public.estoque_locais l WHERE l.id = v_local AND l.empresa_id = _empresa AND l.status = 'ativo') THEN
  RAISE EXCEPTION 'Selecione um local de estoque ativo.' USING ERRCODE = 'NX001';
 END IF;
 IF jsonb_typeof(_dados->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Informe de 1 a 200 produtos.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_array_length(_dados->'itens') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Informe de 1 a 200 produtos.' USING ERRCODE = 'NX001'; END IF;
 FOR v_item, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_dados->'itens') WITH ORDINALITY AS e(value, ordinality) LOOP
  v_pid := nullif(v_item->>'produto_id', '')::uuid;
  SELECT p.status INTO v_pstatus FROM public.produtos p WHERE p.id = v_pid AND p.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um produto válido no item %.', v_pos USING ERRCODE = 'NX001'; END IF;
  IF v_pstatus <> 'ativo' AND v_sentido = 1 THEN RAISE EXCEPTION 'O produto do item % está inativo.', v_pos USING ERRCODE = 'NX001'; END IF;
  IF v_pid = ANY (v_vistos) THEN RAISE EXCEPTION 'O produto do item % foi informado mais de uma vez.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_vistos := v_vistos || v_pid;
  v_q := public.order_amount(v_item->>'quantidade', 3);
  IF v_q <= 0 THEN RAISE EXCEPTION 'A quantidade do item % deve ser maior que zero.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_c := NULL;
  IF v_sentido = 1 AND coalesce(v_item->>'custo_unitario', '') <> '' THEN v_c := public.order_amount(v_item->>'custo_unitario', 2); END IF;
  v_linhas := v_linhas || jsonb_build_array(jsonb_build_object('produto_id', v_pid, 'local_id', v_local, 'sentido', v_sentido, 'quantidade', v_q,
   'custo_unitario', v_c, 'recalcula', v_c IS NOT NULL));
 END LOOP;
 RETURN public.stock_post(_empresa, v_tipo, CASE WHEN v_tipo = 'ajuste' THEN 'ajuste' ELSE 'manual' END, NULL,
  CASE WHEN v_tipo = 'entrada' THEN 'Entrada manual' WHEN v_tipo = 'saida' THEN 'Saída manual' WHEN v_sentido = 1 THEN 'Ajuste de entrada' ELSE 'Ajuste de saída' END,
  v_motivo, v_obs, v_chave, NULL, v_linhas);
END $$;

-- Orders: one stock document per order, enforced by the unique origin index.
CREATE FUNCTION public.stock_post_order(_empresa uuid, _pedido uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_p public.pedidos%ROWTYPE; v_doc uuid; v_local uuid; v_linhas jsonb;
BEGIN
 SELECT * INTO v_p FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_p.status NOT IN ('confirmado','em_processamento','concluido') THEN
  RAISE EXCEPTION 'Somente pedidos confirmados, em processamento ou concluídos podem movimentar o estoque.' USING ERRCODE = 'NX001';
 END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT d.id INTO v_doc FROM public.estoque_documentos d WHERE d.empresa_id = _empresa AND d.origem = 'pedido_' || v_p.tipo AND d.origem_id = _pedido;
 IF FOUND THEN RETURN v_doc; END IF;
 v_local := public.stock_default_location(_empresa);
 SELECT jsonb_agg(jsonb_build_object('produto_id', i.produto_id, 'local_id', v_local, 'sentido', CASE WHEN v_p.tipo = 'entrada' THEN 1 ELSE -1 END,
  'quantidade', i.quantidade, 'custo_unitario', CASE WHEN v_p.tipo = 'entrada' THEN round(i.subtotal / i.quantidade, 4) END,
  'recalcula', v_p.tipo = 'entrada', 'pedido_item_id', i.id) ORDER BY i.sequencia)
 INTO v_linhas FROM public.pedido_itens i WHERE i.pedido_id = _pedido;
 RETURN public.stock_post(_empresa, v_p.tipo, 'pedido_' || v_p.tipo, _pedido,
  CASE WHEN v_p.tipo = 'entrada' THEN 'Pedido de entrada ' ELSE 'Pedido de saída ' END || v_p.numero, '', '', NULL, NULL, v_linhas);
END $$;

CREATE FUNCTION public.post_order_stock(_empresa uuid, _pedido uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tipo text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 SELECT p.tipo INTO v_tipo FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF NOT FOUND OR _empresa NOT IN (SELECT public.allowed_companies('movimentacoes', 'criar'))
  OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para lançar este pedido no estoque.' USING ERRCODE = '42501';
 END IF;
 RETURN public.stock_post_order(_empresa, _pedido);
END $$;

CREATE FUNCTION public.order_stock_state(_empresa uuid, _pedido uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tipo text; v_res jsonb;
BEGIN
 SELECT p.tipo INTO v_tipo FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa;
 IF NOT FOUND OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || v_tipo, 'visualizar')) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('documento_id', d.id, 'numero', d.numero, 'lancado_em', d.data_movimento, 'usuario_nome', d.usuario_nome,
  'estornado', d.estornado_por IS NOT NULL, 'estornado_em', d.estornado_em)
 INTO v_res FROM public.estoque_documentos d WHERE d.empresa_id = _empresa AND d.origem = 'pedido_' || v_tipo AND d.origem_id = _pedido;
 RETURN v_res;
END $$;

CREATE OR REPLACE FUNCTION public.change_order_status(_empresa uuid, _id uuid, _status text, _motivo text DEFAULT '') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_atual public.pedidos%ROWTYPE;
 v_motivo text := btrim(coalesce(_motivo, ''));
 v_pstatus text; v_nome text; v_doc uuid;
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
 SELECT coalesce(pr.display_name, '') INTO v_nome FROM public.profiles pr WHERE pr.id = v_uid;
 INSERT INTO public.pedido_historico(empresa_id, pedido_id, evento, status_anterior, status_novo, motivo, detalhes, user_id, usuario_nome)
 VALUES (_empresa, _id, CASE _status WHEN 'confirmado' THEN 'confirmacao' WHEN 'em_processamento' THEN 'processamento' WHEN 'concluido' THEN 'conclusao' ELSE 'cancelamento' END,
  v_atual.status, _status, CASE WHEN _status = 'cancelado' THEN v_motivo ELSE '' END,
  jsonb_build_object('valor_liquido', v_atual.valor_liquido, 'itens', v_atual.quantidade_itens), v_uid, coalesce(v_nome, ''));
 RETURN _status;
END $$;

CREATE FUNCTION public.save_stock_location(_empresa uuid, _id uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_novo boolean := _id IS NULL; v_atual public.estoque_locais%ROWTYPE; v_id uuid;
 v_nome text; v_desc text; v_status text; v_padrao boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('estoque-atual', CASE WHEN v_novo THEN 'criar' ELSE 'editar' END)) THEN
  RAISE EXCEPTION 'Você não tem permissão para alterar locais de estoque.' USING ERRCODE = '42501';
 END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados do local inválidos.' USING ERRCODE = 'NX001'; END IF;
 v_nome := btrim(coalesce(_dados->>'nome', ''));
 v_desc := btrim(coalesce(_dados->>'descricao', ''));
 v_status := coalesce(_dados->>'status', 'ativo');
 v_padrao := coalesce((_dados->>'padrao')::boolean, false);
 IF char_length(v_nome) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Informe o nome do local (até 100 caracteres).' USING ERRCODE = 'NX001'; END IF;
 IF char_length(v_desc) > 500 THEN RAISE EXCEPTION 'Use no máximo 500 caracteres na descrição.' USING ERRCODE = 'NX001'; END IF;
 IF v_status NOT IN ('ativo','inativo') THEN RAISE EXCEPTION 'Status inválido.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.stock_lock(_empresa);
 IF EXISTS (SELECT 1 FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND lower(btrim(l.nome)) = lower(v_nome) AND (v_novo OR l.id <> _id)) THEN
  RAISE EXCEPTION 'Já existe um local de estoque com este nome.' USING ERRCODE = 'NX001';
 END IF;
 IF v_novo THEN
  IF NOT EXISTS (SELECT 1 FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND l.padrao) THEN v_padrao := true; END IF;
  IF v_padrao AND v_status <> 'ativo' THEN RAISE EXCEPTION 'O local padrão precisa estar ativo.' USING ERRCODE = 'NX001'; END IF;
  IF v_padrao THEN UPDATE public.estoque_locais SET padrao = false WHERE empresa_id = _empresa AND padrao; END IF;
  INSERT INTO public.estoque_locais(empresa_id, nome, descricao, padrao, status) VALUES (_empresa, v_nome, v_desc, v_padrao, v_status) RETURNING id INTO v_id;
  PERFORM public.stock_audit(_empresa, 'criar', 'estoque-atual', 'estoque_locais', v_id, NULL, (SELECT to_jsonb(l) FROM public.estoque_locais l WHERE l.id = v_id));
  RETURN v_id;
 END IF;
 SELECT * INTO v_atual FROM public.estoque_locais l WHERE l.id = _id AND l.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Local de estoque não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_atual.padrao AND NOT v_padrao THEN RAISE EXCEPTION 'Defina outro local como padrão antes de alterar este.' USING ERRCODE = 'NX001'; END IF;
 IF v_status = 'inativo' THEN
  IF v_padrao THEN RAISE EXCEPTION 'O local padrão não pode ser inativado.' USING ERRCODE = 'NX001'; END IF;
  IF EXISTS (SELECT 1 FROM public.estoque_saldos s WHERE s.local_id = _id AND s.quantidade <> 0) THEN
   RAISE EXCEPTION 'Este local ainda possui saldo; transfira os produtos antes de inativá-lo.' USING ERRCODE = 'NX001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.estoque_inventarios i WHERE i.local_id = _id AND i.status = 'em_contagem')
   OR EXISTS (SELECT 1 FROM public.estoque_transferencias t WHERE t.status = 'rascunho' AND _id IN (t.local_origem_id, t.local_destino_id)) THEN
   RAISE EXCEPTION 'Este local tem inventário ou transferência em aberto.' USING ERRCODE = 'NX001';
  END IF;
 END IF;
 IF v_padrao AND NOT v_atual.padrao THEN UPDATE public.estoque_locais SET padrao = false WHERE empresa_id = _empresa AND padrao; END IF;
 UPDATE public.estoque_locais SET nome = v_nome, descricao = v_desc, status = v_status, padrao = v_padrao WHERE id = _id;
 PERFORM public.stock_audit(_empresa, 'editar', 'estoque-atual', 'estoque_locais', _id, to_jsonb(v_atual), (SELECT to_jsonb(l) FROM public.estoque_locais l WHERE l.id = _id));
 RETURN _id;
END $$;

CREATE FUNCTION public.save_stock_transfer(_empresa uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_origem uuid; v_destino uuid; v_onome text; v_dnome text; v_data date; v_obs text; v_id uuid; v_num bigint;
 v_item jsonb; v_pos bigint; v_prod record; v_q numeric; v_vistos uuid[] := '{}';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('transferencias', 'criar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para criar transferências.' USING ERRCODE = '42501';
 END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados da transferência inválidos.' USING ERRCODE = 'NX001'; END IF;
 v_origem := nullif(_dados->>'local_origem_id', '')::uuid;
 v_destino := nullif(_dados->>'local_destino_id', '')::uuid;
 SELECT l.nome INTO v_onome FROM public.estoque_locais l WHERE l.id = v_origem AND l.empresa_id = _empresa AND l.status = 'ativo';
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um local de origem ativo.' USING ERRCODE = 'NX001'; END IF;
 SELECT l.nome INTO v_dnome FROM public.estoque_locais l WHERE l.id = v_destino AND l.empresa_id = _empresa AND l.status = 'ativo';
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um local de destino ativo.' USING ERRCODE = 'NX001'; END IF;
 IF v_origem = v_destino THEN RAISE EXCEPTION 'A origem e o destino devem ser locais diferentes.' USING ERRCODE = 'NX001'; END IF;
 v_data := coalesce(nullif(_dados->>'data_transferencia', '')::date, CURRENT_DATE);
 v_obs := btrim(coalesce(_dados->>'observacao', ''));
 IF char_length(v_obs) > 1000 THEN RAISE EXCEPTION 'Use no máximo 1000 caracteres na observação.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_typeof(_dados->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Informe de 1 a 200 produtos.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_array_length(_dados->'itens') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Informe de 1 a 200 produtos.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT coalesce(max(t.numero), 0) + 1 INTO v_num FROM public.estoque_transferencias t WHERE t.empresa_id = _empresa;
 INSERT INTO public.estoque_transferencias(empresa_id, numero, local_origem_id, local_destino_id, local_origem_nome, local_destino_nome, data_transferencia, observacao, quantidade_itens, criado_por, criado_por_nome)
 VALUES (_empresa, v_num, v_origem, v_destino, v_onome, v_dnome, v_data, v_obs, jsonb_array_length(_dados->'itens'), auth.uid(), public.stock_user_name())
 RETURNING id INTO v_id;
 FOR v_item, v_pos IN SELECT e.value, e.ordinality FROM jsonb_array_elements(_dados->'itens') WITH ORDINALITY AS e(value, ordinality) LOOP
  SELECT p.id, p.codigo_interno, p.descricao, coalesce(u.unidade, '') AS unidade INTO v_prod
  FROM public.produtos p LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
  WHERE p.id = nullif(v_item->>'produto_id', '')::uuid AND p.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um produto válido no item %.', v_pos USING ERRCODE = 'NX001'; END IF;
  IF v_prod.id = ANY (v_vistos) THEN RAISE EXCEPTION 'O produto do item % foi informado mais de uma vez.', v_pos USING ERRCODE = 'NX001'; END IF;
  v_vistos := v_vistos || v_prod.id;
  v_q := public.order_amount(v_item->>'quantidade', 3);
  IF v_q <= 0 THEN RAISE EXCEPTION 'A quantidade do item % deve ser maior que zero.', v_pos USING ERRCODE = 'NX001'; END IF;
  INSERT INTO public.estoque_transferencia_itens(empresa_id, transferencia_id, sequencia, produto_id, produto_codigo, produto_descricao, unidade, quantidade)
  VALUES (_empresa, v_id, v_pos, v_prod.id, v_prod.codigo_interno, v_prod.descricao, v_prod.unidade, v_q);
 END LOOP;
 PERFORM public.stock_audit(_empresa, 'criar', 'transferencias', 'estoque_transferencias', v_id, NULL, jsonb_build_object(
  'transferencia', (SELECT to_jsonb(t) FROM public.estoque_transferencias t WHERE t.id = v_id),
  'itens', (SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sequencia) FROM public.estoque_transferencia_itens i WHERE i.transferencia_id = v_id)));
 RETURN v_id;
END $$;

CREATE FUNCTION public.change_stock_transfer(_empresa uuid, _id uuid, _acao text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_t public.estoque_transferencias%ROWTYPE; v_linhas jsonb; v_doc uuid; v_status text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _acao IS NULL OR _acao NOT IN ('efetivar','cancelar') THEN RAISE EXCEPTION 'Ação inválida.' USING ERRCODE = 'NX001'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('transferencias', CASE WHEN _acao = 'efetivar' THEN 'aprovar' ELSE 'cancelar' END)) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação na transferência.' USING ERRCODE = '42501';
 END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT * INTO v_t FROM public.estoque_transferencias t WHERE t.id = _id AND t.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transferência não encontrada.' USING ERRCODE = 'NX001'; END IF;
 IF v_t.status <> 'rascunho' THEN RAISE EXCEPTION 'Somente transferências em rascunho podem ser efetivadas ou canceladas.' USING ERRCODE = 'NX001'; END IF;
 IF _acao = 'efetivar' THEN
  SELECT jsonb_agg(x.linha ORDER BY x.sequencia, x.parte) INTO v_linhas FROM (
   SELECT i.sequencia, 1 AS parte, jsonb_build_object('produto_id', i.produto_id, 'local_id', v_t.local_origem_id, 'sentido', -1, 'quantidade', i.quantidade) AS linha
   FROM public.estoque_transferencia_itens i WHERE i.transferencia_id = _id
   UNION ALL
   SELECT i.sequencia, 2, jsonb_build_object('produto_id', i.produto_id, 'local_id', v_t.local_destino_id, 'sentido', 1, 'quantidade', i.quantidade)
   FROM public.estoque_transferencia_itens i WHERE i.transferencia_id = _id) x;
  v_doc := public.stock_post(_empresa, 'transferencia', 'transferencia', _id, 'Transferência ' || v_t.numero || ': ' || v_t.local_origem_nome || ' → ' || v_t.local_destino_nome,
   '', v_t.observacao, NULL, NULL, v_linhas);
  UPDATE public.estoque_transferencias SET status = 'efetivada', efetivado_em = now(), efetivado_por = auth.uid(), efetivado_por_nome = public.stock_user_name(), documento_id = v_doc WHERE id = _id;
  v_status := 'efetivada';
 ELSE
  UPDATE public.estoque_transferencias SET status = 'cancelada', cancelado_em = now(), cancelado_por = auth.uid() WHERE id = _id;
  v_status := 'cancelada';
 END IF;
 PERFORM public.stock_audit(_empresa, _acao, 'transferencias', 'estoque_transferencias', _id, to_jsonb(v_t), (SELECT to_jsonb(t) FROM public.estoque_transferencias t WHERE t.id = _id));
 RETURN v_status;
END $$;

CREATE FUNCTION public.start_stock_inventory(_empresa uuid, _dados jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_local uuid; v_lnome text; v_cat uuid; v_obs text; v_id uuid; v_num bigint; v_qtd integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('inventario', 'criar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para iniciar inventários.' USING ERRCODE = '42501';
 END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados do inventário inválidos.' USING ERRCODE = 'NX001'; END IF;
 v_local := nullif(_dados->>'local_id', '')::uuid;
 v_cat := nullif(_dados->>'categoria_id', '')::uuid;
 v_obs := btrim(coalesce(_dados->>'observacao', ''));
 IF char_length(v_obs) > 1000 THEN RAISE EXCEPTION 'Use no máximo 1000 caracteres na observação.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT l.nome INTO v_lnome FROM public.estoque_locais l WHERE l.id = v_local AND l.empresa_id = _empresa AND l.status = 'ativo';
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um local de estoque ativo.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM public.estoque_inventarios i WHERE i.local_id = v_local AND i.status = 'em_contagem') THEN
  RAISE EXCEPTION 'Já existe um inventário em contagem neste local.' USING ERRCODE = 'NX001';
 END IF;
 SELECT count(*) INTO v_qtd FROM public.produtos p LEFT JOIN public.estoque_saldos s ON s.produto_id = p.id AND s.local_id = v_local
 WHERE p.empresa_id = _empresa AND (v_cat IS NULL OR p.categoria_id = v_cat) AND (p.status = 'ativo' OR coalesce(s.quantidade, 0) <> 0);
 IF v_qtd = 0 THEN RAISE EXCEPTION 'Nenhum produto encontrado para inventariar.' USING ERRCODE = 'NX001'; END IF;
 IF v_qtd > 2000 THEN RAISE EXCEPTION 'São % produtos; selecione uma categoria para inventariar até 2000 por vez.', v_qtd USING ERRCODE = 'NX001'; END IF;
 SELECT coalesce(max(i.numero), 0) + 1 INTO v_num FROM public.estoque_inventarios i WHERE i.empresa_id = _empresa;
 INSERT INTO public.estoque_inventarios(empresa_id, numero, local_id, local_nome, observacao, quantidade_itens, iniciado_por, iniciado_por_nome)
 VALUES (_empresa, v_num, v_local, v_lnome, v_obs, v_qtd, auth.uid(), public.stock_user_name()) RETURNING id INTO v_id;
 INSERT INTO public.estoque_inventario_itens(empresa_id, inventario_id, produto_id, produto_codigo, produto_descricao, unidade, quantidade_sistema)
 SELECT _empresa, v_id, p.id, p.codigo_interno, p.descricao, coalesce(u.unidade, ''), coalesce(s.quantidade, 0)
 FROM public.produtos p LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
 LEFT JOIN public.estoque_saldos s ON s.produto_id = p.id AND s.local_id = v_local
 WHERE p.empresa_id = _empresa AND (v_cat IS NULL OR p.categoria_id = v_cat) AND (p.status = 'ativo' OR coalesce(s.quantidade, 0) <> 0);
 PERFORM public.stock_audit(_empresa, 'iniciar', 'inventario', 'estoque_inventarios', v_id, NULL, (SELECT to_jsonb(i) FROM public.estoque_inventarios i WHERE i.id = v_id));
 RETURN v_id;
END $$;

CREATE FUNCTION public.count_stock_inventory(_empresa uuid, _id uuid, _contagens jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status text; v_c jsonb; v_q numeric; v_n integer := 0; v_ok integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('inventario', 'editar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para informar contagens.' USING ERRCODE = '42501';
 END IF;
 IF _contagens IS NULL OR jsonb_typeof(_contagens) <> 'array' THEN RAISE EXCEPTION 'Contagens inválidas.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_array_length(_contagens) > 2000 THEN RAISE EXCEPTION 'Contagens inválidas.' USING ERRCODE = 'NX001'; END IF;
 SELECT i.status INTO v_status FROM public.estoque_inventarios i WHERE i.id = _id AND i.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inventário não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_status <> 'em_contagem' THEN RAISE EXCEPTION 'Este inventário não está mais em contagem.' USING ERRCODE = 'NX001'; END IF;
 FOR v_c IN SELECT e.value FROM jsonb_array_elements(_contagens) e LOOP
  v_q := NULL;
  IF coalesce(v_c->>'quantidade', '') <> '' THEN v_q := public.order_amount(v_c->>'quantidade', 3); END IF;
  UPDATE public.estoque_inventario_itens SET quantidade_contada = v_q, contado_em = CASE WHEN v_q IS NULL THEN NULL ELSE now() END, contado_por = CASE WHEN v_q IS NULL THEN NULL ELSE auth.uid() END
  WHERE id = (v_c->>'item_id')::uuid AND inventario_id = _id;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  IF v_ok = 0 THEN RAISE EXCEPTION 'Um dos produtos não pertence a este inventário.' USING ERRCODE = 'NX001'; END IF;
  v_n := v_n + 1;
 END LOOP;
 PERFORM public.stock_audit(_empresa, 'contar', 'inventario', 'estoque_inventarios', _id, NULL, jsonb_build_object('contagens', _contagens));
 RETURN v_n;
END $$;

CREATE FUNCTION public.close_stock_inventory(_empresa uuid, _id uuid, _acao text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_inv public.estoque_inventarios%ROWTYPE; v_i record; v_dif numeric; v_linhas jsonb := '[]'::jsonb; v_doc uuid; v_contados integer := 0; v_status text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _acao IS NULL OR _acao NOT IN ('aprovar','cancelar') THEN RAISE EXCEPTION 'Ação inválida.' USING ERRCODE = 'NX001'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('inventario', _acao)) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação no inventário.' USING ERRCODE = '42501';
 END IF;
 PERFORM public.stock_lock(_empresa);
 SELECT * INTO v_inv FROM public.estoque_inventarios i WHERE i.id = _id AND i.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inventário não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_inv.status <> 'em_contagem' THEN RAISE EXCEPTION 'Este inventário já foi encerrado.' USING ERRCODE = 'NX001'; END IF;
 IF _acao = 'aprovar' THEN
  FOR v_i IN SELECT i.id, i.produto_id, i.quantidade_contada, coalesce(s.quantidade, 0) AS saldo
   FROM public.estoque_inventario_itens i LEFT JOIN public.estoque_saldos s ON s.produto_id = i.produto_id AND s.local_id = v_inv.local_id
   WHERE i.inventario_id = _id AND i.quantidade_contada IS NOT NULL ORDER BY i.produto_descricao, i.id LOOP
   v_contados := v_contados + 1;
   v_dif := v_i.quantidade_contada - v_i.saldo;
   UPDATE public.estoque_inventario_itens SET quantidade_sistema = v_i.saldo, diferenca = v_dif WHERE id = v_i.id;
   IF v_dif <> 0 THEN
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object('produto_id', v_i.produto_id, 'local_id', v_inv.local_id,
     'sentido', CASE WHEN v_dif > 0 THEN 1 ELSE -1 END, 'quantidade', abs(v_dif)));
   END IF;
  END LOOP;
  IF v_contados = 0 THEN RAISE EXCEPTION 'Informe ao menos uma contagem antes de aprovar o inventário.' USING ERRCODE = 'NX001'; END IF;
  IF jsonb_array_length(v_linhas) > 0 THEN
   v_doc := public.stock_post(_empresa, 'inventario', 'inventario', _id, 'Inventário ' || v_inv.numero || ' — ' || v_inv.local_nome, 'Ajuste de inventário aprovado', v_inv.observacao, NULL, NULL, v_linhas);
  END IF;
  UPDATE public.estoque_inventarios SET status = 'aprovado', aprovado_em = now(), aprovado_por = auth.uid(), aprovado_por_nome = public.stock_user_name(), documento_id = v_doc WHERE id = _id;
  v_status := 'aprovado';
 ELSE
  UPDATE public.estoque_inventarios SET status = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid(), cancelado_por_nome = public.stock_user_name() WHERE id = _id;
  v_status := 'cancelado';
 END IF;
 PERFORM public.stock_audit(_empresa, _acao, 'inventario', 'estoque_inventarios', _id, to_jsonb(v_inv), (SELECT to_jsonb(i) FROM public.estoque_inventarios i WHERE i.id = _id));
 RETURN v_status;
END $$;

CREATE FUNCTION public.stock_inventory_detail(_empresa uuid, _id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_inv public.estoque_inventarios%ROWTYPE;
BEGIN
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('inventario', 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar inventários.' USING ERRCODE = '42501';
 END IF;
 SELECT * INTO v_inv FROM public.estoque_inventarios i WHERE i.id = _id AND i.empresa_id = _empresa;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object(
  'id', v_inv.id, 'numero', v_inv.numero, 'status', v_inv.status, 'local_nome', v_inv.local_nome, 'observacao', v_inv.observacao,
  'iniciado_em', v_inv.iniciado_em, 'iniciado_por_nome', v_inv.iniciado_por_nome, 'aprovado_em', v_inv.aprovado_em, 'aprovado_por_nome', v_inv.aprovado_por_nome,
  'cancelado_em', v_inv.cancelado_em, 'cancelado_por_nome', v_inv.cancelado_por_nome, 'documento_id', v_inv.documento_id,
  'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'produto_codigo', i.produto_codigo, 'produto_descricao', i.produto_descricao, 'unidade', i.unidade,
    'quantidade_sistema', (CASE WHEN v_inv.status = 'em_contagem' THEN coalesce(s.quantidade, 0) ELSE i.quantidade_sistema END)::text,
    'quantidade_contada', i.quantidade_contada::text, 'diferenca', i.diferenca::text) ORDER BY i.produto_descricao, i.id)
   FROM public.estoque_inventario_itens i LEFT JOIN public.estoque_saldos s ON s.produto_id = i.produto_id AND s.local_id = v_inv.local_id
   WHERE i.inventario_id = _id), '[]'::jsonb));
END $$;

CREATE FUNCTION public.stock_position(_empresa uuid, _q text, _categoria uuid, _situacao text, _local uuid, _limit integer, _offset integer)
RETURNS TABLE(produto_id uuid, codigo text, descricao text, categoria text, unidade text, quantidade text, estoque_minimo text, estoque_maximo text, custo_medio text, situacao text, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_q text := replace(replace(replace(btrim(coalesce(_q, '')), '\', '\\'), '%', '\%'), '_', '\_');
BEGIN
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('estoque-atual', 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar o estoque.' USING ERRCODE = '42501';
 END IF;
 RETURN QUERY
 WITH base AS (
  SELECT p.id AS pid, p.codigo_interno AS cod, p.descricao AS des, coalesce(c.nome, '') AS cat, coalesce(u.unidade, '') AS uni,
   CASE WHEN _local IS NULL THEN coalesce(e.quantidade, 0) ELSE coalesce(s.quantidade, 0) END AS qtd,
   p.estoque_minimo AS minimo, p.estoque_maximo AS maximo, coalesce(e.custo_medio, 0) AS custo
  FROM public.produtos p
  LEFT JOIN public.categorias c ON c.id = p.categoria_id
  LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id
  LEFT JOIN public.estoque_produtos e ON e.produto_id = p.id
  LEFT JOIN public.estoque_saldos s ON s.produto_id = p.id AND s.local_id = _local
  WHERE p.empresa_id = _empresa AND (p.status = 'ativo' OR coalesce(e.quantidade, 0) <> 0)
   AND (_categoria IS NULL OR p.categoria_id = _categoria)
   AND (v_q = '' OR p.descricao ILIKE '%' || v_q || '%' OR p.codigo_interno ILIKE '%' || v_q || '%' OR p.codigo_barras ILIKE '%' || v_q || '%')
 ), sit AS (
  SELECT b.*, CASE WHEN b.qtd <= 0 THEN 'sem_estoque' WHEN b.minimo > 0 AND b.qtd < b.minimo THEN 'estoque_baixo' ELSE 'normal' END AS sit FROM base b
 )
 SELECT x.pid, x.cod, x.des, x.cat, x.uni, x.qtd::text, x.minimo::text, x.maximo::text, x.custo::text, x.sit, count(*) OVER ()
 FROM sit x WHERE (coalesce(_situacao, 'todos') = 'todos' OR x.sit = _situacao)
 ORDER BY x.des, x.pid LIMIT least(greatest(coalesce(_limit, 10), 1), 100) OFFSET greatest(coalesce(_offset, 0), 0);
END $$;

REVOKE ALL ON FUNCTION public.stock_user_name() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_audit(uuid, text, text, text, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_lock(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_default_location(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_post(uuid, text, text, uuid, text, text, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_reverse_internal(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stock_post_order(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_user_name(), public.stock_audit(uuid, text, text, text, uuid, jsonb, jsonb), public.stock_lock(uuid), public.stock_default_location(uuid),
 public.stock_post(uuid, text, text, uuid, text, text, text, uuid, uuid, jsonb), public.stock_reverse_internal(uuid, uuid, text), public.stock_post_order(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.stock_reverse(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stock_manual(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.post_order_stock(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.order_stock_state(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_stock_location(uuid, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_stock_transfer(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.change_stock_transfer(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_stock_inventory(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.count_stock_inventory(uuid, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_stock_inventory(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stock_inventory_detail(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stock_position(uuid, text, uuid, text, uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_reverse(uuid, uuid, text), public.stock_manual(uuid, jsonb), public.post_order_stock(uuid, uuid), public.order_stock_state(uuid, uuid),
 public.save_stock_location(uuid, uuid, jsonb), public.save_stock_transfer(uuid, jsonb), public.change_stock_transfer(uuid, uuid, text),
 public.start_stock_inventory(uuid, jsonb), public.count_stock_inventory(uuid, uuid, jsonb), public.close_stock_inventory(uuid, uuid, text),
 public.stock_inventory_detail(uuid, uuid), public.stock_position(uuid, text, uuid, text, uuid, integer, integer) TO authenticated, service_role;