CREATE FUNCTION public.catalog_document_valid(v text, kind text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE total int; d int; i int; weights int[];
BEGIN
 IF v='' THEN RETURN true; END IF;
 IF (kind='fisica' AND v !~ '^[0-9]{11}$') OR (kind='juridica' AND v !~ '^[0-9]{14}$') OR kind NOT IN ('fisica','juridica') THEN RETURN false; END IF;
 IF v=repeat(substr(v,1,1),length(v)) THEN RETURN false; END IF;
 IF kind='fisica' THEN
  FOR d IN 10..11 LOOP total=0; FOR i IN 1..d-1 LOOP total=total+substr(v,i,1)::int*(d+1-i); END LOOP; total=(total*10)%11; IF total=10 THEN total=0; END IF; IF total<>substr(v,d,1)::int THEN RETURN false; END IF; END LOOP;
 ELSE
  FOR d IN 13..14 LOOP weights=CASE WHEN d=13 THEN ARRAY[5,4,3,2,9,8,7,6,5,4,3,2] ELSE ARRAY[6,5,4,3,2,9,8,7,6,5,4,3,2] END; total=0; FOR i IN 1..d-1 LOOP total=total+substr(v,i,1)::int*weights[i]; END LOOP; total=total%11; IF total<2 THEN total=0; ELSE total=11-total; END IF; IF total<>substr(v,d,1)::int THEN RETURN false; END IF; END LOOP;
 END IF; RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.catalog_document_valid(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.catalog_document_valid(text,text) TO authenticated,service_role;

DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['clientes','fornecedores'] LOOP
 EXECUTE format('CREATE TABLE public.%I (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 tipo_pessoa text NOT NULL DEFAULT ''juridica'' CHECK(tipo_pessoa IN (''fisica'',''juridica'')),
 nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 2 AND 200), nome_fantasia text NOT NULL DEFAULT '''' CHECK(length(nome_fantasia)<=200),
 cpf_cnpj text NOT NULL DEFAULT '''', inscricao_estadual text NOT NULL DEFAULT '''' CHECK(length(inscricao_estadual)<=30),
 telefone text NOT NULL DEFAULT '''' CHECK(length(telefone)<=30), email text NOT NULL DEFAULT '''' CHECK(length(email)<=254 AND (email='''' OR email ~ ''^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'')),
 cep text NOT NULL DEFAULT '''' CHECK(cep='''' OR cep ~ ''^[0-9]{8}$''), endereco text NOT NULL DEFAULT '''' CHECK(length(endereco)<=200),
 numero text NOT NULL DEFAULT '''' CHECK(length(numero)<=20), complemento text NOT NULL DEFAULT '''' CHECK(length(complemento)<=100), bairro text NOT NULL DEFAULT '''' CHECK(length(bairro)<=100),
 cidade text NOT NULL DEFAULT '''' CHECK(length(cidade)<=100), uf text NOT NULL DEFAULT '''' CHECK(uf='''' OR uf IN (''AC'',''AL'',''AP'',''AM'',''BA'',''CE'',''DF'',''ES'',''GO'',''MA'',''MT'',''MS'',''MG'',''PA'',''PB'',''PR'',''PE'',''PI'',''RJ'',''RN'',''RS'',''RO'',''RR'',''SC'',''SP'',''SE'',''TO'')),
 observacoes text NOT NULL DEFAULT '''' CHECK(length(observacoes)<=4000), status text NOT NULL DEFAULT ''ativo'' CHECK(status IN (''ativo'',''inativo'')),
 dados_fiscais jsonb NOT NULL DEFAULT ''{}''::jsonb CHECK(jsonb_typeof(dados_fiscais)=''object'' AND octet_length(dados_fiscais::text)<=16000),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,empresa_id), CHECK(public.catalog_document_valid(cpf_cnpj,tipo_pessoa)))',t);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE UNIQUE INDEX %I ON public.%I(empresa_id,cpf_cnpj) WHERE cpf_cnpj<>''''',t||'_document_unique',t);
END LOOP; END $$;

CREATE TABLE public.categorias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 2 AND 100), descricao text NOT NULL DEFAULT '' CHECK(length(descricao)<=500),
 categoria_pai_id uuid, status text NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,empresa_id),
 CHECK(categoria_pai_id IS NULL OR categoria_pai_id<>id), FOREIGN KEY(categoria_pai_id,empresa_id) REFERENCES public.categorias(id,empresa_id) ON DELETE RESTRICT);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.categorias TO authenticated;
GRANT ALL ON public.categorias TO service_role;
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX categorias_name_unique ON public.categorias(empresa_id,lower(nome),coalesce(categoria_pai_id,'00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX categorias_parent_idx ON public.categorias(categoria_pai_id,empresa_id);

CREATE TABLE public.unidades_medida (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 unidade text NOT NULL CHECK(length(trim(unidade)) BETWEEN 1 AND 10), descricao text NOT NULL CHECK(length(trim(descricao)) BETWEEN 2 AND 100),
 simbolo text NOT NULL DEFAULT '' CHECK(length(simbolo)<=10), status text NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,empresa_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.unidades_medida TO authenticated;
GRANT ALL ON public.unidades_medida TO service_role;
ALTER TABLE public.unidades_medida ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX unidades_code_unique ON public.unidades_medida(empresa_id,lower(unidade));

CREATE TABLE public.produtos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 codigo_interno text NOT NULL CHECK(length(trim(codigo_interno)) BETWEEN 1 AND 50), codigo_barras text NOT NULL DEFAULT '' CHECK(length(codigo_barras)<=50),
 descricao text NOT NULL CHECK(length(trim(descricao)) BETWEEN 2 AND 200), descricao_reduzida text NOT NULL DEFAULT '' CHECK(length(descricao_reduzida)<=60),
 categoria_id uuid, unidade_medida_id uuid,
 preco_custo numeric(15,2) NOT NULL DEFAULT 0 CHECK(preco_custo>=0 AND preco_custo<=9999999999999.99),
 preco_venda numeric(15,2) NOT NULL DEFAULT 0 CHECK(preco_venda>=0 AND preco_venda<=9999999999999.99),
 estoque_minimo numeric(15,3) NOT NULL DEFAULT 0 CHECK(estoque_minimo>=0 AND estoque_minimo<=999999999999.999),
 estoque_maximo numeric(15,3) NOT NULL DEFAULT 0 CHECK(estoque_maximo>=estoque_minimo AND estoque_maximo<=999999999999.999),
 observacoes text NOT NULL DEFAULT '' CHECK(length(observacoes)<=4000), status text NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','inativo')),
 dados_fiscais jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(dados_fiscais)='object' AND octet_length(dados_fiscais::text)<=16000),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,empresa_id),
 FOREIGN KEY(categoria_id,empresa_id) REFERENCES public.categorias(id,empresa_id) ON DELETE RESTRICT,
 FOREIGN KEY(unidade_medida_id,empresa_id) REFERENCES public.unidades_medida(id,empresa_id) ON DELETE RESTRICT);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.produtos TO authenticated;
GRANT ALL ON public.produtos TO service_role;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX produtos_code_unique ON public.produtos(empresa_id,lower(codigo_interno));
CREATE UNIQUE INDEX produtos_barcode_unique ON public.produtos(empresa_id,codigo_barras) WHERE codigo_barras<>'';
CREATE INDEX produtos_category_idx ON public.produtos(categoria_id,empresa_id);
CREATE INDEX produtos_unit_idx ON public.produtos(unidade_medida_id,empresa_id);

CREATE TABLE public.formas_pagamento (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 nome text NOT NULL CHECK(length(trim(nome)) BETWEEN 2 AND 100),
 tipo text NOT NULL DEFAULT 'outros' CHECK(tipo IN ('dinheiro','pix','debito','credito','boleto','transferencia','deposito','outros')),
 gera_movimento_financeiro boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','inativo')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,empresa_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.formas_pagamento TO authenticated;
GRANT ALL ON public.formas_pagamento TO service_role;
ALTER TABLE public.formas_pagamento ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX formas_name_unique ON public.formas_pagamento(empresa_id,lower(nome));

CREATE TABLE public.contas_bancarias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE RESTRICT,
 banco text NOT NULL DEFAULT '' CHECK(length(banco)<=100), agencia text NOT NULL DEFAULT '' CHECK(length(agencia)<=20),
 conta text NOT NULL DEFAULT '' CHECK(length(conta)<=30), digito text NOT NULL DEFAULT '' CHECK(length(digito)<=5),
 descricao text NOT NULL CHECK(length(trim(descricao)) BETWEEN 2 AND 100),
 tipo text NOT NULL DEFAULT 'corrente' CHECK(tipo IN ('corrente','poupanca','caixa','carteira','outros')),
 saldo_inicial numeric(15,2) NOT NULL DEFAULT 0 CHECK(saldo_inicial BETWEEN -9999999999999.99 AND 9999999999999.99), data_saldo_inicial date,
 status text NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','inativo')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,empresa_id), CHECK(saldo_inicial=0 OR data_saldo_inicial IS NOT NULL));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.contas_bancarias TO authenticated;
GRANT ALL ON public.contas_bancarias TO service_role;
ALTER TABLE public.contas_bancarias ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX contas_description_unique ON public.contas_bancarias(empresa_id,lower(descricao));
COMMENT ON COLUMN public.contas_bancarias.saldo_inicial IS 'Opening balance only. Future current balance = opening balance + posted financial movements. Never store current balance here.';
COMMENT ON COLUMN public.produtos.dados_fiscais IS 'Reserved for future fiscal information. No fiscal behavior in the catalog module.';

CREATE FUNCTION public.catalog_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.empresa_id<>OLD.empresa_id OR NEW.id<>OLD.id) THEN RAISE EXCEPTION 'A empresa e a identidade do registro não podem ser alteradas' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='categorias' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.empresa_id::text,0));
  IF NEW.categoria_pai_id IS NOT NULL AND EXISTS (
   WITH RECURSIVE parents AS (
    SELECT id,categoria_pai_id FROM public.categorias WHERE id=NEW.categoria_pai_id AND empresa_id=NEW.empresa_id
    UNION SELECT c.id,c.categoria_pai_id FROM public.categorias c JOIN parents p ON c.id=p.categoria_pai_id WHERE c.empresa_id=NEW.empresa_id
   ) SELECT 1 FROM parents WHERE id=NEW.id
  ) THEN RAISE EXCEPTION 'A hierarquia de categorias não pode conter ciclos' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.catalog_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_guard() TO service_role;

CREATE FUNCTION public.catalog_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE before_row jsonb; after_row jsonb; row_data jsonb;
BEGIN
 IF TG_OP<>'INSERT' THEN before_row=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN after_row=to_jsonb(NEW); END IF;
 row_data=coalesce(after_row,before_row);
 INSERT INTO public.auditoria(empresa_id,user_id,acao,modulo,tabela,registro_id,valores_anteriores,valores_posteriores)
 VALUES((row_data->>'empresa_id')::uuid,auth.uid(),lower(TG_OP),'cadastros',TG_TABLE_NAME,(row_data->>'id')::uuid,before_row,after_row);
 RETURN coalesce(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION public.catalog_audit() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_audit() TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
DO $$ DECLARE t text; m text; field text; BEGIN
 FOREACH t IN ARRAY ARRAY['clientes','fornecedores','categorias','unidades_medida','produtos','formas_pagamento','contas_bancarias'] LOOP
  m=CASE t WHEN 'unidades_medida' THEN 'unidades' WHEN 'formas_pagamento' THEN 'formas-pagamento' WHEN 'contas_bancarias' THEN 'contas-bancarias' ELSE t END;
  EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (empresa_id IN (SELECT public.allowed_companies(%L,''visualizar'')))',t||'_read',t,m);
  EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (empresa_id IN (SELECT public.allowed_companies(%L,''criar'')))',t||'_create',t,m);
  EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (empresa_id IN (SELECT public.allowed_companies(%L,''editar''))) WITH CHECK (empresa_id IN (SELECT public.allowed_companies(%L,''editar'')))',t||'_edit',t,m,m);
  EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (empresa_id IN (SELECT public.allowed_companies(%L,''excluir'')))',t||'_delete',t,m);
  EXECUTE format('CREATE INDEX %I ON public.%I(empresa_id,created_at DESC)',t||'_company_date_idx',t);
  EXECUTE format('CREATE INDEX %I ON public.%I(empresa_id,status)',t||'_company_status_idx',t);
  field=CASE WHEN t IN ('produtos','unidades_medida','contas_bancarias') THEN 'descricao' ELSE 'nome' END;
  EXECUTE format('CREATE INDEX %I ON public.%I(empresa_id,%I,id)',t||'_company_name_idx',t,field);
  EXECUTE format('CREATE INDEX %I ON public.%I USING gin(%I gin_trgm_ops)',t||'_search_idx',t,field);
  EXECUTE format('CREATE TRIGGER catalog_guard BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.catalog_guard()',t);
  EXECUTE format('CREATE TRIGGER catalog_touch BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()',t);
  EXECUTE format('CREATE TRIGGER catalog_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.catalog_audit()',t);
 END LOOP;
END $$;
CREATE INDEX clientes_document_search_idx ON public.clientes USING gin(cpf_cnpj gin_trgm_ops);
CREATE INDEX fornecedores_document_search_idx ON public.fornecedores USING gin(cpf_cnpj gin_trgm_ops);
CREATE INDEX produtos_code_search_idx ON public.produtos USING gin(codigo_interno gin_trgm_ops);
CREATE INDEX produtos_barcode_search_idx ON public.produtos USING gin(codigo_barras gin_trgm_ops);
