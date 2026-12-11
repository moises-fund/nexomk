-- ===== Permissions =====
UPDATE public.permissoes SET disponivel = true WHERE modulo = 'configuracoes' AND acao = 'visualizar';
INSERT INTO public.permissoes (modulo, acao, disponivel) VALUES
 ('configuracoes-gerais','editar',true),('configuracoes-pedidos','editar',true),('configuracoes-estoque','editar',true),
 ('configuracoes-financeiro','editar',true),('configuracoes-seguranca','editar',true),('configuracoes-personalizacao','editar',true)
ON CONFLICT (modulo, acao) DO UPDATE SET disponivel = true;
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT DISTINCT pp.perfil_id, n.id
FROM public.perfil_permissoes pp
JOIN public.permissoes o ON o.id = pp.permissao_id AND o.modulo = 'permissoes' AND o.acao = 'editar'
CROSS JOIN public.permissoes n
WHERE (n.modulo = 'configuracoes' AND n.acao = 'visualizar') OR (n.modulo LIKE 'configuracoes-%' AND n.acao = 'editar')
ON CONFLICT DO NOTHING;

-- ===== Tables =====
CREATE TABLE public.configuracoes_empresa (
 empresa_id uuid PRIMARY KEY REFERENCES public.empresas(id) ON DELETE CASCADE,
 nome_sistema text NOT NULL DEFAULT 'Nexo MK' CHECK (char_length(btrim(nome_sistema)) BETWEEN 2 AND 40 AND nome_sistema = btrim(nome_sistema)),
 logo_path text NOT NULL DEFAULT '' CHECK (char_length(logo_path) <= 200),
 cor_principal text NOT NULL DEFAULT 'azul' CHECK (cor_principal IN ('azul','verde','roxo','vermelho','laranja','grafite')),
 notif_pedidos_confirmados boolean NOT NULL DEFAULT true,
 notif_estoque_minimo boolean NOT NULL DEFAULT true,
 notif_sem_estoque boolean NOT NULL DEFAULT true,
 notif_pagar_vencendo boolean NOT NULL DEFAULT true,
 notif_receber_vencendo boolean NOT NULL DEFAULT true,
 notif_vencidas boolean NOT NULL DEFAULT true,
 notif_inventarios boolean NOT NULL DEFAULT true,
 notif_dias_pagar integer NOT NULL DEFAULT 3 CHECK (notif_dias_pagar BETWEEN 0 AND 60),
 notif_dias_receber integer NOT NULL DEFAULT 3 CHECK (notif_dias_receber BETWEEN 0 AND 60),
 sessao_inatividade_min integer NOT NULL DEFAULT 0 CHECK (sessao_inatividade_min IN (0,15,30,60,120,240,480)),
 sessao_unica boolean NOT NULL DEFAULT false,
 senha_minimo integer NOT NULL DEFAULT 8 CHECK (senha_minimo BETWEEN 8 AND 64),
 senha_maiuscula boolean NOT NULL DEFAULT false,
 senha_simbolo boolean NOT NULL DEFAULT false,
 rel_periodo text NOT NULL DEFAULT 'mes' CHECK (rel_periodo IN ('mes','mes_anterior','30dias','ano')),
 rel_linhas integer NOT NULL DEFAULT 25 CHECK (rel_linhas IN (25,50,100)),
 rel_formato text NOT NULL DEFAULT 'xlsx' CHECK (rel_formato IN ('xlsx','pdf')),
 rel_totais boolean NOT NULL DEFAULT true,
 rel_logo boolean NOT NULL DEFAULT true,
 rel_cabecalho text NOT NULL DEFAULT '' CHECK (char_length(rel_cabecalho) <= 200),
 rel_rodape text NOT NULL DEFAULT '' CHECK (char_length(rel_rodape) <= 200),
 atualizado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.pedido_configuracoes (
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
 tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
 prefixo text NOT NULL DEFAULT '' CHECK (prefixo ~ '^[A-Za-z0-9./-]{0,8}$'),
 digitos integer NOT NULL DEFAULT 0 CHECK (digitos BETWEEN 0 AND 10),
 numero_inicial bigint NOT NULL DEFAULT 1 CHECK (numero_inicial BETWEEN 1 AND 999999999),
 observacoes_padrao text NOT NULL DEFAULT '' CHECK (char_length(observacoes_padrao) <= 1000),
 permitir_desconto boolean NOT NULL DEFAULT true,
 permitir_acrescimo boolean NOT NULL DEFAULT true,
 permitir_reabrir boolean NOT NULL DEFAULT false,
 permitir_cancelar_concluido boolean NOT NULL DEFAULT true,
 atualizado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (empresa_id, tipo)
);
CREATE TABLE public.financeiro_configuracoes (
 empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
 tipo text NOT NULL CHECK (tipo IN ('pagar','receber')),
 categoria_padrao_id uuid,
 conta_padrao_id uuid,
 permitir_baixa_parcial boolean NOT NULL DEFAULT true,
 permitir_alterar_vencimento boolean NOT NULL DEFAULT true,
 permitir_juros boolean NOT NULL DEFAULT true,
 permitir_multa boolean NOT NULL DEFAULT true,
 permitir_desconto boolean NOT NULL DEFAULT true,
 juros_padrao numeric(6,3) NOT NULL DEFAULT 0 CHECK (juros_padrao BETWEEN 0 AND 100),
 multa_padrao numeric(6,3) NOT NULL DEFAULT 0 CHECK (multa_padrao BETWEEN 0 AND 100),
 tolerancia numeric(4,2) NOT NULL DEFAULT 0 CHECK (tolerancia BETWEEN 0 AND 1),
 atualizado_por uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (empresa_id, tipo),
 FOREIGN KEY (categoria_padrao_id, empresa_id) REFERENCES public.categorias_financeiras(id, empresa_id) ON DELETE RESTRICT,
 FOREIGN KEY (conta_padrao_id, empresa_id) REFERENCES public.contas_bancarias(id, empresa_id) ON DELETE RESTRICT
);
CREATE INDEX financeiro_configuracoes_categoria_idx ON public.financeiro_configuracoes (categoria_padrao_id);
CREATE INDEX financeiro_configuracoes_conta_idx ON public.financeiro_configuracoes (conta_padrao_id);
CREATE INDEX IF NOT EXISTS auditoria_empresa_modulo_idx ON public.auditoria (empresa_id, modulo, created_at DESC);

ALTER TABLE public.estoque_configuracoes
 ADD COLUMN controle_ativo boolean NOT NULL DEFAULT true,
 ADD COLUMN permitir_movimentacao_manual boolean NOT NULL DEFAULT true,
 ADD COLUMN permitir_transferencia boolean NOT NULL DEFAULT true,
 ADD COLUMN estoque_minimo_padrao numeric(15,3) NOT NULL DEFAULT 0 CHECK (estoque_minimo_padrao >= 0),
 ADD COLUMN estoque_maximo_padrao numeric(15,3) NOT NULL DEFAULT 0 CHECK (estoque_maximo_padrao >= 0),
 ADD COLUMN atualizado_por uuid;
ALTER TABLE public.estoque_configuracoes ADD CONSTRAINT estoque_configuracoes_padrao_check CHECK (estoque_maximo_padrao >= estoque_minimo_padrao);
ALTER TABLE public.perfis ADD COLUMN limite_desconto numeric(5,2) CHECK (limite_desconto IS NULL OR limite_desconto BETWEEN 0 AND 100);

REVOKE ALL ON public.configuracoes_empresa, public.pedido_configuracoes, public.financeiro_configuracoes FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.estoque_configuracoes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.configuracoes_empresa, public.pedido_configuracoes, public.financeiro_configuracoes TO authenticated;
GRANT ALL ON public.configuracoes_empresa, public.pedido_configuracoes, public.financeiro_configuracoes TO service_role;
ALTER TABLE public.configuracoes_empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_configuracoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY configuracoes_empresa_read ON public.configuracoes_empresa FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.my_companies()));
CREATE POLICY pedido_configuracoes_read ON public.pedido_configuracoes FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.my_companies()));
CREATE POLICY financeiro_configuracoes_read ON public.financeiro_configuracoes FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.my_companies()));

CREATE TRIGGER configuracoes_empresa_touch BEFORE UPDATE ON public.configuracoes_empresa FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER pedido_configuracoes_touch BEFORE UPDATE ON public.pedido_configuracoes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER financeiro_configuracoes_touch BEFORE UPDATE ON public.financeiro_configuracoes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER estoque_configuracoes_touch BEFORE UPDATE ON public.estoque_configuracoes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Audit: one record per change, holding only the values that changed =====
CREATE FUNCTION public.settings_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE
 v_meta text[] := ARRAY['empresa_id','created_at','updated_at','atualizado_por'];
 v_old jsonb := to_jsonb(OLD) - v_meta; v_new jsonb := to_jsonb(NEW) - v_meta; v_antes jsonb; v_depois jsonb;
BEGIN
 SELECT coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb), coalesce(jsonb_object_agg(o.key, v_new -> o.key), '{}'::jsonb)
 INTO v_antes, v_depois FROM jsonb_each(v_old) o WHERE o.value IS DISTINCT FROM v_new -> o.key;
 IF v_antes = '{}'::jsonb THEN RETURN NEW; END IF;
 IF v_new ? 'tipo' THEN
  v_antes := v_antes || jsonb_build_object('tipo', v_new -> 'tipo');
  v_depois := v_depois || jsonb_build_object('tipo', v_new -> 'tipo');
 END IF;
 INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
 VALUES ((to_jsonb(NEW) ->> 'empresa_id')::uuid, public.access_actor(), 'update', 'configuracoes', tg_table_name, (to_jsonb(NEW) ->> 'empresa_id')::uuid, v_antes, v_depois);
 RETURN NEW;
END $f$;
CREATE TRIGGER configuracoes_empresa_audit AFTER UPDATE ON public.configuracoes_empresa FOR EACH ROW EXECUTE FUNCTION public.settings_audit();
CREATE TRIGGER pedido_configuracoes_audit AFTER UPDATE ON public.pedido_configuracoes FOR EACH ROW EXECUTE FUNCTION public.settings_audit();
CREATE TRIGGER financeiro_configuracoes_audit AFTER UPDATE ON public.financeiro_configuracoes FOR EACH ROW EXECUTE FUNCTION public.settings_audit();
CREATE TRIGGER estoque_configuracoes_audit AFTER UPDATE ON public.estoque_configuracoes FOR EACH ROW EXECUTE FUNCTION public.settings_audit();

-- ===== Default rows: every company always has its settings =====
CREATE FUNCTION public.settings_seed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
 INSERT INTO public.configuracoes_empresa(empresa_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
 INSERT INTO public.pedido_configuracoes(empresa_id, tipo) VALUES (NEW.id, 'entrada'), (NEW.id, 'saida') ON CONFLICT DO NOTHING;
 INSERT INTO public.financeiro_configuracoes(empresa_id, tipo) VALUES (NEW.id, 'pagar'), (NEW.id, 'receber') ON CONFLICT DO NOTHING;
 INSERT INTO public.estoque_configuracoes(empresa_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $f$;
CREATE TRIGGER empresas_settings_seed AFTER INSERT ON public.empresas FOR EACH ROW EXECUTE FUNCTION public.settings_seed();
INSERT INTO public.configuracoes_empresa(empresa_id) SELECT id FROM public.empresas ON CONFLICT DO NOTHING;
INSERT INTO public.pedido_configuracoes(empresa_id, tipo) SELECT e.id, t.tipo FROM public.empresas e CROSS JOIN (VALUES ('entrada'), ('saida')) t(tipo) ON CONFLICT DO NOTHING;
INSERT INTO public.financeiro_configuracoes(empresa_id, tipo) SELECT e.id, t.tipo FROM public.empresas e CROSS JOIN (VALUES ('pagar'), ('receber')) t(tipo) ON CONFLICT DO NOTHING;
INSERT INTO public.estoque_configuracoes(empresa_id) SELECT id FROM public.empresas ON CONFLICT DO NOTHING;

-- ===== Rule helpers used inside the existing transactional functions =====
CREATE FUNCTION public.settings_pick(_dados jsonb, _chaves text[]) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $f$
 SELECT coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) FROM jsonb_each(_dados) e WHERE e.key = ANY (_chaves)
$f$;
CREATE FUNCTION public.settings_order_check(_empresa uuid, _tipo text, _linhas jsonb, _total numeric, _desc numeric, _acr numeric) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.pedido_configuracoes%ROWTYPE; v_idesc numeric; v_iacr numeric; v_bruto numeric; v_lim numeric; v_pct numeric;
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
 IF _tipo = 'saida' AND _desc + v_idesc > 0 THEN
  SELECT pf.limite_desconto INTO v_lim FROM public.user_roles r JOIN public.perfis pf ON pf.id = r.perfil_id
  WHERE r.user_id = auth.uid() AND r.empresa_id = _empresa LIMIT 1;
  v_bruto := _total + v_idesc - v_iacr;
  IF v_lim IS NOT NULL AND v_bruto > 0 THEN
   v_pct := round((_desc + v_idesc) * 100 / v_bruto, 2);
   IF v_pct > v_lim THEN
    RAISE EXCEPTION 'O desconto de % %% excede o limite de % %% do seu perfil.', replace(trim_scale(v_pct)::text, '.', ','), replace(trim_scale(v_lim)::text, '.', ',') USING ERRCODE = 'NX001';
   END IF;
  END IF;
 END IF;
END $f$;
CREATE FUNCTION public.settings_status_check(_empresa uuid, _id uuid, _tipo text, _de text, _para text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.pedido_configuracoes%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.pedido_configuracoes x WHERE x.empresa_id = _empresa AND x.tipo = _tipo;
 IF _para = 'rascunho' THEN
  IF NOT coalesce(c.permitir_reabrir, false) THEN
   RAISE EXCEPTION 'As configurações da empresa não permitem alterar pedidos confirmados.' USING ERRCODE = 'NX001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.estoque_documentos d WHERE d.empresa_id = _empresa AND d.origem = 'pedido_' || _tipo AND d.origem_id = _id AND d.estornado_por IS NULL) THEN
   RAISE EXCEPTION 'Este pedido já foi lançado no estoque. Estorne a movimentação antes de reabri-lo para edição.' USING ERRCODE = 'NX001';
  END IF;
 ELSIF _de = 'concluido' AND _para = 'cancelado' AND NOT coalesce(c.permitir_cancelar_concluido, true) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem cancelar pedidos concluídos.' USING ERRCODE = 'NX001';
 END IF;
END $f$;
CREATE FUNCTION public.settings_settle_check(_empresa uuid, _tipo text, _juros numeric, _multa numeric, _desconto numeric) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.financeiro_configuracoes%ROWTYPE; v_nome text := CASE WHEN _tipo = 'pagar' THEN 'contas a pagar' ELSE 'contas a receber' END;
BEGIN
 SELECT * INTO c FROM public.financeiro_configuracoes x WHERE x.empresa_id = _empresa AND x.tipo = _tipo;
 IF NOT FOUND THEN RETURN; END IF;
 IF _juros > 0 AND NOT c.permitir_juros THEN RAISE EXCEPTION 'As configurações da empresa não permitem juros em %.', v_nome USING ERRCODE = 'NX001'; END IF;
 IF _multa > 0 AND NOT c.permitir_multa THEN RAISE EXCEPTION 'As configurações da empresa não permitem multa em %.', v_nome USING ERRCODE = 'NX001'; END IF;
 IF _desconto > 0 AND NOT c.permitir_desconto THEN RAISE EXCEPTION 'As configurações da empresa não permitem desconto em %.', v_nome USING ERRCODE = 'NX001'; END IF;
END $f$;
CREATE FUNCTION public.settings_tolerance(_empresa uuid, _tipo text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
 SELECT coalesce((SELECT c.tolerancia FROM public.financeiro_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = _tipo), 0)
$f$;
CREATE FUNCTION public.settings_partial(_empresa uuid, _tipo text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
 SELECT coalesce((SELECT c.permitir_baixa_parcial FROM public.financeiro_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = _tipo), true)
$f$;
CREATE FUNCTION public.settings_due_check(_empresa uuid, _tipo text, _titulo uuid, _parcelas jsonb) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
 IF coalesce((SELECT c.permitir_alterar_vencimento FROM public.financeiro_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = _tipo), true) THEN RETURN; END IF;
 IF (SELECT array_agg(p.vencimento ORDER BY p.numero) FROM public.financeiro_parcelas p WHERE p.titulo_id = _titulo)
  IS DISTINCT FROM (SELECT array_agg(nullif(e.value ->> 'vencimento', '')::date ORDER BY e.ordinality) FROM jsonb_array_elements(_parcelas) WITH ORDINALITY e) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem alterar o vencimento de contas já lançadas.' USING ERRCODE = 'NX001';
 END IF;
END $f$;

-- ===== Wire the rules into the existing functions (anchors must exist, otherwise the migration fails) =====
CREATE FUNCTION pg_temp.patch(_fn regprocedure, _de text, _para text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := pg_get_functiondef(_fn);
BEGIN
 IF position(_de IN d) = 0 THEN RAISE EXCEPTION 'Trecho esperado não encontrado em %: %', _fn, _de; END IF;
 EXECUTE replace(d, _de, _para);
END $f$;

SELECT pg_temp.patch('public.save_order(uuid,text,uuid,jsonb)'::regprocedure,
 $a$ v_liq := v_total - v_desc + v_acr;$a$,
 $a$ v_liq := v_total - v_desc + v_acr;
 PERFORM public.settings_order_check(_empresa, _tipo, v_linhas, v_total, v_desc, v_acr);$a$);
SELECT pg_temp.patch('public.save_order(uuid,text,uuid,jsonb)'::regprocedure,
 $a$SELECT coalesce(max(p.numero), 0) + 1 INTO v_num FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = _tipo;$a$,
 $a$SELECT greatest(coalesce(max(p.numero), 0) + 1, coalesce((SELECT c.numero_inicial FROM public.pedido_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = _tipo), 1)) INTO v_num FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = _tipo;$a$);

SELECT pg_temp.patch('public.order_guard()'::regprocedure,
 $a$OLD.status = 'confirmado' AND NEW.status IN ('em_processamento','cancelado')$a$,
 $a$OLD.status = 'confirmado' AND NEW.status IN ('em_processamento','cancelado','rascunho')$a$);

DO $m$ DECLARE n text; BEGIN
 SELECT conname INTO n FROM pg_constraint WHERE conrelid = 'public.pedido_historico'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%evento = ANY%';
 IF n IS NULL THEN RAISE EXCEPTION 'Restrição de eventos do histórico não encontrada'; END IF;
 EXECUTE format('ALTER TABLE public.pedido_historico DROP CONSTRAINT %I', n);
END $m$;
ALTER TABLE public.pedido_historico ADD CONSTRAINT pedido_historico_evento_check
 CHECK (evento IN ('criacao','edicao','confirmacao','processamento','conclusao','cancelamento','reabertura'));

SELECT pg_temp.patch('public.change_order_status(uuid,uuid,text,text)'::regprocedure,
 $a$_status NOT IN ('confirmado','em_processamento','concluido','cancelado')$a$,
 $a$_status NOT IN ('rascunho','confirmado','em_processamento','concluido','cancelado')$a$);
SELECT pg_temp.patch('public.change_order_status(uuid,uuid,text,text)'::regprocedure,
 $a$CASE _status WHEN 'cancelado' THEN 'cancelar' WHEN 'confirmado' THEN 'confirmar'$a$,
 $a$CASE _status WHEN 'rascunho' THEN 'editar' WHEN 'cancelado' THEN 'cancelar' WHEN 'confirmado' THEN 'confirmar'$a$);
SELECT pg_temp.patch('public.change_order_status(uuid,uuid,text,text)'::regprocedure,
 $a$v_atual.status = 'confirmado' AND _status IN ('em_processamento','cancelado')$a$,
 $a$v_atual.status = 'confirmado' AND _status IN ('em_processamento','cancelado','rascunho')$a$);
SELECT pg_temp.patch('public.change_order_status(uuid,uuid,text,text)'::regprocedure,
 $a$ IF _status = 'cancelado' AND char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN$a$,
 $a$ PERFORM public.settings_status_check(_empresa, _id, v_atual.tipo, v_atual.status, _status);
 IF _status = 'cancelado' AND char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN$a$);
SELECT pg_temp.patch('public.change_order_status(uuid,uuid,text,text)'::regprocedure,
 $a$CASE _status WHEN 'confirmado' THEN 'confirmacao'$a$,
 $a$CASE _status WHEN 'rascunho' THEN 'reabertura' WHEN 'confirmado' THEN 'confirmacao'$a$);

SELECT pg_temp.patch('public.stock_post(uuid,text,text,uuid,text,text,text,uuid,uuid,jsonb)'::regprocedure,
 $a$ PERFORM public.stock_lock(_empresa);$a$,
 $a$ PERFORM public.stock_lock(_empresa);
 IF _estorno_de IS NULL AND NOT coalesce((SELECT c.controle_ativo FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN
  RAISE EXCEPTION 'O controle de estoque está desativado nas configurações da empresa.' USING ERRCODE = 'NX001';
 END IF;$a$);
SELECT pg_temp.patch('public.stock_post_order(uuid,uuid)'::regprocedure,
 $a$ PERFORM public.stock_lock(_empresa);$a$,
 $a$ -- With stock control switched off, orders are concluded without moving stock.
 IF NOT coalesce((SELECT c.controle_ativo FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN RETURN NULL; END IF;
 PERFORM public.stock_lock(_empresa);$a$);
SELECT pg_temp.patch('public.post_order_stock(uuid,uuid)'::regprocedure,
 $a$ RETURN public.stock_post_order(_empresa, _pedido);$a$,
 $a$ IF NOT coalesce((SELECT c.controle_ativo FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN
  RAISE EXCEPTION 'O controle de estoque está desativado nas configurações da empresa.' USING ERRCODE = 'NX001';
 END IF;
 RETURN public.stock_post_order(_empresa, _pedido);$a$);
SELECT pg_temp.patch('public.stock_manual(uuid,jsonb)'::regprocedure,
 $a$ v_chave := nullif(_dados->>'chave', '')::uuid;$a$,
 $a$ IF v_tipo <> 'ajuste' AND NOT coalesce((SELECT c.permitir_movimentacao_manual FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem entradas e saídas manuais de estoque.' USING ERRCODE = 'NX001';
 END IF;
 v_chave := nullif(_dados->>'chave', '')::uuid;$a$);
SELECT pg_temp.patch('public.save_stock_transfer(uuid,jsonb)'::regprocedure,
 $a$ PERFORM public.stock_lock(_empresa);$a$,
 $a$ IF NOT coalesce((SELECT c.permitir_transferencia FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem transferências entre locais de estoque.' USING ERRCODE = 'NX001';
 END IF;
 PERFORM public.stock_lock(_empresa);$a$);
SELECT pg_temp.patch('public.change_stock_transfer(uuid,uuid,text)'::regprocedure,
 $a$ IF _acao = 'efetivar' THEN$a$,
 $a$ IF _acao = 'efetivar' AND NOT coalesce((SELECT c.permitir_transferencia FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), true) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem transferências entre locais de estoque.' USING ERRCODE = 'NX001';
 END IF;
 IF _acao = 'efetivar' THEN$a$);

SELECT pg_temp.patch('public.finance_post_order(uuid,uuid)'::regprocedure,
 $a$ IF v_qtd > 0 THEN$a$,
 $a$ -- Default category of the company for documents generated by orders.
 UPDATE public.financeiro_titulos t SET categoria_id = (SELECT cf.id FROM public.financeiro_configuracoes c
  JOIN public.categorias_financeiras cf ON cf.id = c.categoria_padrao_id AND cf.status = 'ativo' WHERE c.empresa_id = _empresa AND c.tipo = v_tipo)
 WHERE t.id = v_id;
 IF v_qtd > 0 THEN$a$);
SELECT pg_temp.patch('public.finance_settle(uuid,uuid,jsonb)'::regprocedure,
 $a$ v_caixa := v_valor + v_juros + v_multa - v_desconto;$a$,
 $a$ PERFORM public.settings_settle_check(_empresa, v_tipo, v_juros, v_multa, v_desconto);
 -- A remainder within the rounding tolerance is written off as discount so the installment closes.
 IF v_parc.saldo - v_valor > 0 AND v_parc.saldo - v_valor <= public.settings_tolerance(_empresa, v_tipo) THEN
  v_desconto := v_desconto + (v_parc.saldo - v_valor); v_valor := v_parc.saldo;
 END IF;
 IF v_valor < v_parc.saldo AND NOT public.settings_partial(_empresa, v_tipo) THEN
  RAISE EXCEPTION 'As configurações da empresa não permitem baixa parcial. Informe o valor total da parcela (R$ %).', replace(v_parc.saldo::text, '.', ',') USING ERRCODE = 'NX001';
 END IF;
 v_caixa := v_valor + v_juros + v_multa - v_desconto;$a$);
SELECT pg_temp.patch('public.save_finance_title(uuid,text,uuid,jsonb)'::regprocedure,
 $a$  DELETE FROM public.financeiro_parcelas p WHERE p.titulo_id = _id;$a$,
 $a$  PERFORM public.settings_due_check(_empresa, _tipo, _id, _dados -> 'parcelas');
  DELETE FROM public.financeiro_parcelas p WHERE p.titulo_id = _id;$a$);

-- ===== Readers =====
CREATE FUNCTION public.settings_read(_empresa uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v_meta text[] := ARRAY['empresa_id','created_at','updated_at','atualizado_por'];
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.my_companies()) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 RETURN jsonb_build_object(
  'empresa', coalesce((SELECT to_jsonb(c) - v_meta FROM public.configuracoes_empresa c WHERE c.empresa_id = _empresa), '{}'::jsonb),
  'pedidos', coalesce((SELECT jsonb_object_agg(c.tipo, to_jsonb(c) - v_meta - 'tipo') FROM public.pedido_configuracoes c WHERE c.empresa_id = _empresa), '{}'::jsonb),
  'estoque', coalesce((SELECT to_jsonb(c) - v_meta FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa), '{}'::jsonb),
  'financeiro', coalesce((SELECT jsonb_object_agg(c.tipo, to_jsonb(c) - v_meta - 'tipo') FROM public.financeiro_configuracoes c WHERE c.empresa_id = _empresa), '{}'::jsonb),
  'limite_desconto', (SELECT pf.limite_desconto FROM public.user_roles r JOIN public.perfis pf ON pf.id = r.perfil_id WHERE r.user_id = auth.uid() AND r.empresa_id = _empresa LIMIT 1));
END $f$;
CREATE FUNCTION public.settings_admin(_empresa uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('configuracoes', 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 RETURN jsonb_build_object(
  'perfis', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'status', p.status, 'limite_desconto', p.limite_desconto) ORDER BY p.nome), '[]'::jsonb) FROM public.perfis p WHERE p.empresa_id = _empresa),
  'ultimo_pedido', jsonb_build_object(
   'entrada', (SELECT coalesce(max(p.numero), 0) FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'entrada'),
   'saida', (SELECT coalesce(max(p.numero), 0) FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida')),
  'categorias', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'tipo', c.tipo) ORDER BY c.nome), '[]'::jsonb) FROM public.categorias_financeiras c WHERE c.empresa_id = _empresa AND c.status = 'ativo'),
  'contas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.descricao) ORDER BY c.descricao), '[]'::jsonb) FROM public.contas_bancarias c WHERE c.empresa_id = _empresa AND c.status = 'ativo'));
END $f$;
CREATE FUNCTION public.settings_history(_empresa uuid, _limit integer, _offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('configuracoes', 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 RETURN jsonb_build_object(
  'total', (SELECT count(*) FROM public.auditoria a WHERE a.empresa_id = _empresa AND a.modulo = 'configuracoes'),
  'rows', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
   SELECT a.id, a.created_at, a.tabela, a.valores_anteriores AS antes, a.valores_posteriores AS depois,
    coalesce(nullif(pr.display_name, ''), CASE WHEN a.user_id IS NULL THEN 'Sistema' ELSE 'Usuário' END) AS responsavel
   FROM public.auditoria a LEFT JOIN public.profiles pr ON pr.id = a.user_id
   WHERE a.empresa_id = _empresa AND a.modulo = 'configuracoes'
   ORDER BY a.created_at DESC LIMIT least(greatest(coalesce(_limit, 20), 1), 100) OFFSET greatest(coalesce(_offset, 0), 0)) x), '[]'::jsonb));
END $f$;
CREATE FUNCTION public.notifications_summary(_empresa uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.configuracoes_empresa%ROWTYPE; v_hoje date := public.finance_today(); v jsonb := '{}'::jsonb;
 v_ent boolean; v_sai boolean; v_pag boolean; v_rec boolean;
BEGIN
 IF auth.uid() IS NULL OR _empresa IS NULL OR _empresa NOT IN (SELECT public.my_companies()) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 SELECT * INTO c FROM public.configuracoes_empresa x WHERE x.empresa_id = _empresa;
 IF NOT FOUND THEN RETURN v; END IF;
 v_ent := _empresa IN (SELECT public.allowed_companies('pedidos-entrada', 'visualizar'));
 v_sai := _empresa IN (SELECT public.allowed_companies('pedidos-saida', 'visualizar'));
 v_pag := _empresa IN (SELECT public.allowed_companies('contas-pagar', 'visualizar'));
 v_rec := _empresa IN (SELECT public.allowed_companies('contas-receber', 'visualizar'));
 IF c.notif_pedidos_confirmados THEN
  v := v || jsonb_build_object(
   'pedidos_entrada', CASE WHEN v_ent THEN (SELECT count(*) FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'entrada' AND p.status = 'confirmado') END,
   'pedidos_saida', CASE WHEN v_sai THEN (SELECT count(*) FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.status = 'confirmado') END);
 END IF;
 IF (c.notif_estoque_minimo OR c.notif_sem_estoque) AND _empresa IN (SELECT public.allowed_companies('estoque-atual', 'visualizar'))
  AND coalesce((SELECT e.controle_ativo FROM public.estoque_configuracoes e WHERE e.empresa_id = _empresa), true) THEN
  v := v || (WITH base AS (
    SELECT coalesce(e.quantidade, 0) AS qtd, p.estoque_minimo AS minimo FROM public.produtos p LEFT JOIN public.estoque_produtos e ON e.produto_id = p.id
    WHERE p.empresa_id = _empresa AND p.status = 'ativo')
   SELECT jsonb_build_object(
    'estoque_minimo', CASE WHEN c.notif_estoque_minimo THEN (SELECT count(*) FROM base b WHERE b.qtd > 0 AND b.minimo > 0 AND b.qtd < b.minimo) END,
    'sem_estoque', CASE WHEN c.notif_sem_estoque THEN (SELECT count(*) FROM base b WHERE b.qtd <= 0) END));
 END IF;
 IF c.notif_pagar_vencendo AND v_pag THEN
  v := v || jsonb_build_object('pagar_vencendo', (SELECT count(*) FROM public.financeiro_parcelas p WHERE p.empresa_id = _empresa AND p.tipo = 'pagar'
   AND p.status IN ('aberto','parcial') AND p.vencimento BETWEEN v_hoje AND v_hoje + c.notif_dias_pagar));
 END IF;
 IF c.notif_receber_vencendo AND v_rec THEN
  v := v || jsonb_build_object('receber_vencendo', (SELECT count(*) FROM public.financeiro_parcelas p WHERE p.empresa_id = _empresa AND p.tipo = 'receber'
   AND p.status IN ('aberto','parcial') AND p.vencimento BETWEEN v_hoje AND v_hoje + c.notif_dias_receber));
 END IF;
 IF c.notif_vencidas THEN
  v := v || jsonb_build_object(
   'pagar_vencidas', CASE WHEN v_pag THEN (SELECT count(*) FROM public.financeiro_parcelas p WHERE p.empresa_id = _empresa AND p.tipo = 'pagar' AND p.status IN ('aberto','parcial') AND p.vencimento < v_hoje) END,
   'receber_vencidas', CASE WHEN v_rec THEN (SELECT count(*) FROM public.financeiro_parcelas p WHERE p.empresa_id = _empresa AND p.tipo = 'receber' AND p.status IN ('aberto','parcial') AND p.vencimento < v_hoje) END);
 END IF;
 IF c.notif_inventarios AND _empresa IN (SELECT public.allowed_companies('inventario', 'visualizar')) THEN
  v := v || jsonb_build_object('inventarios', (SELECT count(*) FROM public.estoque_inventarios i WHERE i.empresa_id = _empresa AND i.status = 'em_contagem'));
 END IF;
 RETURN jsonb_strip_nulls(v) || jsonb_build_object('dias_pagar', c.notif_dias_pagar, 'dias_receber', c.notif_dias_receber);
END $f$;

-- ===== Writers =====
CREATE FUNCTION public.save_settings(_empresa uuid, _secao text, _dados jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE
 v_uid uuid := auth.uid(); v_mod text; v_tipo text; v_d jsonb; v_max bigint; v_ini bigint; v_ini_atual bigint;
 v_item jsonb; v_lim numeric; v_old numeric; v_nome text; v_ref uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 v_mod := CASE _secao WHEN 'geral' THEN 'configuracoes-gerais' WHEN 'documentos' THEN 'configuracoes-gerais' WHEN 'notificacoes' THEN 'configuracoes-gerais'
  WHEN 'relatorios' THEN 'configuracoes-gerais' WHEN 'pedidos' THEN 'configuracoes-pedidos' WHEN 'estoque' THEN 'configuracoes-estoque'
  WHEN 'financeiro' THEN 'configuracoes-financeiro' WHEN 'seguranca' THEN 'configuracoes-seguranca' WHEN 'personalizacao' THEN 'configuracoes-personalizacao' END;
 IF v_mod IS NULL THEN RAISE EXCEPTION 'Seção de configuração inválida.' USING ERRCODE = 'NX001'; END IF;
 IF _empresa IS NULL OR _empresa NOT IN (SELECT public.allowed_companies('configuracoes', 'visualizar'))
  OR _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'editar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para alterar estas configurações.' USING ERRCODE = '42501';
 END IF;
 IF _dados IS NULL OR jsonb_typeof(_dados) <> 'object' THEN RAISE EXCEPTION 'Dados de configuração inválidos.' USING ERRCODE = 'NX001'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('configuracoes:' || _empresa::text, 0));
 INSERT INTO public.configuracoes_empresa(empresa_id) VALUES (_empresa) ON CONFLICT DO NOTHING;
 INSERT INTO public.pedido_configuracoes(empresa_id, tipo) VALUES (_empresa, 'entrada'), (_empresa, 'saida') ON CONFLICT DO NOTHING;
 INSERT INTO public.financeiro_configuracoes(empresa_id, tipo) VALUES (_empresa, 'pagar'), (_empresa, 'receber') ON CONFLICT DO NOTHING;
 INSERT INTO public.estoque_configuracoes(empresa_id) VALUES (_empresa) ON CONFLICT DO NOTHING;
 BEGIN
  IF _secao IN ('geral','notificacoes','relatorios','seguranca','personalizacao') THEN
   v_d := public.settings_pick(_dados, CASE _secao
    WHEN 'geral' THEN ARRAY['nome_sistema','logo_path']
    WHEN 'notificacoes' THEN ARRAY['notif_pedidos_confirmados','notif_estoque_minimo','notif_sem_estoque','notif_pagar_vencendo','notif_receber_vencendo','notif_vencidas','notif_inventarios','notif_dias_pagar','notif_dias_receber']
    WHEN 'relatorios' THEN ARRAY['rel_periodo','rel_linhas','rel_formato','rel_totais','rel_logo','rel_cabecalho','rel_rodape']
    WHEN 'seguranca' THEN ARRAY['sessao_inatividade_min','sessao_unica','senha_minimo','senha_maiuscula','senha_simbolo']
    ELSE ARRAY['cor_principal'] END);
   IF coalesce(v_d ->> 'logo_path', '') <> '' AND (v_d ->> 'logo_path') !~ ('^' || _empresa::text || '/logo-[0-9]{1,15}\.(png|jpg)$') THEN
    RAISE EXCEPTION 'Logotipo inválido.' USING ERRCODE = 'NX001';
   END IF;
   UPDATE public.configuracoes_empresa c SET (nome_sistema, logo_path, cor_principal, notif_pedidos_confirmados, notif_estoque_minimo, notif_sem_estoque,
     notif_pagar_vencendo, notif_receber_vencendo, notif_vencidas, notif_inventarios, notif_dias_pagar, notif_dias_receber,
     sessao_inatividade_min, sessao_unica, senha_minimo, senha_maiuscula, senha_simbolo, rel_periodo, rel_linhas, rel_formato, rel_totais, rel_logo, rel_cabecalho, rel_rodape)
    = (SELECT x.nome_sistema, x.logo_path, x.cor_principal, x.notif_pedidos_confirmados, x.notif_estoque_minimo, x.notif_sem_estoque,
     x.notif_pagar_vencendo, x.notif_receber_vencendo, x.notif_vencidas, x.notif_inventarios, x.notif_dias_pagar, x.notif_dias_receber,
     x.sessao_inatividade_min, x.sessao_unica, x.senha_minimo, x.senha_maiuscula, x.senha_simbolo, x.rel_periodo, x.rel_linhas, x.rel_formato, x.rel_totais, x.rel_logo, x.rel_cabecalho, x.rel_rodape
     FROM jsonb_populate_record(NULL::public.configuracoes_empresa, to_jsonb(c) || v_d) x), atualizado_por = v_uid
   WHERE c.empresa_id = _empresa;
  ELSIF _secao IN ('pedidos','documentos') THEN
   FOREACH v_tipo IN ARRAY ARRAY['entrada','saida'] LOOP
    IF jsonb_typeof(_dados -> v_tipo) = 'object' THEN
     v_d := public.settings_pick(_dados -> v_tipo, CASE WHEN _secao = 'pedidos'
      THEN ARRAY['prefixo','numero_inicial','permitir_desconto','permitir_acrescimo','permitir_reabrir','permitir_cancelar_concluido']
      ELSE ARRAY['digitos','observacoes_padrao'] END);
     IF v_d ? 'numero_inicial' THEN
      v_ini := (v_d ->> 'numero_inicial')::bigint;
      SELECT c.numero_inicial INTO v_ini_atual FROM public.pedido_configuracoes c WHERE c.empresa_id = _empresa AND c.tipo = v_tipo;
      SELECT coalesce(max(p.numero), 0) INTO v_max FROM public.pedidos p WHERE p.empresa_id = _empresa AND p.tipo = v_tipo;
      IF v_ini IS DISTINCT FROM v_ini_atual AND v_ini <= v_max THEN
       RAISE EXCEPTION 'Já existem pedidos de % até o nº %. Informe um número inicial maior que % ou mantenha o atual (%).',
        CASE WHEN v_tipo = 'entrada' THEN 'entrada' ELSE 'saída' END, v_max, v_max, v_ini_atual USING ERRCODE = 'NX001';
      END IF;
     END IF;
     UPDATE public.pedido_configuracoes c SET (prefixo, digitos, numero_inicial, observacoes_padrao, permitir_desconto, permitir_acrescimo, permitir_reabrir, permitir_cancelar_concluido)
      = (SELECT x.prefixo, x.digitos, x.numero_inicial, x.observacoes_padrao, x.permitir_desconto, x.permitir_acrescimo, x.permitir_reabrir, x.permitir_cancelar_concluido
       FROM jsonb_populate_record(NULL::public.pedido_configuracoes, to_jsonb(c) || v_d) x), atualizado_por = v_uid
     WHERE c.empresa_id = _empresa AND c.tipo = v_tipo;
    END IF;
   END LOOP;
   IF _secao = 'pedidos' AND jsonb_typeof(_dados -> 'limites') = 'array' THEN
    FOR v_item IN SELECT e.value FROM jsonb_array_elements(_dados -> 'limites') e LOOP
     v_ref := (v_item ->> 'perfil_id')::uuid;
     v_lim := nullif(v_item ->> 'limite_desconto', '')::numeric;
     SELECT p.limite_desconto, p.nome INTO v_old, v_nome FROM public.perfis p WHERE p.id = v_ref AND p.empresa_id = _empresa FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Perfil de acesso não encontrado.' USING ERRCODE = 'NX001'; END IF;
     IF v_lim IS DISTINCT FROM v_old THEN
      UPDATE public.perfis SET limite_desconto = v_lim WHERE id = v_ref;
      INSERT INTO public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
      VALUES (_empresa, v_uid, 'update', 'configuracoes', 'perfis', v_ref,
       jsonb_build_object('perfil', v_nome, 'limite_desconto', v_old), jsonb_build_object('perfil', v_nome, 'limite_desconto', v_lim));
     END IF;
    END LOOP;
   END IF;
  ELSIF _secao = 'estoque' THEN
   PERFORM public.stock_lock(_empresa);
   v_d := public.settings_pick(_dados, ARRAY['controle_ativo','permitir_estoque_negativo','permitir_movimentacao_manual','permitir_transferencia','estoque_minimo_padrao','estoque_maximo_padrao']);
   IF (v_d ->> 'permitir_estoque_negativo') = 'false' AND EXISTS (SELECT 1 FROM public.estoque_saldos s WHERE s.empresa_id = _empresa AND s.quantidade < 0) THEN
    RAISE EXCEPTION 'Existem produtos com saldo negativo. Regularize os saldos antes de bloquear o estoque negativo.' USING ERRCODE = 'NX001';
   END IF;
   UPDATE public.estoque_configuracoes c SET (controle_ativo, permitir_estoque_negativo, permitir_movimentacao_manual, permitir_transferencia, estoque_minimo_padrao, estoque_maximo_padrao)
    = (SELECT x.controle_ativo, x.permitir_estoque_negativo, x.permitir_movimentacao_manual, x.permitir_transferencia, x.estoque_minimo_padrao, x.estoque_maximo_padrao
     FROM jsonb_populate_record(NULL::public.estoque_configuracoes, to_jsonb(c) || v_d) x), atualizado_por = v_uid
   WHERE c.empresa_id = _empresa;
  ELSE
   PERFORM public.finance_lock(_empresa);
   FOREACH v_tipo IN ARRAY ARRAY['pagar','receber'] LOOP
    IF jsonb_typeof(_dados -> v_tipo) = 'object' THEN
     v_d := public.settings_pick(_dados -> v_tipo, ARRAY['categoria_padrao_id','conta_padrao_id','permitir_baixa_parcial','permitir_alterar_vencimento','permitir_juros','permitir_multa','permitir_desconto','juros_padrao','multa_padrao','tolerancia']);
     IF v_d ? 'categoria_padrao_id' THEN
      v_ref := nullif(v_d ->> 'categoria_padrao_id', '')::uuid;
      v_d := v_d || jsonb_build_object('categoria_padrao_id', v_ref);
      IF v_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categorias_financeiras c WHERE c.id = v_ref AND c.empresa_id = _empresa AND c.status = 'ativo'
       AND c.tipo = CASE WHEN v_tipo = 'pagar' THEN 'despesa' ELSE 'receita' END) THEN
       RAISE EXCEPTION 'Selecione uma categoria ativa de % como padrão.', CASE WHEN v_tipo = 'pagar' THEN 'despesa' ELSE 'receita' END USING ERRCODE = 'NX001';
      END IF;
     END IF;
     IF v_d ? 'conta_padrao_id' THEN
      v_ref := nullif(v_d ->> 'conta_padrao_id', '')::uuid;
      v_d := v_d || jsonb_build_object('conta_padrao_id', v_ref);
      IF v_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.contas_bancarias c WHERE c.id = v_ref AND c.empresa_id = _empresa AND c.status = 'ativo') THEN
       RAISE EXCEPTION 'Selecione uma conta bancária ativa como padrão.' USING ERRCODE = 'NX001';
      END IF;
     END IF;
     UPDATE public.financeiro_configuracoes c SET (categoria_padrao_id, conta_padrao_id, permitir_baixa_parcial, permitir_alterar_vencimento, permitir_juros, permitir_multa, permitir_desconto, juros_padrao, multa_padrao, tolerancia)
      = (SELECT x.categoria_padrao_id, x.conta_padrao_id, x.permitir_baixa_parcial, x.permitir_alterar_vencimento, x.permitir_juros, x.permitir_multa, x.permitir_desconto, x.juros_padrao, x.multa_padrao, x.tolerancia
       FROM jsonb_populate_record(NULL::public.financeiro_configuracoes, to_jsonb(c) || v_d) x), atualizado_por = v_uid
     WHERE c.empresa_id = _empresa AND c.tipo = v_tipo;
    END IF;
   END LOOP;
  END IF;
 EXCEPTION WHEN check_violation OR not_null_violation OR invalid_text_representation OR numeric_value_out_of_range OR string_data_right_truncation OR foreign_key_violation OR datatype_mismatch THEN
  RAISE EXCEPTION 'Valor inválido nas configurações. Confira os campos informados.' USING ERRCODE = 'NX001';
 END;
END $f$;
CREATE FUNCTION public.save_my_preferences(_prefs jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v jsonb := '{}'::jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.' USING ERRCODE = '42501'; END IF;
 IF _prefs IS NULL OR jsonb_typeof(_prefs) <> 'object' THEN RAISE EXCEPTION 'Preferências inválidas.' USING ERRCODE = 'NX001'; END IF;
 IF _prefs ? 'tema' THEN
  IF coalesce(_prefs ->> 'tema', '') NOT IN ('claro','escuro','sistema') THEN RAISE EXCEPTION 'Tema inválido.' USING ERRCODE = 'NX001'; END IF;
  v := v || jsonb_build_object('tema', _prefs ->> 'tema');
 END IF;
 IF _prefs ? 'densidade' THEN
  IF coalesce(_prefs ->> 'densidade', '') NOT IN ('confortavel','compacta') THEN RAISE EXCEPTION 'Densidade inválida.' USING ERRCODE = 'NX001'; END IF;
  v := v || jsonb_build_object('densidade', _prefs ->> 'densidade');
 END IF;
 IF _prefs ? 'dashboard_ocultos' THEN
  IF jsonb_typeof(_prefs -> 'dashboard_ocultos') <> 'array' OR EXISTS (SELECT 1 FROM jsonb_array_elements(_prefs -> 'dashboard_ocultos') e
   WHERE jsonb_typeof(e.value) <> 'string' OR (e.value #>> '{}') NOT IN ('vendas','compras','receber','pagar','estoque','saldo','fluxo')) THEN
   RAISE EXCEPTION 'Blocos do painel inválidos.' USING ERRCODE = 'NX001';
  END IF;
  v := v || jsonb_build_object('dashboard_ocultos', _prefs -> 'dashboard_ocultos');
 END IF;
 UPDATE public.profiles p SET preferences = coalesce(p.preferences, '{}'::jsonb) || v WHERE p.id = auth.uid() RETURNING p.preferences INTO v;
 RETURN v;
END $f$;

REVOKE EXECUTE ON FUNCTION public.settings_audit(), public.settings_seed(), public.settings_pick(jsonb, text[]),
 public.settings_order_check(uuid, text, jsonb, numeric, numeric, numeric), public.settings_status_check(uuid, uuid, text, text, text),
 public.settings_settle_check(uuid, text, numeric, numeric, numeric), public.settings_tolerance(uuid, text), public.settings_partial(uuid, text),
 public.settings_due_check(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.settings_read(uuid), public.settings_admin(uuid), public.settings_history(uuid, integer, integer),
 public.notifications_summary(uuid), public.save_settings(uuid, text, jsonb), public.save_my_preferences(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settings_read(uuid), public.settings_admin(uuid), public.settings_history(uuid, integer, integer),
 public.notifications_summary(uuid), public.save_settings(uuid, text, jsonb), public.save_my_preferences(jsonb) TO authenticated, service_role;

-- ===== Logo files: readable by the company's users, written by who may change general settings =====
CREATE POLICY empresa_logos_read ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id = 'empresa-logos' AND (storage.foldername(name))[1] IN (SELECT public.my_companies()::text));
CREATE POLICY empresa_logos_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id = 'empresa-logos' AND (storage.foldername(name))[1] IN (SELECT public.allowed_companies('configuracoes-gerais', 'editar')::text));
CREATE POLICY empresa_logos_delete ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id = 'empresa-logos' AND (storage.foldername(name))[1] IN (SELECT public.allowed_companies('configuracoes-gerais', 'editar')::text));