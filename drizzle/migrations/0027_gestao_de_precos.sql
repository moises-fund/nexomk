-- ===== Permissions =====
ALTER TABLE public.permissoes DROP CONSTRAINT permissoes_acao_check;
ALTER TABLE public.permissoes ADD CONSTRAINT permissoes_acao_check CHECK (acao IN ('visualizar','criar','editar','excluir','aprovar','cancelar','baixar','estornar','confirmar','processar','concluir','entrada','saida','ajustar','exportar',
 'inativar','duplicar','precificar','reajustar','vincular','selecionar'));
INSERT INTO public.permissoes (modulo, acao, disponivel) VALUES
 ('tabelas-precos','visualizar',true),('tabelas-precos','criar',true),('tabelas-precos','editar',true),('tabelas-precos','inativar',true),
 ('tabelas-precos','duplicar',true),('tabelas-precos','precificar',true),('tabelas-precos','reajustar',true),('tabelas-precos','vincular',true),
 ('historico-precos','visualizar',true),
 ('precos-pedidos','selecionar',true),('precos-pedidos','editar',true),('precos-pedidos','aprovar',true)
ON CONFLICT (modulo, acao) DO UPDATE SET disponivel = true;
-- Whoever manages permissions receives the whole module.
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT DISTINCT pp.perfil_id, n.id
FROM public.perfil_permissoes pp
JOIN public.permissoes o ON o.id = pp.permissao_id AND o.modulo = 'permissoes' AND o.acao = 'editar'
CROSS JOIN public.permissoes n
WHERE n.modulo IN ('tabelas-precos','historico-precos','precos-pedidos')
ON CONFLICT DO NOTHING;
-- Typing the price was part of launching an ERP order: who could do it keeps it, now as its own permission.
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT DISTINCT pp.perfil_id, n.id
FROM public.perfil_permissoes pp
JOIN public.permissoes o ON o.id = pp.permissao_id AND o.modulo = 'pedidos-saida' AND o.acao IN ('criar','editar')
JOIN public.permissoes n ON n.modulo = 'precos-pedidos' AND n.acao = 'editar'
ON CONFLICT DO NOTHING;
INSERT INTO public.usuario_permissoes (user_role_id, permissao_id, efeito)
SELECT DISTINCT up.user_role_id, n.id, 'conceder'
FROM public.usuario_permissoes up
JOIN public.permissoes o ON o.id = up.permissao_id AND o.modulo = 'pedidos-saida' AND o.acao IN ('criar','editar')
JOIN public.permissoes n ON n.modulo = 'precos-pedidos' AND n.acao = 'editar'
WHERE up.efeito = 'conceder'
ON CONFLICT DO NOTHING;
WITH novos AS (
 INSERT INTO public.perfis (empresa_id, nome, descricao)
 SELECT e.id, 'Gerente comercial', 'Gerencia tabelas de preços, vinculações e condições comerciais dos pedidos de saída.'
 FROM public.empresas e
 ON CONFLICT (empresa_id, nome) DO NOTHING
 RETURNING id)
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT n.id, p.id FROM novos n CROSS JOIN public.permissoes p
WHERE p.modulo IN ('tabelas-precos','historico-precos','precos-pedidos')
 OR (p.modulo IN ('clientes','produtos') AND p.acao = 'visualizar')
 OR (p.modulo = 'pedidos-saida' AND p.acao IN ('visualizar','criar','editar','confirmar'))
ON CONFLICT DO NOTHING;

-- ===== Company pricing rules =====
ALTER TABLE public.configuracoes_empresa
 ADD COLUMN preco_item_ausente text NOT NULL DEFAULT 'proxima' CHECK (preco_item_ausente IN ('proxima','regra')),
 ADD COLUMN preco_sem_tabela text NOT NULL DEFAULT 'cadastro' CHECK (preco_sem_tabela IN ('cadastro','bloquear')),
 ADD COLUMN preco_arredondamento numeric(6,2) NOT NULL DEFAULT 0.01 CHECK (preco_arredondamento IN (0.01, 0.05, 0.10, 0.50, 1.00)),
 ADD COLUMN preco_acima_limite text NOT NULL DEFAULT 'bloquear' CHECK (preco_acima_limite IN ('bloquear','autorizar'));

-- ===== Price tables =====
CREATE TABLE public.tabelas_precos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 codigo bigint NOT NULL CHECK (codigo > 0),
 nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 2 AND 100),
 descricao text NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 300),
 observacoes text NOT NULL DEFAULT '' CHECK (char_length(observacoes) <= 2000),
 modalidade text NOT NULL DEFAULT 'avulsa' CHECK (modalidade IN ('geral','vendedor','cliente','avulsa')),
 inicio date NOT NULL,
 fim date,
 status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa','inativa')),
 criado_por uuid,
 criado_por_nome text NOT NULL DEFAULT '',
 atualizado_por uuid,
 atualizado_por_nome text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT tabelas_precos_validade_ck CHECK (fim IS NULL OR fim >= inicio),
 UNIQUE (empresa_id, codigo),
 UNIQUE (id, empresa_id)
);
CREATE UNIQUE INDEX tabelas_precos_nome_key ON public.tabelas_precos (empresa_id, lower(btrim(nome)));
CREATE TABLE public.tabela_preco_itens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 tabela_id uuid NOT NULL,
 produto_id uuid NOT NULL,
 preco numeric(15,2) NOT NULL CHECK (preco > 0),
 quantidade_minima numeric(15,3) CHECK (quantidade_minima > 0),
 observacao text NOT NULL DEFAULT '' CHECK (char_length(observacao) <= 300),
 status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (tabela_id, produto_id),
 UNIQUE (id, empresa_id),
 FOREIGN KEY (tabela_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT,
 FOREIGN KEY (produto_id, empresa_id) REFERENCES public.produtos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX tabela_preco_itens_produto_idx ON public.tabela_preco_itens (produto_id, empresa_id);
-- Each tier starts at "a_partir" and lasts until the next one, so tiers can never overlap or leave gaps.
CREATE TABLE public.tabela_preco_faixas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 item_id uuid NOT NULL,
 a_partir numeric(15,3) NOT NULL CHECK (a_partir > 0),
 preco numeric(15,2) NOT NULL CHECK (preco > 0),
 UNIQUE (item_id, a_partir),
 FOREIGN KEY (item_id, empresa_id) REFERENCES public.tabela_preco_itens(id, empresa_id) ON DELETE CASCADE
);
CREATE TABLE public.tabela_preco_vendedores (
 empresa_id uuid NOT NULL,
 tabela_id uuid NOT NULL,
 vendedor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 criado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tabela_id, vendedor_id),
 FOREIGN KEY (tabela_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX tabela_preco_vendedores_vendedor_idx ON public.tabela_preco_vendedores (vendedor_id, empresa_id);
CREATE TABLE public.tabela_preco_clientes (
 empresa_id uuid NOT NULL,
 tabela_id uuid NOT NULL,
 cliente_id uuid NOT NULL,
 criado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tabela_id, cliente_id),
 FOREIGN KEY (tabela_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT,
 FOREIGN KEY (cliente_id, empresa_id) REFERENCES public.clientes(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX tabela_preco_clientes_cliente_idx ON public.tabela_preco_clientes (cliente_id, empresa_id);
CREATE TABLE public.tabela_preco_historico (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL,
 tabela_id uuid NOT NULL,
 tabela_nome text NOT NULL,
 operacao text NOT NULL CHECK (operacao IN ('criacao','duplicacao','nome','dados','validade','ativacao','inativacao','produto_incluido','produto_removido','preco','reajuste','item','faixas',
  'modalidade','vendedor_incluido','vendedor_removido','cliente_incluido','cliente_removido')),
 produto_id uuid,
 alvo text NOT NULL DEFAULT '',
 valor_anterior text NOT NULL DEFAULT '',
 valor_novo text NOT NULL DEFAULT '',
 justificativa text NOT NULL DEFAULT '' CHECK (char_length(justificativa) <= 500),
 user_id uuid,
 usuario_nome text NOT NULL DEFAULT '',
 ordem bigint GENERATED ALWAYS AS IDENTITY,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tabela_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX tabela_preco_historico_empresa_idx ON public.tabela_preco_historico (empresa_id, created_at DESC, ordem DESC);
CREATE INDEX tabela_preco_historico_tabela_idx ON public.tabela_preco_historico (tabela_id, created_at DESC, ordem DESC);

REVOKE ALL ON public.tabelas_precos, public.tabela_preco_itens, public.tabela_preco_faixas, public.tabela_preco_vendedores, public.tabela_preco_clientes, public.tabela_preco_historico FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tabelas_precos, public.tabela_preco_itens, public.tabela_preco_faixas, public.tabela_preco_vendedores, public.tabela_preco_clientes, public.tabela_preco_historico TO authenticated;
GRANT ALL ON public.tabelas_precos, public.tabela_preco_itens, public.tabela_preco_faixas, public.tabela_preco_vendedores, public.tabela_preco_clientes, public.tabela_preco_historico TO service_role;
ALTER TABLE public.tabelas_precos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabela_preco_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabela_preco_faixas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabela_preco_vendedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabela_preco_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabela_preco_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY tabelas_precos_read ON public.tabelas_precos FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('tabelas-precos','visualizar')));
CREATE POLICY tabela_preco_itens_read ON public.tabela_preco_itens FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('tabelas-precos','visualizar')));
CREATE POLICY tabela_preco_faixas_read ON public.tabela_preco_faixas FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('tabelas-precos','visualizar')));
CREATE POLICY tabela_preco_vendedores_read ON public.tabela_preco_vendedores FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('tabelas-precos','visualizar')));
CREATE POLICY tabela_preco_clientes_read ON public.tabela_preco_clientes FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('tabelas-precos','visualizar')));
CREATE POLICY tabela_preco_historico_read ON public.tabela_preco_historico FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies('historico-precos','visualizar')));

CREATE FUNCTION public.price_history_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 RAISE EXCEPTION 'O histórico de preços não pode ser alterado.' USING ERRCODE = 'NX001';
END $$;
CREATE TRIGGER tabela_preco_historico_guard BEFORE UPDATE OR DELETE ON public.tabela_preco_historico FOR EACH ROW EXECUTE FUNCTION public.price_history_guard();

-- ===== Commercial conditions frozen in the order =====
ALTER TABLE public.pedidos
 ADD COLUMN tabela_preco_id uuid,
 ADD COLUMN autorizacao_status text NOT NULL DEFAULT '' CHECK (autorizacao_status IN ('','pendente','autorizada')),
 ADD COLUMN autorizacao_percentual numeric(6,2),
 ADD COLUMN autorizado_por uuid,
 ADD COLUMN autorizado_por_nome text NOT NULL DEFAULT '',
 ADD COLUMN autorizado_em timestamptz,
 ADD CONSTRAINT pedidos_tabela_preco_fkey FOREIGN KEY (tabela_preco_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT;
CREATE INDEX pedidos_tabela_preco_idx ON public.pedidos (tabela_preco_id, empresa_id) WHERE tabela_preco_id IS NOT NULL;
COMMENT ON COLUMN public.pedidos.tabela_preco_id IS 'Price table picked by hand for the whole order; null means automatic selection.';
ALTER TABLE public.pedido_itens
 ADD COLUMN tabela_preco_id uuid,
 ADD COLUMN tabela_preco_nome text NOT NULL DEFAULT '',
 ADD COLUMN preco_origem text NOT NULL DEFAULT '' CHECK (preco_origem IN ('','manual','cliente','vendedor','geral','cadastro')),
 ADD COLUMN preco_tabela numeric(15,2),
 ADD COLUMN faixa_quantidade numeric(15,3),
 ADD COLUMN preco_justificativa text NOT NULL DEFAULT '' CHECK (char_length(preco_justificativa) <= 300),
 ADD COLUMN preco_alterado_por uuid,
 ADD COLUMN preco_alterado_por_nome text NOT NULL DEFAULT '',
 ADD COLUMN preco_aplicado_em timestamptz,
 ADD CONSTRAINT pedido_itens_tabela_preco_fkey FOREIGN KEY (tabela_preco_id, empresa_id) REFERENCES public.tabelas_precos(id, empresa_id) ON DELETE RESTRICT;
CREATE INDEX pedido_itens_tabela_preco_idx ON public.pedido_itens (tabela_preco_id, empresa_id) WHERE tabela_preco_id IS NOT NULL;
COMMENT ON COLUMN public.pedido_itens.preco_tabela IS 'Price the rule gave when the line was priced; preco_unitario is the price charged.';
ALTER TABLE public.pedido_historico DROP CONSTRAINT pedido_historico_evento_check;
ALTER TABLE public.pedido_historico ADD CONSTRAINT pedido_historico_evento_check CHECK (evento IN ('criacao','edicao','confirmacao','processamento','conclusao','cancelamento','reabertura','autorizacao'));

-- ===== Central price resolution =====
CREATE FUNCTION public.price_text(_valor numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE WHEN _valor IS NULL THEN '' ELSE 'R$ ' || translate(to_char(_valor, 'FM999,999,999,999,990.00'), ',.', '.,') END
$$;
CREATE FUNCTION public.price_qty(_valor numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT replace(trim_scale(_valor)::text, '.', ',')
$$;
CREATE FUNCTION public.price_date(_data date) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE WHEN _data IS NULL THEN 'sem fim' ELSE lpad(extract(day FROM _data)::text, 2, '0') || '/' || lpad(extract(month FROM _data)::text, 2, '0') || '/' || extract(year FROM _data)::text END
$$;
CREATE FUNCTION public.price_situation(_status text, _inicio date, _fim date) RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT CASE WHEN _status = 'inativa' THEN 'inativa' WHEN _inicio > public.finance_today() THEN 'agendada' WHEN _fim < public.finance_today() THEN 'vencida'
  WHEN _fim <= public.finance_today() + 15 THEN 'a_vencer' ELSE 'vigente' END
$$;
-- Tables that may price an operation, by priority: 0 picked by hand, 1 customer, 2 seller, 3 company.
CREATE FUNCTION public.price_candidates(_empresa uuid, _cliente uuid, _vendedor uuid, _data date, _tabela uuid)
RETURNS TABLE(nivel integer, tabela_id uuid, origem text, vinculado text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 WITH validas AS (
  SELECT t.id, t.modalidade FROM public.tabelas_precos t
  WHERE t.empresa_id = _empresa AND t.status = 'ativa' AND t.inicio <= _data AND (t.fim IS NULL OR t.fim >= _data)),
 carteira AS (SELECT vc.vendedor_id FROM public.vendedor_clientes vc WHERE vc.empresa_id = _empresa AND vc.cliente_id = _cliente),
 -- The seller of the operation answers for the customer when it is in his portfolio; otherwise every seller of the customer does.
 responsaveis AS (SELECT c.vendedor_id FROM carteira c WHERE c.vendedor_id = _vendedor OR NOT EXISTS (SELECT 1 FROM carteira x WHERE x.vendedor_id = _vendedor))
 SELECT 0, v.id, 'manual', '' FROM validas v WHERE v.id = _tabela
 UNION ALL
 SELECT 1, v.id, 'cliente', '' FROM validas v JOIN public.tabela_preco_clientes c ON c.tabela_id = v.id AND c.cliente_id = _cliente WHERE v.modalidade = 'cliente'
 UNION ALL
 SELECT 2, v.id, 'vendedor', string_agg(coalesce(pr.display_name, ''), ', ' ORDER BY pr.display_name)
 FROM validas v JOIN public.tabela_preco_vendedores x ON x.tabela_id = v.id JOIN responsaveis r ON r.vendedor_id = x.vendedor_id JOIN public.profiles pr ON pr.id = x.vendedor_id
 WHERE v.modalidade = 'vendedor' GROUP BY v.id
 UNION ALL
 SELECT 3, v.id, 'geral', '' FROM validas v WHERE v.modalidade = 'geral'
$$;
CREATE FUNCTION public.price_reason(_origem text, _vinculado text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE _origem WHEN 'manual' THEN 'Tabela escolhida manualmente no pedido.' WHEN 'cliente' THEN 'Tabela específica deste cliente.'
  WHEN 'vendedor' THEN 'Vendedor responsável pelo cliente: ' || _vinculado || '.' WHEN 'geral' THEN 'Tabela geral da empresa.'
  ELSE 'Nenhuma tabela vigente se aplica: vale o preço de venda do cadastro do produto.' END
$$;
CREATE FUNCTION public.price_conflict_text(_nivel integer, _nomes text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT CASE _nivel WHEN 2 THEN 'Este cliente está na carteira de vendedores com tabelas diferentes (' || _nomes || '). Vincule uma tabela específica ao cliente ou deixe-o em uma só carteira.'
  ELSE 'Há mais de uma tabela com a mesma prioridade (' || _nomes || '). Ajuste as vinculações ou a validade das tabelas.' END
$$;
-- Which table applies to the operation, before looking at any product.
CREATE FUNCTION public.price_applicable(_empresa uuid, _cliente uuid, _vendedor uuid, _data date, _tabela uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; t public.tabelas_precos%ROWTYPE; v_regra text;
BEGIN
 SELECT c.nivel, count(*) AS n, min(c.tabela_id::text)::uuid AS id, min(c.origem) AS origem, min(c.vinculado) AS vinculado, string_agg(tp.nome, ', ' ORDER BY tp.nome) AS nomes INTO r
 FROM public.price_candidates(_empresa, _cliente, _vendedor, _data, _tabela) c JOIN public.tabelas_precos tp ON tp.id = c.tabela_id
 GROUP BY c.nivel ORDER BY c.nivel LIMIT 1;
 IF NOT FOUND THEN
  SELECT c.preco_sem_tabela INTO v_regra FROM public.configuracoes_empresa c WHERE c.empresa_id = _empresa;
  RETURN jsonb_build_object('situacao', 'nenhuma', 'regra', coalesce(v_regra, 'cadastro'), 'motivo',
   CASE WHEN coalesce(v_regra, 'cadastro') = 'cadastro' THEN public.price_reason('cadastro', '') ELSE 'Nenhuma tabela vigente se aplica e a empresa não permite vender sem tabela de preços.' END);
 END IF;
 IF r.n > 1 THEN RETURN jsonb_build_object('situacao', 'conflito', 'motivo', public.price_conflict_text(r.nivel, r.nomes)); END IF;
 SELECT * INTO t FROM public.tabelas_precos x WHERE x.id = r.id;
 RETURN jsonb_build_object('situacao', 'ok', 'tabela_id', t.id, 'codigo', t.codigo, 'nome', t.nome, 'origem', r.origem, 'motivo', public.price_reason(r.origem, r.vinculado), 'inicio', t.inicio, 'fim', t.fim);
END $$;
-- Single price calculation of the whole system (ERP orders and Nexo MK Vendas). A null quantity asks for the entry price.
CREATE FUNCTION public.price_resolve(_empresa uuid, _cliente uuid, _vendedor uuid, _produto uuid, _quantidade numeric, _data date, _tabela uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; i public.tabela_preco_itens%ROWTYPE; f record; t public.tabelas_precos%ROWTYPE; v_ausente text; v_regra text; v_q numeric; v_preco numeric; v_ate numeric;
BEGIN
 SELECT c.preco_item_ausente, c.preco_sem_tabela INTO v_ausente, v_regra FROM public.configuracoes_empresa c WHERE c.empresa_id = _empresa;
 v_ausente := coalesce(v_ausente, 'proxima'); v_regra := coalesce(v_regra, 'cadastro');
 FOR r IN
  SELECT c.nivel, count(*) AS n, min(c.tabela_id::text)::uuid AS id, min(c.origem) AS origem, min(c.vinculado) AS vinculado, string_agg(tp.nome, ', ' ORDER BY tp.nome) AS nomes
  FROM public.price_candidates(_empresa, _cliente, _vendedor, _data, _tabela) c JOIN public.tabelas_precos tp ON tp.id = c.tabela_id
  GROUP BY c.nivel ORDER BY c.nivel
 LOOP
  IF r.n > 1 THEN
   RETURN jsonb_build_object('produto_id', _produto, 'situacao', 'conflito', 'preco', NULL, 'mensagem', public.price_conflict_text(r.nivel, r.nomes));
  END IF;
  SELECT * INTO i FROM public.tabela_preco_itens x WHERE x.tabela_id = r.id AND x.produto_id = _produto AND x.status = 'ativo';
  IF FOUND THEN
   SELECT * INTO t FROM public.tabelas_precos x WHERE x.id = r.id;
   v_q := coalesce(_quantidade, greatest(coalesce(i.quantidade_minima, 1), 1));
   SELECT x.a_partir, x.preco INTO f FROM public.tabela_preco_faixas x WHERE x.item_id = i.id AND x.a_partir <= v_q ORDER BY x.a_partir DESC LIMIT 1;
   v_preco := coalesce(f.preco, i.preco);
   SELECT min(x.a_partir) INTO v_ate FROM public.tabela_preco_faixas x WHERE x.item_id = i.id AND x.a_partir > v_q;
   RETURN jsonb_build_object('produto_id', _produto,
    'situacao', CASE WHEN _quantidade IS NOT NULL AND _quantidade < i.quantidade_minima THEN 'minimo' ELSE 'ok' END,
    'mensagem', CASE WHEN _quantidade IS NOT NULL AND _quantidade < i.quantidade_minima THEN 'A tabela "' || t.nome || '" exige no mínimo ' || public.price_qty(i.quantidade_minima) || ' unidades deste produto.' ELSE '' END,
    'preco', v_preco::text, 'preco_padrao', i.preco::text, 'origem', r.origem, 'motivo', public.price_reason(r.origem, r.vinculado),
    'tabela_id', t.id, 'tabela_nome', t.nome, 'inicio', t.inicio, 'fim', t.fim,
    'faixa_de', f.a_partir::text, 'faixa_proxima', v_ate::text, 'quantidade_minima', i.quantidade_minima::text,
    'faixas', (SELECT coalesce(jsonb_agg(jsonb_build_object('a_partir', x.a_partir::text, 'preco', x.preco::text) ORDER BY x.a_partir), '[]'::jsonb) FROM public.tabela_preco_faixas x WHERE x.item_id = i.id));
  END IF;
  EXIT WHEN v_ausente = 'regra';
 END LOOP;
 IF v_regra = 'bloquear' THEN
  RETURN jsonb_build_object('produto_id', _produto, 'situacao', 'sem_preco', 'preco', NULL, 'mensagem', 'Este produto não tem preço em nenhuma tabela aplicável e a empresa não permite vender sem tabela de preços.');
 END IF;
 SELECT p.preco_venda INTO v_preco FROM public.produtos p WHERE p.id = _produto AND p.empresa_id = _empresa;
 IF NOT FOUND THEN RETURN jsonb_build_object('produto_id', _produto, 'situacao', 'sem_preco', 'preco', NULL, 'mensagem', 'Produto não encontrado.'); END IF;
 RETURN jsonb_build_object('produto_id', _produto, 'situacao', 'ok', 'mensagem', '', 'preco', v_preco::text, 'preco_padrao', v_preco::text, 'origem', 'cadastro',
  'motivo', 'Produto fora das tabelas aplicáveis: vale o preço de venda do cadastro.', 'tabela_id', NULL, 'tabela_nome', '', 'faixas', '[]'::jsonb);
END $$;

-- ===== Internal helpers of the module =====
CREATE FUNCTION public.price_require(_empresa uuid, _modulo text, _acao text) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies(_modulo, _acao)) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
END $$;
CREATE FUNCTION public.price_lock(_empresa uuid) RETURNS void LANGUAGE sql SET search_path TO 'public' AS $$ SELECT pg_advisory_xact_lock(hashtextextended('precos:' || _empresa::text, 0)) $$;
CREATE FUNCTION public.price_user_name() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT coalesce((SELECT pr.display_name FROM public.profiles pr WHERE pr.id = auth.uid()), '') $$;
-- Locks the company's prices and returns the table, already checked against the company.
CREATE FUNCTION public.price_open(_empresa uuid, _id uuid) RETURNS public.tabelas_precos LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE;
BEGIN
 PERFORM public.price_lock(_empresa);
 SELECT * INTO t FROM public.tabelas_precos x WHERE x.id = _id AND x.empresa_id = _empresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tabela de preços não encontrada.' USING ERRCODE = 'NX001'; END IF;
 RETURN t;
END $$;
CREATE FUNCTION public.price_log(_tabela uuid, _operacao text, _alvo text, _antes text, _depois text, _motivo text, _produto uuid DEFAULT NULL) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 INSERT INTO public.tabela_preco_historico(empresa_id, tabela_id, tabela_nome, operacao, produto_id, alvo, valor_anterior, valor_novo, justificativa, user_id, usuario_nome)
 SELECT t.empresa_id, t.id, t.nome, _operacao, _produto, coalesce(_alvo, ''), coalesce(_antes, ''), coalesce(_depois, ''), left(btrim(coalesce(_motivo, '')), 500), auth.uid(), public.price_user_name()
 FROM public.tabelas_precos t WHERE t.id = _tabela
$$;
CREATE FUNCTION public.price_touch(_tabela uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 UPDATE public.tabelas_precos SET atualizado_por = auth.uid(), atualizado_por_nome = public.price_user_name(), updated_at = clock_timestamp() WHERE id = _tabela
$$;
CREATE FUNCTION public.price_tiers_text(_item uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT coalesce(string_agg('a partir de ' || public.price_qty(f.a_partir) || ': ' || public.price_text(f.preco), '; ' ORDER BY f.a_partir), 'sem faixas') FROM public.tabela_preco_faixas f WHERE f.item_id = _item
$$;
-- Two active tables of the same kind may never cover the same target in the same period.
CREATE FUNCTION public.price_conflict_check(_id uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE; o record;
BEGIN
 SELECT * INTO t FROM public.tabelas_precos x WHERE x.id = _id;
 IF t.status <> 'ativa' OR t.modalidade = 'avulsa' THEN RETURN; END IF;
 SELECT x.nome, x.inicio, x.fim, coalesce(pr.display_name, c.nome, '') AS alvo INTO o
 FROM public.tabelas_precos x
 LEFT JOIN public.tabela_preco_vendedores xv ON xv.tabela_id = x.id AND t.modalidade = 'vendedor' AND EXISTS (SELECT 1 FROM public.tabela_preco_vendedores m WHERE m.tabela_id = t.id AND m.vendedor_id = xv.vendedor_id)
 LEFT JOIN public.profiles pr ON pr.id = xv.vendedor_id
 LEFT JOIN public.tabela_preco_clientes xc ON xc.tabela_id = x.id AND t.modalidade = 'cliente' AND EXISTS (SELECT 1 FROM public.tabela_preco_clientes m WHERE m.tabela_id = t.id AND m.cliente_id = xc.cliente_id)
 LEFT JOIN public.clientes c ON c.id = xc.cliente_id
 WHERE x.empresa_id = t.empresa_id AND x.id <> t.id AND x.status = 'ativa' AND x.modalidade = t.modalidade
  AND daterange(x.inicio, x.fim, '[]') && daterange(t.inicio, t.fim, '[]')
  AND (t.modalidade = 'geral' OR xv.vendedor_id IS NOT NULL OR xc.cliente_id IS NOT NULL)
 ORDER BY x.codigo LIMIT 1;
 IF FOUND THEN
  RAISE EXCEPTION '%', CASE t.modalidade
   WHEN 'geral' THEN 'A tabela "' || o.nome || '" já é a tabela geral da empresa'
   WHEN 'vendedor' THEN 'O vendedor ' || o.alvo || ' já usa a tabela "' || o.nome || '"'
   ELSE 'O cliente ' || o.alvo || ' já tem a tabela específica "' || o.nome || '"' END
   || ' em um período que coincide (' || public.price_date(o.inicio) || ' a ' || public.price_date(o.fim) || '). Ajuste a validade, inative a outra tabela ou mude a vinculação.' USING ERRCODE = 'NX001';
 END IF;
END $$;
-- Replaces the targets of a table and records each difference.
CREATE FUNCTION public.price_links_apply(_empresa uuid, _id uuid, _modalidade text, _vendedores uuid[], _clientes uuid[], _motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE; r record; v_vend uuid[] := '{}'; v_cli uuid[] := '{}'; v_nomes jsonb := '{"geral":"Toda a empresa","vendedor":"Vendedores","cliente":"Clientes selecionados","avulsa":"Avulsa"}';
BEGIN
 IF _modalidade IS NULL OR _modalidade NOT IN ('geral','vendedor','cliente','avulsa') THEN RAISE EXCEPTION 'Escolha a quem a tabela se aplica.' USING ERRCODE = 'NX001'; END IF;
 SELECT * INTO t FROM public.tabelas_precos x WHERE x.id = _id;
 IF _modalidade = 'vendedor' THEN
  v_vend := ARRAY(SELECT DISTINCT unnest(coalesce(_vendedores, '{}')));
  IF cardinality(v_vend) = 0 THEN RAISE EXCEPTION 'Selecione ao menos um vendedor.' USING ERRCODE = 'NX001'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_vend) v WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r2 WHERE r2.user_id = v AND r2.empresa_id = _empresa)) THEN RAISE EXCEPTION 'Selecione vendedores desta empresa.' USING ERRCODE = 'NX001'; END IF;
 ELSIF _modalidade = 'cliente' THEN
  v_cli := ARRAY(SELECT DISTINCT unnest(coalesce(_clientes, '{}')));
  IF cardinality(v_cli) = 0 THEN RAISE EXCEPTION 'Selecione ao menos um cliente.' USING ERRCODE = 'NX001'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_cli) v WHERE NOT EXISTS (SELECT 1 FROM public.clientes c WHERE c.id = v AND c.empresa_id = _empresa)) THEN RAISE EXCEPTION 'Selecione clientes desta empresa.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 IF t.modalidade <> _modalidade THEN
  UPDATE public.tabelas_precos SET modalidade = _modalidade WHERE id = _id;
  PERFORM public.price_log(_id, 'modalidade', '', v_nomes ->> t.modalidade, v_nomes ->> _modalidade, _motivo);
 END IF;
 FOR r IN DELETE FROM public.tabela_preco_vendedores x WHERE x.tabela_id = _id AND NOT (x.vendedor_id = ANY (v_vend)) RETURNING x.vendedor_id LOOP
  PERFORM public.price_log(_id, 'vendedor_removido', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = r.vendedor_id), '', '', _motivo);
 END LOOP;
 FOR r IN INSERT INTO public.tabela_preco_vendedores(empresa_id, tabela_id, vendedor_id, criado_por) SELECT _empresa, _id, v, auth.uid() FROM unnest(v_vend) v ON CONFLICT DO NOTHING RETURNING vendedor_id LOOP
  PERFORM public.price_log(_id, 'vendedor_incluido', (SELECT pr.display_name FROM public.profiles pr WHERE pr.id = r.vendedor_id), '', '', _motivo);
 END LOOP;
 FOR r IN DELETE FROM public.tabela_preco_clientes x WHERE x.tabela_id = _id AND NOT (x.cliente_id = ANY (v_cli)) RETURNING x.cliente_id LOOP
  PERFORM public.price_log(_id, 'cliente_removido', (SELECT c.nome FROM public.clientes c WHERE c.id = r.cliente_id), '', '', _motivo);
 END LOOP;
 FOR r IN INSERT INTO public.tabela_preco_clientes(empresa_id, tabela_id, cliente_id, criado_por) SELECT _empresa, _id, v, auth.uid() FROM unnest(v_cli) v ON CONFLICT DO NOTHING RETURNING cliente_id LOOP
  PERFORM public.price_log(_id, 'cliente_incluido', (SELECT c.nome FROM public.clientes c WHERE c.id = r.cliente_id), '', '', _motivo);
 END LOOP;
 PERFORM public.price_conflict_check(_id);
END $$;

-- ===== Table management =====
CREATE FUNCTION public.price_table_save(_empresa uuid, _id uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE; v_id uuid := _id; v_nome text := btrim(coalesce(_dados->>'nome', '')); v_desc text := btrim(coalesce(_dados->>'descricao', '')); v_obs text := btrim(coalesce(_dados->>'observacoes', ''));
 v_ini date; v_fim date; v_mod text := coalesce(nullif(_dados->>'modalidade', ''), 'avulsa'); v_motivo text := _dados->>'motivo';
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 PERFORM public.price_require(_empresa, 'tabelas-precos', CASE WHEN _id IS NULL THEN 'criar' ELSE 'editar' END);
 IF char_length(v_nome) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Informe o nome da tabela (de 2 a 100 caracteres).' USING ERRCODE = 'NX001'; END IF;
 v_ini := nullif(_dados->>'inicio', '')::date; v_fim := nullif(_dados->>'fim', '')::date;
 IF v_ini IS NULL THEN RAISE EXCEPTION 'Informe o início da validade.' USING ERRCODE = 'NX001'; END IF;
 IF v_fim < v_ini THEN RAISE EXCEPTION 'O fim da validade não pode ser anterior ao início.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.price_lock(_empresa);
 IF EXISTS (SELECT 1 FROM public.tabelas_precos x WHERE x.empresa_id = _empresa AND x.id IS DISTINCT FROM _id AND lower(btrim(x.nome)) = lower(v_nome)) THEN RAISE EXCEPTION 'Já existe uma tabela com este nome.' USING ERRCODE = 'NX001'; END IF;
 IF _id IS NULL THEN
  IF v_mod <> 'avulsa' THEN PERFORM public.price_require(_empresa, 'tabelas-precos', 'vincular'); END IF;
  INSERT INTO public.tabelas_precos(empresa_id, codigo, nome, descricao, observacoes, inicio, fim, criado_por, criado_por_nome, atualizado_por, atualizado_por_nome)
  VALUES (_empresa, (SELECT coalesce(max(x.codigo), 0) + 1 FROM public.tabelas_precos x WHERE x.empresa_id = _empresa), v_nome, v_desc, v_obs, v_ini, v_fim, auth.uid(), public.price_user_name(), auth.uid(), public.price_user_name())
  RETURNING id INTO v_id;
  PERFORM public.price_log(v_id, 'criacao', '', '', 'Validade: ' || public.price_date(v_ini) || ' a ' || public.price_date(v_fim), v_motivo);
  IF v_mod <> 'avulsa' THEN
   PERFORM public.price_links_apply(_empresa, v_id, v_mod, ARRAY(SELECT jsonb_array_elements_text(coalesce(_dados->'vendedores', '[]'::jsonb))::uuid), ARRAY(SELECT jsonb_array_elements_text(coalesce(_dados->'clientes', '[]'::jsonb))::uuid), v_motivo);
  END IF;
 ELSE
  t := public.price_open(_empresa, _id);
  UPDATE public.tabelas_precos SET nome = v_nome, descricao = v_desc, observacoes = v_obs, inicio = v_ini, fim = v_fim WHERE id = _id;
  IF t.nome <> v_nome THEN PERFORM public.price_log(_id, 'nome', '', t.nome, v_nome, v_motivo); END IF;
  IF t.descricao <> v_desc THEN PERFORM public.price_log(_id, 'dados', 'Descrição', t.descricao, v_desc, v_motivo); END IF;
  IF t.observacoes <> v_obs THEN PERFORM public.price_log(_id, 'dados', 'Observações', t.observacoes, v_obs, v_motivo); END IF;
  IF t.inicio <> v_ini OR t.fim IS DISTINCT FROM v_fim THEN
   PERFORM public.price_log(_id, 'validade', '', public.price_date(t.inicio) || ' a ' || public.price_date(t.fim), public.price_date(v_ini) || ' a ' || public.price_date(v_fim), v_motivo);
   PERFORM public.price_conflict_check(_id);
  END IF;
  PERFORM public.price_touch(_id);
 END IF;
 RETURN v_id;
END $$;
CREATE FUNCTION public.price_table_status(_empresa uuid, _id uuid, _status text, _motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'inativar');
 IF _status IS NULL OR _status NOT IN ('ativa','inativa') THEN RAISE EXCEPTION 'Situação inválida.' USING ERRCODE = 'NX001'; END IF;
 IF _status = 'inativa' AND char_length(btrim(coalesce(_motivo, ''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Informe a justificativa (de 5 a 500 caracteres).' USING ERRCODE = 'NX001'; END IF;
 t := public.price_open(_empresa, _id);
 IF t.status = _status THEN RETURN; END IF;
 UPDATE public.tabelas_precos SET status = _status WHERE id = _id;
 PERFORM public.price_conflict_check(_id);
 PERFORM public.price_log(_id, CASE WHEN _status = 'ativa' THEN 'ativacao' ELSE 'inativacao' END, '', CASE WHEN t.status = 'ativa' THEN 'Ativa' ELSE 'Inativa' END, CASE WHEN _status = 'ativa' THEN 'Ativa' ELSE 'Inativa' END, _motivo);
 PERFORM public.price_touch(_id);
END $$;
CREATE FUNCTION public.price_table_links(_empresa uuid, _id uuid, _modalidade text, _vendedores uuid[], _clientes uuid[], _motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'vincular');
 PERFORM public.price_open(_empresa, _id);
 PERFORM public.price_links_apply(_empresa, _id, _modalidade, _vendedores, _clientes, _motivo);
 PERFORM public.price_touch(_id);
END $$;
-- Copies prices (and tiers) between tables; existing products are only replaced when asked.
CREATE FUNCTION public.price_copy_items(_empresa uuid, _de uuid, _para uuid, _faixas boolean, _substituir boolean, _motivo text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; v_item uuid; v_antes numeric; v_faixas text; v_n integer := 0;
BEGIN
 FOR r IN SELECT i.*, p.codigo_interno || ' — ' || p.descricao AS alvo FROM public.tabela_preco_itens i JOIN public.produtos p ON p.id = i.produto_id WHERE i.tabela_id = _de ORDER BY p.descricao LOOP
  SELECT x.id, x.preco INTO v_item, v_antes FROM public.tabela_preco_itens x WHERE x.tabela_id = _para AND x.produto_id = r.produto_id;
  IF FOUND THEN
   CONTINUE WHEN NOT _substituir;
   v_faixas := public.price_tiers_text(v_item);
   UPDATE public.tabela_preco_itens SET preco = r.preco, quantidade_minima = r.quantidade_minima, updated_at = now() WHERE id = v_item;
   IF v_antes <> r.preco THEN PERFORM public.price_log(_para, 'preco', r.alvo, public.price_text(v_antes), public.price_text(r.preco), _motivo, r.produto_id); END IF;
  ELSE
   v_faixas := 'sem faixas';
   INSERT INTO public.tabela_preco_itens(empresa_id, tabela_id, produto_id, preco, quantidade_minima, observacao, status) VALUES (_empresa, _para, r.produto_id, r.preco, r.quantidade_minima, r.observacao, r.status) RETURNING id INTO v_item;
   PERFORM public.price_log(_para, 'produto_incluido', r.alvo, '', public.price_text(r.preco), _motivo, r.produto_id);
  END IF;
  IF _faixas THEN
   DELETE FROM public.tabela_preco_faixas f WHERE f.item_id = v_item;
   INSERT INTO public.tabela_preco_faixas(empresa_id, item_id, a_partir, preco) SELECT _empresa, v_item, f.a_partir, f.preco FROM public.tabela_preco_faixas f WHERE f.item_id = r.id;
   IF public.price_tiers_text(v_item) <> v_faixas THEN PERFORM public.price_log(_para, 'faixas', r.alvo, v_faixas, public.price_tiers_text(v_item), _motivo, r.produto_id); END IF;
  END IF;
  v_n := v_n + 1;
 END LOOP;
 RETURN v_n;
END $$;
-- The copy starts without links, so it never competes with the original.
CREATE FUNCTION public.price_table_duplicate(_empresa uuid, _id uuid, _dados jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE; v_id uuid; v_nome text := btrim(coalesce(_dados->>'nome', '')); v_ini date := nullif(_dados->>'inicio', '')::date; v_fim date := nullif(_dados->>'fim', '')::date;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'duplicar');
 t := public.price_open(_empresa, _id);
 IF char_length(v_nome) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Informe o nome da nova tabela (de 2 a 100 caracteres).' USING ERRCODE = 'NX001'; END IF;
 IF v_ini IS NULL THEN RAISE EXCEPTION 'Informe o início da validade.' USING ERRCODE = 'NX001'; END IF;
 IF v_fim < v_ini THEN RAISE EXCEPTION 'O fim da validade não pode ser anterior ao início.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM public.tabelas_precos x WHERE x.empresa_id = _empresa AND lower(btrim(x.nome)) = lower(v_nome)) THEN RAISE EXCEPTION 'Já existe uma tabela com este nome.' USING ERRCODE = 'NX001'; END IF;
 INSERT INTO public.tabelas_precos(empresa_id, codigo, nome, descricao, observacoes, inicio, fim, criado_por, criado_por_nome, atualizado_por, atualizado_por_nome)
 VALUES (_empresa, (SELECT max(x.codigo) + 1 FROM public.tabelas_precos x WHERE x.empresa_id = _empresa), v_nome, t.descricao, t.observacoes, v_ini, v_fim, auth.uid(), public.price_user_name(), auth.uid(), public.price_user_name())
 RETURNING id INTO v_id;
 PERFORM public.price_log(v_id, 'duplicacao', 'Tabela ' || t.codigo || ' — ' || t.nome, '', 'Validade: ' || public.price_date(v_ini) || ' a ' || public.price_date(v_fim), '');
 IF coalesce((_dados->>'produtos')::boolean, true) THEN PERFORM public.price_copy_items(_empresa, _id, v_id, coalesce((_dados->>'faixas')::boolean, true), false, 'Copiado da tabela ' || t.nome); END IF;
 RETURN v_id;
END $$;

-- ===== Products of a table =====
CREATE FUNCTION public.price_items_save(_empresa uuid, _tabela uuid, _itens jsonb, _motivo text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e jsonb; f jsonb; p record; i public.tabela_preco_itens%ROWTYPE; v_id uuid; v_preco numeric; v_min numeric; v_obs text; v_st text; v_novo boolean; v_faixas text; v_n integer := 0; v_de numeric; v_antes text; v_depois text;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'precificar');
 IF jsonb_typeof(_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(_itens) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Informe de 1 a 2.000 produtos por vez.' USING ERRCODE = 'NX001'; END IF;
 PERFORM public.price_open(_empresa, _tabela);
 FOR e IN SELECT x.value FROM jsonb_array_elements(_itens) x LOOP
  SELECT x.id, x.codigo_interno || ' — ' || x.descricao AS alvo INTO p FROM public.produtos x WHERE x.id = (e->>'produto_id')::uuid AND x.empresa_id = _empresa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um produto válido.' USING ERRCODE = 'NX001'; END IF;
  v_preco := public.order_amount(e->>'preco', 2);
  IF v_preco <= 0 THEN RAISE EXCEPTION 'Informe um preço maior que zero para "%".', p.alvo USING ERRCODE = 'NX001'; END IF;
  SELECT * INTO i FROM public.tabela_preco_itens x WHERE x.tabela_id = _tabela AND x.produto_id = p.id;
  v_novo := NOT FOUND;
  -- Keys left out keep what the product already has.
  v_min := CASE WHEN e ? 'quantidade_minima' THEN CASE WHEN coalesce(e->>'quantidade_minima', '') = '' THEN NULL ELSE nullif(public.order_amount(e->>'quantidade_minima', 3), 0) END ELSE i.quantidade_minima END;
  v_obs := CASE WHEN e ? 'observacao' THEN btrim(coalesce(e->>'observacao', '')) ELSE coalesce(i.observacao, '') END;
  v_st := CASE WHEN e ? 'status' THEN e->>'status' ELSE coalesce(i.status, 'ativo') END;
  IF char_length(v_obs) > 300 THEN RAISE EXCEPTION 'Use no máximo 300 caracteres na observação.' USING ERRCODE = 'NX001'; END IF;
  IF v_st IS NULL OR v_st NOT IN ('ativo','inativo') THEN RAISE EXCEPTION 'Situação do item inválida.' USING ERRCODE = 'NX001'; END IF;
  IF v_novo THEN
   INSERT INTO public.tabela_preco_itens(empresa_id, tabela_id, produto_id, preco, quantidade_minima, observacao, status) VALUES (_empresa, _tabela, p.id, v_preco, v_min, v_obs, v_st) RETURNING id INTO v_id;
   PERFORM public.price_log(_tabela, 'produto_incluido', p.alvo, '', public.price_text(v_preco), _motivo, p.id);
  ELSE
   v_id := i.id;
   IF i.preco <> v_preco OR i.quantidade_minima IS DISTINCT FROM v_min OR i.observacao <> v_obs OR i.status <> v_st THEN
    UPDATE public.tabela_preco_itens SET preco = v_preco, quantidade_minima = v_min, observacao = v_obs, status = v_st, updated_at = now() WHERE id = v_id;
   END IF;
   IF i.preco <> v_preco THEN PERFORM public.price_log(_tabela, 'preco', p.alvo, public.price_text(i.preco), public.price_text(v_preco), _motivo, p.id); END IF;
   v_antes := concat_ws(' · ', CASE WHEN i.quantidade_minima IS DISTINCT FROM v_min THEN 'Mínimo: ' || coalesce(public.price_qty(i.quantidade_minima), 'não definido') END, CASE WHEN i.status <> v_st THEN 'Situação: ' || i.status END, CASE WHEN i.observacao <> v_obs THEN 'Observação: ' || coalesce(nullif(i.observacao, ''), '—') END);
   v_depois := concat_ws(' · ', CASE WHEN i.quantidade_minima IS DISTINCT FROM v_min THEN 'Mínimo: ' || coalesce(public.price_qty(v_min), 'não definido') END, CASE WHEN i.status <> v_st THEN 'Situação: ' || v_st END, CASE WHEN i.observacao <> v_obs THEN 'Observação: ' || coalesce(nullif(v_obs, ''), '—') END);
   IF v_antes <> '' THEN PERFORM public.price_log(_tabela, 'item', p.alvo, v_antes, v_depois, _motivo, p.id); END IF;
  END IF;
  IF jsonb_typeof(e->'faixas') = 'array' THEN
   IF jsonb_array_length(e->'faixas') > 20 THEN RAISE EXCEPTION 'Use no máximo 20 faixas por produto.' USING ERRCODE = 'NX001'; END IF;
   v_faixas := public.price_tiers_text(v_id);
   DELETE FROM public.tabela_preco_faixas x WHERE x.item_id = v_id;
   FOR f IN SELECT x.value FROM jsonb_array_elements(e->'faixas') x LOOP
    v_de := public.order_amount(f->>'a_partir', 3);
    IF v_de <= 0 OR public.order_amount(f->>'preco', 2) <= 0 THEN RAISE EXCEPTION 'As faixas de "%" precisam de quantidade e preço maiores que zero.', p.alvo USING ERRCODE = 'NX001'; END IF;
    BEGIN
     INSERT INTO public.tabela_preco_faixas(empresa_id, item_id, a_partir, preco) VALUES (_empresa, v_id, v_de, public.order_amount(f->>'preco', 2));
    EXCEPTION WHEN unique_violation THEN
     RAISE EXCEPTION 'Há faixas sobrepostas em "%": duas começam em % unidades.', p.alvo, public.price_qty(v_de) USING ERRCODE = 'NX001';
    END;
   END LOOP;
   IF public.price_tiers_text(v_id) <> v_faixas THEN PERFORM public.price_log(_tabela, 'faixas', p.alvo, v_faixas, public.price_tiers_text(v_id), _motivo, p.id); END IF;
  END IF;
  v_n := v_n + 1;
 END LOOP;
 PERFORM public.price_touch(_tabela);
 RETURN v_n;
END $$;
CREATE FUNCTION public.price_items_remove(_empresa uuid, _tabela uuid, _produtos uuid[], _motivo text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; v_n integer := 0;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'precificar');
 PERFORM public.price_open(_empresa, _tabela);
 FOR r IN DELETE FROM public.tabela_preco_itens i USING public.produtos p WHERE i.tabela_id = _tabela AND i.produto_id = ANY (_produtos) AND p.id = i.produto_id RETURNING i.produto_id, i.preco, p.codigo_interno || ' — ' || p.descricao AS alvo LOOP
  PERFORM public.price_log(_tabela, 'produto_removido', r.alvo, public.price_text(r.preco), '', _motivo, r.produto_id);
  v_n := v_n + 1;
 END LOOP;
 PERFORM public.price_touch(_tabela);
 RETURN v_n;
END $$;
CREATE FUNCTION public.price_items_copy(_empresa uuid, _tabela uuid, _origem uuid, _substituir boolean) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_nome text; v_n integer;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'precificar');
 PERFORM public.price_open(_empresa, _tabela);
 SELECT x.nome INTO v_nome FROM public.tabelas_precos x WHERE x.id = _origem AND x.empresa_id = _empresa AND x.id <> _tabela;
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione a tabela de origem.' USING ERRCODE = 'NX001'; END IF;
 v_n := public.price_copy_items(_empresa, _origem, _tabela, true, coalesce(_substituir, false), 'Copiado da tabela ' || v_nome);
 PERFORM public.price_touch(_tabela);
 RETURN v_n;
END $$;
CREATE FUNCTION public.price_adjusted(_preco numeric, _percentual numeric, _passo numeric) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT round(round(round(_preco * (100 + _percentual) / 100, 2) / _passo) * _passo, 2)
$$;
-- Preview and apply are the same calculation; "versao" refuses to apply over a table changed after the preview.
CREATE FUNCTION public.price_items_adjust(_empresa uuid, _tabela uuid, _dados jsonb, _aplicar boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.tabelas_precos%ROWTYPE; v_pct numeric; v_passo numeric; v_faixas boolean := coalesce((_dados->>'faixas')::boolean, true); v_prod uuid[]; v_motivo text := btrim(coalesce(_dados->>'motivo', '')); r record; v_antes text; v_n integer := 0; v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'reajustar');
 IF coalesce(_dados->>'percentual', '') !~ '^-?[0-9]{1,4}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Informe o percentual do reajuste.' USING ERRCODE = 'NX001'; END IF;
 v_pct := (_dados->>'percentual')::numeric;
 IF v_pct = 0 OR v_pct <= -100 OR v_pct > 1000 THEN RAISE EXCEPTION 'O percentual deve ser diferente de zero, acima de -100%% e até 1.000%%.' USING ERRCODE = 'NX001'; END IF;
 v_passo := coalesce(nullif(_dados->>'passo', ''), '0.01')::numeric;
 IF v_passo NOT IN (0.01, 0.05, 0.10, 0.50, 1.00) THEN RAISE EXCEPTION 'Arredondamento inválido.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_typeof(_dados->'produtos') = 'array' THEN
  v_prod := ARRAY(SELECT jsonb_array_elements_text(_dados->'produtos')::uuid);
  IF cardinality(v_prod) = 0 THEN RAISE EXCEPTION 'Selecione ao menos um produto.' USING ERRCODE = 'NX001'; END IF;
 END IF;
 t := public.price_open(_empresa, _tabela);
 IF NOT EXISTS (SELECT 1 FROM public.tabela_preco_itens i WHERE i.tabela_id = _tabela AND (v_prod IS NULL OR i.produto_id = ANY (v_prod))) THEN RAISE EXCEPTION 'A tabela não tem produtos para reajustar.' USING ERRCODE = 'NX001'; END IF;
 IF EXISTS (SELECT 1 FROM public.tabela_preco_itens i LEFT JOIN public.tabela_preco_faixas f ON f.item_id = i.id AND v_faixas WHERE i.tabela_id = _tabela AND (v_prod IS NULL OR i.produto_id = ANY (v_prod))
  AND (public.price_adjusted(i.preco, v_pct, v_passo) <= 0 OR public.price_adjusted(f.preco, v_pct, v_passo) <= 0)) THEN
  RAISE EXCEPTION 'Com este percentual e arredondamento algum preço ficaria zerado.' USING ERRCODE = 'NX001';
 END IF;
 IF NOT coalesce(_aplicar, false) THEN
  SELECT jsonb_build_object('versao', t.updated_at::text, 'total', count(*), 'itens', coalesce(jsonb_agg(jsonb_build_object('produto_id', x.produto_id, 'produto', x.alvo, 'atual', x.preco::text, 'novo', x.novo::text, 'faixas', x.faixas) ORDER BY x.alvo) FILTER (WHERE x.n <= 300), '[]'::jsonb)) INTO v_res
  FROM (SELECT i.produto_id, p.descricao || ' (' || p.codigo_interno || ')' AS alvo, i.preco, public.price_adjusted(i.preco, v_pct, v_passo) AS novo, row_number() OVER (ORDER BY p.descricao, p.id) AS n,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('a_partir', f.a_partir::text, 'atual', f.preco::text, 'novo', CASE WHEN v_faixas THEN public.price_adjusted(f.preco, v_pct, v_passo) ELSE f.preco END::text) ORDER BY f.a_partir), '[]'::jsonb) FROM public.tabela_preco_faixas f WHERE f.item_id = i.id) AS faixas
   FROM public.tabela_preco_itens i JOIN public.produtos p ON p.id = i.produto_id WHERE i.tabela_id = _tabela AND (v_prod IS NULL OR i.produto_id = ANY (v_prod))) x;
  RETURN v_res;
 END IF;
 IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Informe a justificativa do reajuste (de 5 a 500 caracteres).' USING ERRCODE = 'NX001'; END IF;
 IF (_dados->>'versao') IS DISTINCT FROM t.updated_at::text THEN RAISE EXCEPTION 'A tabela foi alterada depois da prévia. Gere a prévia novamente.' USING ERRCODE = 'NX001'; END IF;
 v_motivo := 'Reajuste de ' || replace(trim_scale(v_pct)::text, '.', ',') || '%: ' || left(v_motivo, 450);
 FOR r IN SELECT i.id, i.produto_id, i.preco, public.price_adjusted(i.preco, v_pct, v_passo) AS novo, p.codigo_interno || ' — ' || p.descricao AS alvo
  FROM public.tabela_preco_itens i JOIN public.produtos p ON p.id = i.produto_id WHERE i.tabela_id = _tabela AND (v_prod IS NULL OR i.produto_id = ANY (v_prod)) ORDER BY p.descricao LOOP
  UPDATE public.tabela_preco_itens SET preco = r.novo, updated_at = now() WHERE id = r.id;
  PERFORM public.price_log(_tabela, 'reajuste', r.alvo, public.price_text(r.preco), public.price_text(r.novo), v_motivo, r.produto_id);
  IF v_faixas AND EXISTS (SELECT 1 FROM public.tabela_preco_faixas f WHERE f.item_id = r.id) THEN
   v_antes := public.price_tiers_text(r.id);
   UPDATE public.tabela_preco_faixas f SET preco = public.price_adjusted(f.preco, v_pct, v_passo) WHERE f.item_id = r.id;
   PERFORM public.price_log(_tabela, 'faixas', r.alvo, v_antes, public.price_tiers_text(r.id), v_motivo, r.produto_id);
  END IF;
  v_n := v_n + 1;
 END LOOP;
 PERFORM public.price_touch(_tabela);
 RETURN jsonb_build_object('total', v_n);
END $$;

-- ===== Readers of the pricing screens =====
CREATE FUNCTION public.price_tables(_empresa uuid, _f jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_f->>'q', '')); v_like text := public.sales_like(_f->>'q'); v_sit text := coalesce(_f->>'situacao', ''); v_mod text := coalesce(_f->>'modalidade', ''); v_ord text := coalesce(nullif(_f->>'ordem', ''), 'codigo');
 v_desc boolean := coalesce((_f->>'desc')::boolean, false); v_lim integer := least(greatest(coalesce((_f->>'limite')::integer, 10), 1), 200); v_pag integer := greatest(coalesce((_f->>'pagina')::integer, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 IF v_ord NOT IN ('codigo','nome','modalidade','produtos','inicio','fim') THEN RAISE EXCEPTION 'Ordenação inválida.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (
  SELECT t.id, t.codigo, t.nome, t.descricao, t.modalidade, t.inicio, t.fim, t.status, public.price_situation(t.status, t.inicio, t.fim) AS situacao,
   (SELECT count(*) FROM public.tabela_preco_itens i WHERE i.tabela_id = t.id) AS produtos,
   (SELECT count(*) FROM public.tabela_preco_vendedores v WHERE v.tabela_id = t.id) AS vendedores,
   (SELECT count(*) FROM public.tabela_preco_clientes c WHERE c.tabela_id = t.id) AS clientes
  FROM public.tabelas_precos t WHERE t.empresa_id = _empresa AND (v_mod = '' OR t.modalidade = v_mod)
   AND (v_q = '' OR t.nome ILIKE v_like OR t.descricao ILIKE v_like OR t.codigo::text = v_q)),
 filtrada AS (SELECT * FROM base b WHERE v_sit = '' OR b.situacao = v_sit OR (v_sit = 'ativa' AND b.situacao IN ('vigente','a_vencer'))),
 pagina AS (SELECT f.*, row_number() OVER (ORDER BY
   CASE WHEN v_desc THEN NULL ELSE CASE v_ord WHEN 'nome' THEN lower(f.nome) WHEN 'modalidade' THEN f.modalidade WHEN 'inicio' THEN f.inicio::text WHEN 'fim' THEN coalesce(f.fim::text, '9999') END END ASC,
   CASE WHEN v_desc THEN CASE v_ord WHEN 'nome' THEN lower(f.nome) WHEN 'modalidade' THEN f.modalidade WHEN 'inicio' THEN f.inicio::text WHEN 'fim' THEN coalesce(f.fim::text, '9999') END END DESC,
   CASE WHEN v_ord = 'produtos' THEN CASE WHEN v_desc THEN -f.produtos ELSE f.produtos END END,
   CASE WHEN v_desc AND v_ord = 'codigo' THEN -f.codigo ELSE f.codigo END) AS n FROM filtrada f)
 SELECT jsonb_build_object('total', (SELECT count(*) FROM filtrada),
  'resumo', (SELECT coalesce(jsonb_object_agg(s.situacao, s.n), '{}'::jsonb) FROM (SELECT b.situacao, count(*) AS n FROM base b GROUP BY b.situacao) s),
  'itens', (SELECT coalesce(jsonb_agg(to_jsonb(p) - 'n' ORDER BY p.n), '[]'::jsonb) FROM pagina p WHERE p.n > (v_pag - 1) * v_lim AND p.n <= v_pag * v_lim)) INTO v_res;
 RETURN v_res;
END $$;
CREATE FUNCTION public.price_table(_empresa uuid, _id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 SELECT to_jsonb(t) - 'empresa_id' || jsonb_build_object('situacao', public.price_situation(t.status, t.inicio, t.fim),
  'produtos', (SELECT count(*) FROM public.tabela_preco_itens i WHERE i.tabela_id = t.id),
  'vendedores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'nome', pr.display_name, 'clientes', (SELECT count(*) FROM public.vendedor_clientes vc WHERE vc.empresa_id = t.empresa_id AND vc.vendedor_id = pr.id)) ORDER BY pr.display_name), '[]'::jsonb)
   FROM public.tabela_preco_vendedores v JOIN public.profiles pr ON pr.id = v.vendedor_id WHERE v.tabela_id = t.id),
  'clientes', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'documento', c.cpf_cnpj) ORDER BY c.nome), '[]'::jsonb) FROM public.tabela_preco_clientes x JOIN public.clientes c ON c.id = x.cliente_id WHERE x.tabela_id = t.id))
 INTO v_res FROM public.tabelas_precos t WHERE t.id = _id AND t.empresa_id = _empresa;
 IF v_res IS NULL THEN RAISE EXCEPTION 'Tabela de preços não encontrada.' USING ERRCODE = 'NX001'; END IF;
 RETURN v_res;
END $$;
CREATE FUNCTION public.price_table_items(_empresa uuid, _id uuid, _f jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_f->>'q', '')); v_like text := public.sales_like(_f->>'q'); v_st text := coalesce(_f->>'status', ''); v_ord text := coalesce(nullif(_f->>'ordem', ''), 'descricao'); v_pag integer := greatest(coalesce((_f->>'pagina')::integer, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (
  SELECT i.id, i.produto_id, p.codigo_interno AS codigo, p.descricao, coalesce(u.unidade, '') AS unidade, p.status AS produto_status, i.preco, p.preco_venda, i.quantidade_minima, i.observacao, i.status
  FROM public.tabela_preco_itens i JOIN public.produtos p ON p.id = i.produto_id LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id
  WHERE i.tabela_id = _id AND i.empresa_id = _empresa AND (v_st = '' OR i.status = v_st) AND (v_q = '' OR p.descricao ILIKE v_like OR p.codigo_interno ILIKE v_like OR p.codigo_barras ILIKE v_like)),
 pagina AS (SELECT b.*, row_number() OVER (ORDER BY CASE WHEN v_ord = 'codigo' THEN b.codigo END, CASE WHEN v_ord = 'preco' THEN b.preco END, CASE WHEN v_ord = 'preco_desc' THEN b.preco END DESC, b.descricao, b.id) AS n FROM base b)
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'produto_id', p.produto_id, 'codigo', p.codigo, 'descricao', p.descricao, 'unidade', p.unidade, 'produto_status', p.produto_status,
   'preco', p.preco::text, 'preco_venda', p.preco_venda::text, 'quantidade_minima', p.quantidade_minima::text, 'observacao', p.observacao, 'status', p.status,
   'faixas', (SELECT coalesce(jsonb_agg(jsonb_build_object('a_partir', f.a_partir::text, 'preco', f.preco::text) ORDER BY f.a_partir), '[]'::jsonb) FROM public.tabela_preco_faixas f WHERE f.item_id = p.id)) ORDER BY p.n), '[]'::jsonb)
  FROM pagina p WHERE p.n > (v_pag - 1) * 25 AND p.n <= v_pag * 25)) INTO v_res;
 RETURN v_res;
END $$;
-- Products to include in a table: searched by text, or matched by exact code for a file import.
CREATE FUNCTION public.price_products(_empresa uuid, _tabela uuid, _q text, _codigos text[], _pagina integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_pag integer := greatest(coalesce(_pagina, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'precificar');
 IF length(v_q) > 100 OR cardinality(_codigos) > 2000 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (
  SELECT p.id, p.codigo_interno AS codigo, p.descricao, coalesce(u.unidade, '') AS unidade, p.preco_venda::text AS preco_venda, i.preco::text AS preco_atual
  FROM public.produtos p LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id LEFT JOIN public.tabela_preco_itens i ON i.tabela_id = _tabela AND i.produto_id = p.id
  WHERE p.empresa_id = _empresa AND CASE WHEN _codigos IS NOT NULL THEN lower(btrim(p.codigo_interno)) = ANY (_codigos)
   ELSE p.status = 'ativo' AND i.id IS NULL AND (v_q = '' OR p.descricao ILIKE v_like OR p.codigo_interno ILIKE v_like OR p.codigo_barras ILIKE v_like) END)
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.descricao, t.id), '[]'::jsonb)
  FROM (SELECT * FROM base ORDER BY descricao, id LIMIT CASE WHEN _codigos IS NULL THEN 20 ELSE 2000 END OFFSET CASE WHEN _codigos IS NULL THEN (v_pag - 1) * 20 ELSE 0 END) t)) INTO v_res;
 RETURN v_res;
END $$;
-- People who can be the seller of a customer: they use Nexo MK Vendas or already have a portfolio.
CREATE FUNCTION public.price_sellers(_empresa uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'clientes', x.clientes) ORDER BY x.nome), '[]'::jsonb) FROM (
  SELECT pr.id, coalesce(nullif(pr.display_name, ''), pr.username, 'Usuário') AS nome, (SELECT count(*) FROM public.vendedor_clientes vc WHERE vc.empresa_id = _empresa AND vc.vendedor_id = pr.id) AS clientes
  FROM public.user_roles r JOIN public.profiles pr ON pr.id = r.user_id
  WHERE r.empresa_id = _empresa AND (EXISTS (SELECT 1 FROM public.vendedor_clientes vc WHERE vc.empresa_id = _empresa AND vc.vendedor_id = pr.id)
   OR (r.status = 'ativo' AND EXISTS (SELECT 1 FROM public.permissoes p WHERE p.modulo = 'vendas-mobile' AND p.acao = 'visualizar' AND p.id IN (SELECT public.role_permissions(r.id)))))) x);
END $$;
CREATE FUNCTION public.price_clients(_empresa uuid, _q text, _pagina integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_dig text := regexp_replace(coalesce(_q, ''), '\D', '', 'g'); v_pag integer := greatest(coalesce(_pagina, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (SELECT c.id, c.nome, c.nome_fantasia, c.cpf_cnpj AS documento FROM public.clientes c WHERE c.empresa_id = _empresa AND c.status = 'ativo'
  AND (v_q = '' OR c.nome ILIKE v_like OR c.nome_fantasia ILIKE v_like OR (v_dig <> '' AND regexp_replace(c.cpf_cnpj, '\D', '', 'g') LIKE '%' || v_dig || '%')))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.nome, t.id), '[]'::jsonb) FROM (SELECT * FROM base ORDER BY nome, id LIMIT 20 OFFSET (v_pag - 1) * 20) t)) INTO v_res;
 RETURN v_res;
END $$;
CREATE FUNCTION public.price_links(_empresa uuid, _f jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_f->>'q', '')); v_like text := public.sales_like(_f->>'q'); v_tab uuid := nullif(_f->>'tabela', '')::uuid; v_vend uuid := nullif(_f->>'vendedor', '')::uuid; v_cli uuid := nullif(_f->>'cliente', '')::uuid;
 v_sit text := coalesce(_f->>'situacao', ''); v_mod text := coalesce(_f->>'modalidade', ''); v_pag integer := greatest(coalesce((_f->>'pagina')::integer, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'tabelas-precos', 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (
  SELECT t.id AS tabela_id, t.codigo, t.nome AS tabela, t.modalidade, t.inicio, t.fim, public.price_situation(t.status, t.inicio, t.fim) AS situacao, x.vendedor_id, x.cliente_id, x.alvo, x.desde
  FROM public.tabelas_precos t CROSS JOIN LATERAL (
   SELECT NULL::uuid AS vendedor_id, NULL::uuid AS cliente_id, (SELECT coalesce(nullif(e.nome_fantasia, ''), e.razao_social) FROM public.empresas e WHERE e.id = _empresa) AS alvo, NULL::timestamptz AS desde WHERE t.modalidade = 'geral'
   UNION ALL SELECT NULL, NULL, '', NULL WHERE t.modalidade = 'avulsa'
   UNION ALL SELECT v.vendedor_id, NULL, pr.display_name, v.created_at FROM public.tabela_preco_vendedores v JOIN public.profiles pr ON pr.id = v.vendedor_id WHERE v.tabela_id = t.id AND t.modalidade = 'vendedor'
   UNION ALL SELECT NULL, c.cliente_id, cl.nome, c.created_at FROM public.tabela_preco_clientes c JOIN public.clientes cl ON cl.id = c.cliente_id WHERE c.tabela_id = t.id AND t.modalidade = 'cliente') x
  WHERE t.empresa_id = _empresa),
 filtrada AS (SELECT * FROM base b WHERE (v_tab IS NULL OR b.tabela_id = v_tab) AND (v_vend IS NULL OR b.vendedor_id = v_vend) AND (v_cli IS NULL OR b.cliente_id = v_cli) AND (v_mod = '' OR b.modalidade = v_mod)
  AND (v_sit = '' OR b.situacao = v_sit OR (v_sit = 'ativa' AND b.situacao IN ('vigente','a_vencer'))) AND (v_q = '' OR b.tabela ILIKE v_like OR b.alvo ILIKE v_like)),
 pagina AS (SELECT f.*, row_number() OVER (ORDER BY f.codigo, f.alvo, f.cliente_id) AS n FROM filtrada f)
 SELECT jsonb_build_object('total', (SELECT count(*) FROM filtrada), 'itens', (SELECT coalesce(jsonb_agg(to_jsonb(p) - 'n' ORDER BY p.n), '[]'::jsonb) FROM pagina p WHERE p.n > (v_pag - 1) * 25 AND p.n <= v_pag * 25),
  -- Customers whose sellers use different tables today and who have no table of their own.
  'conflitos', (SELECT coalesce(jsonb_agg(jsonb_build_object('cliente_id', k.cliente_id, 'cliente', k.nome, 'tabelas', k.tabelas) ORDER BY k.nome), '[]'::jsonb) FROM (
   SELECT c.id AS cliente_id, c.nome, string_agg(DISTINCT t.nome, ', ') AS tabelas
   FROM public.vendedor_clientes vc JOIN public.clientes c ON c.id = vc.cliente_id JOIN public.tabela_preco_vendedores tv ON tv.vendedor_id = vc.vendedor_id JOIN public.tabelas_precos t ON t.id = tv.tabela_id
   WHERE vc.empresa_id = _empresa AND t.empresa_id = _empresa AND t.modalidade = 'vendedor' AND public.price_situation(t.status, t.inicio, t.fim) IN ('vigente','a_vencer')
    AND NOT EXISTS (SELECT 1 FROM public.tabela_preco_clientes tc JOIN public.tabelas_precos te ON te.id = tc.tabela_id WHERE tc.cliente_id = c.id AND te.modalidade = 'cliente' AND public.price_situation(te.status, te.inicio, te.fim) IN ('vigente','a_vencer'))
   GROUP BY c.id, c.nome HAVING count(DISTINCT t.id) > 1 LIMIT 50) k)) INTO v_res;
 RETURN v_res;
END $$;
CREATE FUNCTION public.price_history(_empresa uuid, _f jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_f->>'q', '')); v_like text := public.sales_like(_f->>'q'); v_tab uuid := nullif(_f->>'tabela', '')::uuid; v_op text := coalesce(_f->>'operacao', ''); v_de date := nullif(_f->>'de', '')::date; v_ate date := nullif(_f->>'ate', '')::date;
 v_pag integer := greatest(coalesce((_f->>'pagina')::integer, 1), 1); v_res jsonb;
BEGIN
 PERFORM public.price_require(_empresa, 'historico-precos', 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 WITH base AS (SELECT h.* FROM public.tabela_preco_historico h WHERE h.empresa_id = _empresa AND (v_tab IS NULL OR h.tabela_id = v_tab) AND (v_op = '' OR h.operacao = v_op)
  AND (v_de IS NULL OR h.created_at >= v_de::timestamp AT TIME ZONE 'America/Sao_Paulo') AND (v_ate IS NULL OR h.created_at < (v_ate + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (v_q = '' OR h.tabela_nome ILIKE v_like OR h.alvo ILIKE v_like OR h.usuario_nome ILIKE v_like OR h.justificativa ILIKE v_like))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'empresa_id' - 'user_id' ORDER BY t.created_at DESC, t.ordem DESC), '[]'::jsonb) FROM (SELECT * FROM base ORDER BY created_at DESC, ordem DESC LIMIT 25 OFFSET (v_pag - 1) * 25) t)) INTO v_res;
 RETURN v_res;
END $$;
-- Shown inside the customer registry: which table applies today and why.
CREATE FUNCTION public.price_client_info(_empresa uuid, _cliente uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.price_require(_empresa, 'clientes', 'visualizar');
 IF NOT EXISTS (SELECT 1 FROM public.clientes c WHERE c.id = _cliente AND c.empresa_id = _empresa) THEN RAISE EXCEPTION 'Cliente não encontrado.' USING ERRCODE = 'NX001'; END IF;
 RETURN jsonb_build_object('aplicada', public.price_applicable(_empresa, _cliente, NULL, public.finance_today(), NULL),
  'vendedores', (SELECT coalesce(jsonb_agg(pr.display_name ORDER BY pr.display_name), '[]'::jsonb) FROM public.vendedor_clientes vc JOIN public.profiles pr ON pr.id = vc.vendedor_id WHERE vc.empresa_id = _empresa AND vc.cliente_id = _cliente),
  'candidatas', (SELECT coalesce(jsonb_agg(jsonb_build_object('nivel', c.nivel, 'origem', c.origem, 'nome', t.nome, 'vinculado', c.vinculado) ORDER BY c.nivel, t.nome), '[]'::jsonb)
   FROM public.price_candidates(_empresa, _cliente, NULL, public.finance_today(), NULL) c JOIN public.tabelas_precos t ON t.id = c.tabela_id));
END $$;

-- ===== Orders: price lookup for the ERP screen =====
CREATE FUNCTION public.order_prices(_empresa uuid, _pedido uuid, _dados jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_vend uuid := auth.uid(); v_salva uuid; v_tab uuid := nullif(_dados->>'tabela_preco_id', '')::uuid; v_cli uuid; v_data date := coalesce(nullif(_dados->>'data_pedido', '')::date, public.finance_today());
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR NOT (_empresa IN (SELECT public.allowed_companies('pedidos-saida', 'criar')) OR _empresa IN (SELECT public.allowed_companies('pedidos-saida', 'editar'))) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 IF _pedido IS NOT NULL THEN SELECT p.vendedor_id, p.tabela_preco_id INTO v_vend, v_salva FROM public.pedidos p WHERE p.id = _pedido AND p.empresa_id = _empresa AND p.tipo = 'saida'; END IF;
 IF v_tab IS NOT NULL AND v_tab IS DISTINCT FROM v_salva THEN PERFORM public.price_require(_empresa, 'precos-pedidos', 'selecionar'); END IF;
 IF jsonb_typeof(_dados->'itens') IS DISTINCT FROM 'array' OR jsonb_array_length(_dados->'itens') > 200 THEN RAISE EXCEPTION 'Informe até 200 itens.' USING ERRCODE = 'NX001'; END IF;
 IF coalesce(_dados->>'parceiro_origem', 'clientes') = 'clientes' THEN SELECT c.id INTO v_cli FROM public.clientes c WHERE c.id = nullif(_dados->>'parceiro_id', '')::uuid AND c.empresa_id = _empresa; END IF;
 RETURN jsonb_build_object('tabela', public.price_applicable(_empresa, v_cli, v_vend, v_data, v_tab),
  'itens', (SELECT coalesce(jsonb_agg(public.price_resolve(_empresa, v_cli, v_vend, (e->>'produto_id')::uuid, public.order_amount(e->>'quantidade', 3), v_data, v_tab) || jsonb_build_object('quantidade', e->>'quantidade')), '[]'::jsonb) FROM jsonb_array_elements(_dados->'itens') e));
END $$;
-- Tables an authorised user may pick by hand in an order.
CREATE FUNCTION public.order_price_tables(_empresa uuid, _data date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.price_require(_empresa, 'precos-pedidos', 'selecionar');
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'codigo', t.codigo, 'nome', t.nome) ORDER BY t.nome), '[]'::jsonb) FROM public.tabelas_precos t
  WHERE t.empresa_id = _empresa AND t.status = 'ativa' AND t.inicio <= coalesce(_data, public.finance_today()) AND (t.fim IS NULL OR t.fim >= coalesce(_data, public.finance_today())));
END $$;
-- Validates the price of one line and returns the commercial conditions to freeze in it.
CREATE FUNCTION public.price_item_check(_empresa uuid, _pedido uuid, _mesmo boolean, _cliente uuid, _vendedor uuid, _data date, _tabela uuid, _item jsonb, _produto uuid, _descricao text, _pos bigint, _q numeric, _preco numeric) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.pedido_itens%ROWTYPE; r jsonb; v_ref numeric; v_just text := btrim(coalesce(_item->>'preco_justificativa', '')); v_alt boolean;
BEGIN
 -- An untouched line keeps the conditions it was saved with, even if the table changed since.
 IF _mesmo AND coalesce(_item->>'recalcular', 'false') <> 'true' THEN
  SELECT i.* INTO o FROM public.pedido_itens i WHERE i.pedido_id = _pedido AND i.produto_id = _produto AND i.quantidade = _q AND i.preco_unitario = _preco ORDER BY (i.sequencia = _pos) DESC, i.sequencia LIMIT 1;
  IF FOUND THEN
   RETURN jsonb_build_object('tabela_preco_id', o.tabela_preco_id, 'tabela_preco_nome', o.tabela_preco_nome, 'preco_origem', o.preco_origem, 'preco_tabela', o.preco_tabela, 'faixa_quantidade', o.faixa_quantidade,
    'preco_justificativa', CASE WHEN o.preco_alterado_por = auth.uid() AND v_just <> '' THEN left(v_just, 300) ELSE o.preco_justificativa END, 'preco_alterado_por', o.preco_alterado_por, 'preco_alterado_por_nome', o.preco_alterado_por_nome, 'preco_aplicado_em', o.preco_aplicado_em);
  END IF;
 END IF;
 IF _tabela IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.price_candidates(_empresa, _cliente, _vendedor, _data, _tabela) c WHERE c.nivel = 0) THEN
  RAISE EXCEPTION 'A tabela de preços escolhida não está vigente na data do pedido.' USING ERRCODE = 'NX001';
 END IF;
 r := public.price_resolve(_empresa, _cliente, _vendedor, _produto, _q, _data, _tabela);
 IF r->>'situacao' <> 'ok' THEN RAISE EXCEPTION 'Item % (%): %', _pos, _descricao, r->>'mensagem' USING ERRCODE = 'NX001'; END IF;
 v_ref := (r->>'preco')::numeric;
 v_alt := _preco <> v_ref;
 IF v_alt THEN
  IF coalesce(_item->>'preco_manual', 'true') <> 'true' THEN
   RAISE EXCEPTION 'O preço de "%" mudou para %. Atualize o pedido antes de salvar.', _descricao, public.price_text(v_ref) USING ERRCODE = 'NX001';
  END IF;
  IF _empresa NOT IN (SELECT public.allowed_companies('precos-pedidos', 'editar')) THEN
   RAISE EXCEPTION 'Você não tem permissão para alterar preços. O preço de "%" é %.', _descricao, public.price_text(v_ref) USING ERRCODE = 'NX001';
  END IF;
  IF char_length(v_just) > 300 OR (r->>'origem' <> 'cadastro' AND char_length(v_just) < 5) THEN
   RAISE EXCEPTION 'Informe a justificativa (de 5 a 300 caracteres) para alterar o preço de "%".', _descricao USING ERRCODE = 'NX001';
  END IF;
 END IF;
 RETURN jsonb_build_object('tabela_preco_id', r->'tabela_id', 'tabela_preco_nome', r->>'tabela_nome', 'preco_origem', r->>'origem', 'preco_tabela', v_ref, 'faixa_quantidade', r->'faixa_de', 'preco_justificativa', CASE WHEN v_alt THEN v_just ELSE '' END,
  'preco_alterado_por', CASE WHEN v_alt THEN auth.uid() END, 'preco_alterado_por_nome', CASE WHEN v_alt THEN public.price_user_name() ELSE '' END, 'preco_aplicado_em', now());
END $$;
-- Discount above the profile limit, counting a price below the table as discount. Null when within the limit.
CREATE FUNCTION public.price_limit_check(_empresa uuid, _tipo text, _linhas jsonb, _total numeric, _desc numeric, _autorizado numeric) RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_idesc numeric; v_iacr numeric; v_corte numeric; v_bruto numeric; v_lim numeric; v_pct numeric; v_modo text;
BEGIN
 IF _tipo <> 'saida' THEN RETURN NULL; END IF;
 SELECT coalesce(sum((e.value ->> 'desconto')::numeric), 0), coalesce(sum((e.value ->> 'acrescimo')::numeric), 0),
  coalesce(sum(greatest(round((e.value ->> 'quantidade')::numeric * (e.value ->> 'preco_tabela')::numeric, 2) - round((e.value ->> 'quantidade')::numeric * (e.value ->> 'preco_unitario')::numeric, 2), 0)), 0)
 INTO v_idesc, v_iacr, v_corte FROM jsonb_array_elements(_linhas) e;
 IF _desc + v_idesc + v_corte = 0 THEN RETURN NULL; END IF;
 SELECT pf.limite_desconto INTO v_lim FROM public.user_roles r JOIN public.perfis pf ON pf.id = r.perfil_id WHERE r.user_id = auth.uid() AND r.empresa_id = _empresa LIMIT 1;
 v_bruto := _total + v_idesc - v_iacr + v_corte;
 IF v_lim IS NULL OR v_bruto <= 0 THEN RETURN NULL; END IF;
 v_pct := round((_desc + v_idesc + v_corte) * 100 / v_bruto, 2);
 IF v_pct <= v_lim THEN RETURN NULL; END IF;
 SELECT c.preco_acima_limite INTO v_modo FROM public.configuracoes_empresa c WHERE c.empresa_id = _empresa;
 IF coalesce(v_modo, 'bloquear') = 'bloquear' AND NOT coalesce(v_pct <= _autorizado, false) THEN
  RAISE EXCEPTION 'O desconto de % %% excede o limite de % %% do seu perfil.', replace(trim_scale(v_pct)::text, '.', ','), replace(trim_scale(v_lim)::text, '.', ',') USING ERRCODE = 'NX001';
 END IF;
 RETURN v_pct;
END $$;
CREATE OR REPLACE FUNCTION public.settings_order_check(_empresa uuid, _tipo text, _linhas jsonb, _total numeric, _desc numeric, _acr numeric) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.pedido_configuracoes%ROWTYPE; v_idesc numeric; v_iacr numeric;
 v_nome text := CASE WHEN _tipo = 'entrada' THEN 'pedidos de entrada' ELSE 'pedidos de saída' END;
BEGIN
 SELECT * INTO c FROM public.pedido_configuracoes x WHERE x.empresa_id = _empresa AND x.tipo = _tipo;
 SELECT coalesce(sum((e.value ->> 'desconto')::numeric), 0), coalesce(sum((e.value ->> 'acrescimo')::numeric), 0) INTO v_idesc, v_iacr FROM jsonb_array_elements(_linhas) e;
 IF NOT coalesce(c.permitir_desconto, true) AND (_desc > 0 OR v_idesc > 0) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem desconto em %.', v_nome USING ERRCODE = 'NX001';
 END IF;
 IF NOT coalesce(c.permitir_acrescimo, true) AND (_acr > 0 OR v_iacr > 0) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem acréscimo em %.', v_nome USING ERRCODE = 'NX001';
 END IF;
 -- The profile limit is checked by price_limit_check, which also counts prices below the table.
END $$;
CREATE FUNCTION public.authorize_order_price(_empresa uuid, _id uuid, _motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.pedidos%ROWTYPE;
BEGIN
 PERFORM public.price_require(_empresa, 'precos-pedidos', 'aprovar');
 PERFORM public.price_require(_empresa, 'pedidos-saida', 'visualizar');
 SELECT * INTO p FROM public.pedidos x WHERE x.id = _id AND x.empresa_id = _empresa AND x.tipo = 'saida' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF p.status <> 'rascunho' OR p.autorizacao_status <> 'pendente' THEN RAISE EXCEPTION 'Este pedido não está aguardando autorização.' USING ERRCODE = 'NX001'; END IF;
 IF char_length(btrim(coalesce(_motivo, ''))) > 500 THEN RAISE EXCEPTION 'Use no máximo 500 caracteres.' USING ERRCODE = 'NX001'; END IF;
 UPDATE public.pedidos SET autorizacao_status = 'autorizada', autorizado_por = auth.uid(), autorizado_por_nome = public.price_user_name(), autorizado_em = now() WHERE id = _id;
 INSERT INTO public.pedido_historico(empresa_id, pedido_id, evento, status_anterior, status_novo, motivo, detalhes, user_id, usuario_nome)
 VALUES (_empresa, _id, 'autorizacao', 'rascunho', 'rascunho', btrim(coalesce(_motivo, '')), jsonb_build_object('percentual', p.autorizacao_percentual, 'valor_liquido', p.valor_liquido), auth.uid(), public.price_user_name());
END $$;

-- ===== Patches to existing functions =====
DO $mig$
DECLARE v_def text; v_new text; r record;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('save_order', $a$ v_chave uuid := nullif(current_setting('nexo.venda_mobile', true), '')::uuid;$a$,
   $b$ v_chave uuid := nullif(current_setting('nexo.venda_mobile', true), '')::uuid;
 v_tab uuid; v_cli uuid; v_vend uuid := auth.uid(); v_mesmo boolean := false; v_snap jsonb; v_acima numeric; v_aut text := '';$b$),
  ('save_order', $a$ v_desc := public.order_amount(coalesce(_dados->>'desconto', '0'), 2);$a$,
   $b$ IF _tipo = 'saida' THEN
  v_cli := CASE WHEN v_origem = 'clientes' THEN v_parceiro END;
  v_tab := CASE WHEN _dados ? 'tabela_preco_id' THEN nullif(_dados->>'tabela_preco_id', '')::uuid ELSE v_atual.tabela_preco_id END;
  IF NOT v_novo THEN v_vend := v_atual.vendedor_id; END IF;
  v_mesmo := NOT v_novo AND v_parceiro = coalesce(v_atual.cliente_id, v_atual.fornecedor_id) AND v_tab IS NOT DISTINCT FROM v_atual.tabela_preco_id;
  IF v_tab IS NOT NULL AND v_tab IS DISTINCT FROM v_atual.tabela_preco_id THEN PERFORM public.price_require(_empresa, 'precos-pedidos', 'selecionar'); END IF;
 END IF;
 v_desc := public.order_amount(coalesce(_dados->>'desconto', '0'), 2);$b$),
  ('save_order', $a$  v_total := v_total + v_sub;$a$,
   $b$  v_snap := CASE WHEN _tipo = 'saida' THEN public.price_item_check(_empresa, v_atual.id, v_mesmo, v_cli, v_vend, v_data, v_tab, v_item, v_prod.id, v_prod.descricao, v_pos, v_q, v_pr) ELSE '{}'::jsonb END;
  v_total := v_total + v_sub;$b$),
  ('save_order', $a$'desconto', v_d, 'acrescimo', v_a, 'subtotal', v_sub));$a$, $b$'desconto', v_d, 'acrescimo', v_a, 'subtotal', v_sub) || v_snap);$b$),
  ('save_order', $a$ PERFORM public.settings_order_check(_empresa, _tipo, v_linhas, v_total, v_desc, v_acr);$a$,
   $b$ PERFORM public.settings_order_check(_empresa, _tipo, v_linhas, v_total, v_desc, v_acr);
 v_acima := public.price_limit_check(_empresa, _tipo, v_linhas, v_total, v_desc, CASE WHEN v_mesmo AND v_atual.autorizacao_status = 'autorizada' THEN v_atual.autorizacao_percentual END);
 -- An authorised order stays authorised while the discount does not grow for the same customer.
 v_aut := CASE WHEN v_acima IS NULL THEN '' WHEN v_mesmo AND v_atual.autorizacao_status = 'autorizada' AND v_acima <= v_atual.autorizacao_percentual THEN 'autorizada' ELSE 'pendente' END;$b$),
  ('save_order', $a$atualizado_por, vendedor_id, vendedor_nome, origem, chave_idempotencia)$a$, $b$atualizado_por, vendedor_id, vendedor_nome, origem, chave_idempotencia, tabela_preco_id, autorizacao_status, autorizacao_percentual)$b$),
  ('save_order', $a$CASE WHEN v_chave IS NOT NULL THEN 'mobile' ELSE 'erp' END, v_chave)$a$, $b$CASE WHEN v_chave IS NOT NULL THEN 'mobile' ELSE 'erp' END, v_chave, v_tab, v_aut, v_acima)$b$),
  ('save_order', $a$valor_liquido = v_liq, atualizado_por = v_uid
  WHERE p.id = v_pid;$a$, $b$valor_liquido = v_liq, atualizado_por = v_uid,
   tabela_preco_id = v_tab, autorizacao_status = v_aut, autorizacao_percentual = CASE WHEN v_aut = 'autorizada' THEN p.autorizacao_percentual ELSE v_acima END,
   autorizado_por = CASE WHEN v_aut = 'autorizada' THEN p.autorizado_por END, autorizado_por_nome = CASE WHEN v_aut = 'autorizada' THEN p.autorizado_por_nome ELSE '' END, autorizado_em = CASE WHEN v_aut = 'autorizada' THEN p.autorizado_em END
  WHERE p.id = v_pid;$b$),
  ('save_order', $a$quantidade, preco_unitario, desconto, acrescimo, subtotal)
 SELECT _empresa,$a$, $b$quantidade, preco_unitario, desconto, acrescimo, subtotal,
  tabela_preco_id, tabela_preco_nome, preco_origem, preco_tabela, faixa_quantidade, preco_justificativa, preco_alterado_por, preco_alterado_por_nome, preco_aplicado_em)
 SELECT _empresa,$b$),
  ('save_order', $a$x.desconto, x.acrescimo, x.subtotal
 FROM$a$, $b$x.desconto, x.acrescimo, x.subtotal,
  x.tabela_preco_id, coalesce(x.tabela_preco_nome, ''), coalesce(x.preco_origem, ''), x.preco_tabela, x.faixa_quantidade, coalesce(x.preco_justificativa, ''), x.preco_alterado_por, coalesce(x.preco_alterado_por_nome, ''), x.preco_aplicado_em
 FROM$b$),
  ('save_order', $a$acrescimo numeric, subtotal numeric);$a$, $b$acrescimo numeric, subtotal numeric,
  tabela_preco_id uuid, tabela_preco_nome text, preco_origem text, preco_tabela numeric, faixa_quantidade numeric, preco_justificativa text, preco_alterado_por uuid, preco_alterado_por_nome text, preco_aplicado_em timestamptz);$b$),
  ('change_order_status', $a$ IF _status = 'confirmado' THEN
  IF v_atual.fornecedor_id$a$, $b$ IF _status = 'confirmado' THEN
  IF v_atual.autorizacao_status = 'pendente' THEN
   RAISE EXCEPTION 'O desconto deste pedido está acima do limite e aguarda autorização. Autorize o desconto antes de confirmar.' USING ERRCODE = 'NX001';
  END IF;
  IF v_atual.fornecedor_id$b$),
  ('save_settings', $a$WHEN 'pedidos' THEN 'configuracoes-pedidos'$a$, $b$WHEN 'pedidos' THEN 'configuracoes-pedidos' WHEN 'precos' THEN 'configuracoes-pedidos'$b$),
  ('save_settings', $a$  ELSIF _secao IN ('pedidos','documentos') THEN$a$, $b$  ELSIF _secao = 'precos' THEN
   v_d := public.settings_pick(_dados, ARRAY['preco_item_ausente','preco_sem_tabela','preco_arredondamento','preco_acima_limite']);
   UPDATE public.configuracoes_empresa c SET (preco_item_ausente, preco_sem_tabela, preco_arredondamento, preco_acima_limite)
    = (SELECT x.preco_item_ausente, x.preco_sem_tabela, x.preco_arredondamento, x.preco_acima_limite FROM jsonb_populate_record(NULL::public.configuracoes_empresa, to_jsonb(c) || v_d) x), atualizado_por = v_uid
   WHERE c.empresa_id = _empresa;
  ELSIF _secao IN ('pedidos','documentos') THEN$b$),
  ('sales_save_order', $a$   SELECT p.preco_venda, p.descricao INTO v_preco, v_desc FROM public.produtos p WHERE p.id = nullif(v_item->>'produto_id', '')::uuid AND p.empresa_id = _empresa;
   CONTINUE WHEN NOT FOUND; -- save_order reports the invalid product
   IF public.order_amount(v_item->>'preco_unitario', 2) <> v_preco THEN
    RAISE EXCEPTION 'O preço de "%" mudou para R$ %. Atualize o pedido antes de enviar.', v_desc, replace(v_preco::text, '.', ',') USING ERRCODE = 'NX001';
   END IF;
$a$, $b$   -- Prices are validated line by line by price_item_check, inside save_order.
$b$),
  ('sales_save_order', $a$ v_dados := _dados || jsonb_build_object('data_pedido', public.finance_today(), 'parceiro_origem', 'clientes');$a$,
   $b$ v_dados := (_dados - 'tabela_preco_id') || jsonb_build_object('data_pedido', public.finance_today(), 'parceiro_origem', 'clientes');
 -- A line is only a manual price when the app says so; otherwise a different price means the table changed.
 IF jsonb_typeof(v_dados->'itens') = 'array' THEN
  v_dados := v_dados || jsonb_build_object('itens', (SELECT coalesce(jsonb_agg('{"preco_manual":false}'::jsonb || e.value ORDER BY e.ordinality), '[]'::jsonb) FROM jsonb_array_elements(v_dados->'itens') WITH ORDINALITY e));
 END IF;$b$),
  ('sales_client', $a$'prazo_pagamento', c.prazo_pagamento, 'status', c.status,$a$, $b$'prazo_pagamento', c.prazo_pagamento, 'status', c.status,
  'tabela_preco', public.price_applicable(_empresa, c.id, v_uid, public.finance_today(), NULL),$b$),
  ('sales_options', $a$  'observacoes_padrao',$a$, $b$  'pode_alterar_preco', _empresa IN (SELECT public.allowed_companies('precos-pedidos', 'editar')),
  'acima_limite', coalesce((SELECT c.preco_acima_limite FROM public.configuracoes_empresa c WHERE c.empresa_id = _empresa), 'bloquear'),
  'observacoes_padrao',$b$),
  ('sales_order', $a$'motivo_cancelamento', p.motivo_cancelamento,$a$, $b$'motivo_cancelamento', p.motivo_cancelamento, 'autorizacao', p.autorizacao_status,$b$)
 ) AS t(fn, old, new)
 LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT v_def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.fn;
  v_new := replace(v_def, r.old, r.new);
  IF v_new = v_def THEN RAISE EXCEPTION 'Trecho não encontrado em %: %', r.fn, r.old; END IF;
  EXECUTE v_new;
 END LOOP;
END
$mig$;

-- ===== Nexo MK Vendas: same price calculation =====
DROP FUNCTION public.sales_products(uuid, text, uuid, integer);
CREATE FUNCTION public.sales_products(_empresa uuid, _q text, _categoria uuid, _pagina integer, _cliente uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_q text := btrim(coalesce(_q, '')); v_like text := public.sales_like(_q); v_pag integer := greatest(coalesce(_pagina, 1), 1);
 v_estoque boolean; v_local uuid; v_res jsonb;
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF length(v_q) > 100 THEN RAISE EXCEPTION 'Pesquisa muito longa.' USING ERRCODE = 'NX001'; END IF;
 IF _cliente IS NOT NULL AND NOT public.sales_client_visible(_empresa, _cliente) THEN RAISE EXCEPTION 'Selecione um cliente da sua carteira.' USING ERRCODE = 'NX001'; END IF;
 v_estoque := _empresa IN (SELECT public.allowed_companies('vendas-estoque', 'visualizar'));
 -- Same location orders post to (see order_stock_available).
 SELECT l.id INTO v_local FROM public.estoque_locais l WHERE l.empresa_id = _empresa AND (l.padrao OR l.status = 'ativo') ORDER BY l.padrao DESC, l.created_at LIMIT 1;
 WITH base AS (
  SELECT p.id, p.codigo_interno AS codigo, p.codigo_barras, p.descricao, p.categoria_id, coalesce(c.nome, '') AS categoria, coalesce(u.unidade, '') AS unidade, p.status,
   CASE WHEN v_estoque THEN coalesce((SELECT s.quantidade FROM public.estoque_saldos s WHERE s.produto_id = p.id AND s.local_id = v_local), 0)::text END AS estoque
  FROM public.produtos p
  LEFT JOIN public.categorias c ON c.id = p.categoria_id AND c.empresa_id = p.empresa_id
  LEFT JOIN public.unidades_medida u ON u.id = p.unidade_medida_id AND u.empresa_id = p.empresa_id
  WHERE p.empresa_id = _empresa AND p.status = 'ativo' AND (_categoria IS NULL OR p.categoria_id = _categoria)
   AND (v_q = '' OR p.descricao ILIKE v_like OR p.codigo_interno ILIKE v_like OR p.codigo_barras ILIKE v_like)),
 pagina AS (SELECT b.* FROM base b ORDER BY b.descricao, b.id LIMIT 20 OFFSET (v_pag - 1) * 20)
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'ver_estoque', v_estoque,
  'itens', (SELECT coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('preco_venda', coalesce(x.r->>'preco', '0.00'), 'preco', x.r) ORDER BY t.descricao, t.id), '[]'::jsonb)
   FROM pagina t CROSS JOIN LATERAL (SELECT public.price_resolve(_empresa, _cliente, auth.uid(), t.id, NULL, public.finance_today(), NULL) AS r) x))
 INTO v_res;
 RETURN v_res;
END $$;
CREATE FUNCTION public.sales_prices(_empresa uuid, _cliente uuid, _itens jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 PERFORM public.sales_require(_empresa, 'visualizar');
 IF NOT public.sales_client_visible(_empresa, _cliente) THEN RAISE EXCEPTION 'Selecione um cliente da sua carteira.' USING ERRCODE = 'NX001'; END IF;
 IF jsonb_typeof(_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(_itens) > 200 THEN RAISE EXCEPTION 'Informe até 200 itens.' USING ERRCODE = 'NX001'; END IF;
 RETURN jsonb_build_object('tabela', public.price_applicable(_empresa, _cliente, auth.uid(), public.finance_today(), NULL),
  'itens', (SELECT coalesce(jsonb_agg(public.price_resolve(_empresa, _cliente, auth.uid(), (e->>'produto_id')::uuid, public.order_amount(e->>'quantidade', 3), public.finance_today(), NULL) || jsonb_build_object('quantidade', e->>'quantidade')), '[]'::jsonb) FROM jsonb_array_elements(_itens) e));
END $$;

-- ===== Grants =====
DO $g$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
  AND (p.proname LIKE 'price\_%' OR p.proname IN ('order_prices','order_price_tables','authorize_order_price','sales_products','sales_prices')) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  IF f.proname IN ('price_tables','price_table','price_table_items','price_products','price_sellers','price_clients','price_links','price_history','price_client_info','price_table_save','price_table_status','price_table_links','price_table_duplicate',
   'price_items_save','price_items_remove','price_items_copy','price_items_adjust','order_prices','order_price_tables','authorize_order_price','sales_products','sales_prices') THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END IF;
 END LOOP;
END
$g$;
