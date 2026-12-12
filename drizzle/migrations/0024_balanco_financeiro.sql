-- Investment flag: an expense category (and its subcategories) reported apart from ordinary expenses.
ALTER TABLE public.categorias_financeiras ADD COLUMN investimento boolean NOT NULL DEFAULT false;
ALTER TABLE public.categorias_financeiras ADD CONSTRAINT categorias_financeiras_investimento_ck CHECK (NOT investimento OR tipo = 'despesa');

DO $mig$
DECLARE v_def text; v_pair text[];
 v_pairs text[][] := ARRAY[
  ARRAY[$a$ v_status text := coalesce(_dados ->> 'status', 'ativo');$a$,
        $b$ v_status text := coalesce(_dados ->> 'status', 'ativo');
 v_inv boolean := coalesce((_dados ->> 'investimento')::boolean, false);$b$],
  ARRAY[$a$ IF v_status NOT IN ('ativo','inativo') THEN$a$,
        $b$ IF v_inv AND v_tipo <> 'despesa' THEN RAISE EXCEPTION 'Somente categorias de despesa podem ser marcadas como investimento.' USING ERRCODE = 'NX001'; END IF;
 IF v_status NOT IN ('ativo','inativo') THEN$b$],
  ARRAY[$a$categoria_pai_id, descricao, status)$a$, $b$categoria_pai_id, descricao, status, investimento)$b$],
  ARRAY[$a$v_pai, v_desc, v_status) RETURNING$a$, $b$v_pai, v_desc, v_status, v_inv) RETURNING$b$],
  ARRAY[$a$descricao = v_desc, status = v_status WHERE c.id = _id$a$,
        $b$descricao = v_desc, status = v_status, investimento = CASE WHEN _dados ? 'investimento' THEN v_inv ELSE c.investimento END WHERE c.id = _id$b$]
 ];
BEGIN
 v_def := pg_get_functiondef('public.save_finance_category(uuid, uuid, jsonb)'::regprocedure);
 FOREACH v_pair SLICE 1 IN ARRAY v_pairs LOOP
  IF position(v_pair[1] IN v_def) = 0 THEN RAISE EXCEPTION 'Trecho esperado não encontrado em save_finance_category: %', v_pair[1]; END IF;
  v_def := replace(v_def, v_pair[1], v_pair[2]);
 END LOOP;
 EXECUTE v_def;
END $mig$;

-- One classified row per realized movement: the single source for indicators, charts and detail of the balance report.
-- Receipts and payments count on the movement date; a reversal counts as a negative value on the reversal date;
-- a transfer is counted once (debit leg), never as revenue or expense.
CREATE FUNCTION public.report_balance_base(_empresa uuid, _de date, _ate date, _f jsonb)
RETURNS TABLE (id uuid, ordem bigint, data date, grupo text, estorno boolean, valor numeric, descricao text,
 raiz_id uuid, categoria text, sub_id uuid, subcategoria text, conta text, parceiro text, documento text,
 titulo_id uuid, titulo_tipo text, titulo_numero bigint, origem_conta text, destino_conta text)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 WITH RECURSIVE cat AS (
  SELECT c.id, c.id AS raiz_id, c.nome AS raiz_nome, NULL::uuid AS sub_id, NULL::text AS sub_nome, c.investimento AS inv, ARRAY[c.id] AS caminho
  FROM public.categorias_financeiras c WHERE c.empresa_id = _empresa AND c.categoria_pai_id IS NULL
  UNION ALL
  SELECT c.id, p.raiz_id, p.raiz_nome, c.id, CASE WHEN p.sub_nome IS NULL THEN c.nome ELSE p.sub_nome || ' › ' || c.nome END,
   p.inv OR c.investimento, p.caminho || c.id
  FROM public.categorias_financeiras c JOIN cat p ON c.categoria_pai_id = p.id
  WHERE c.empresa_id = _empresa AND cardinality(p.caminho) < 30
 ), f AS (
  SELECT nullif(_f->>'conta', '')::uuid AS conta,
   coalesce(nullif(_f->>'sub', '')::uuid, nullif(_f->>'categoria', '')::uuid) AS categoria,
   nullif(_f->>'tipo', '') AS tipo, nullif(_f->>'status', '') AS situacao,
   nullif(_f->>'dg', '') AS dg, nullif(_f->>'dr', '') AS dr, nullif(_f->>'ds', '') AS ds,
   '%' || replace(replace(replace(nullif(btrim(_f->>'q'), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS q
 ), mv AS (
  SELECT m.id, m.ordem, m.data_movimento AS data,
   CASE WHEN m.origem = 'transferencia' THEN 'transferencia' WHEN m.origem = 'baixa_receber' THEN 'receita'
    WHEN coalesce(cat.inv, false) THEN 'investimento' ELSE 'despesa' END AS grupo,
   m.estorno_de IS NOT NULL AS estorno,
   CASE WHEN m.origem = 'baixa_receber' THEN m.sentido * m.valor
    WHEN m.origem = 'baixa_pagar' THEN -m.sentido * m.valor
    WHEN m.estorno_de IS NULL THEN m.valor ELSE -m.valor END AS valor,
   m.descricao, cat.raiz_id, coalesce(cat.raiz_nome, 'Sem categoria') AS categoria, cat.sub_id, cat.sub_nome AS subcategoria,
   CASE WHEN tr.id IS NULL THEN cb.descricao ELSE tr.conta_origem_nome || ' → ' || tr.conta_destino_nome END AS conta,
   coalesce(b.parceiro_nome, '') AS parceiro,
   CASE WHEN tr.id IS NOT NULL THEN 'Transferência nº ' || tr.numero
    ELSE 'Conta nº ' || t.numero || ' · parcela ' || b.parcela_numero || '/' || t.quantidade_parcelas
     || CASE WHEN coalesce(t.documento, '') <> '' THEN ' · ' || t.documento ELSE '' END END AS documento,
   t.id AS titulo_id, t.tipo AS titulo_tipo, t.numero AS titulo_numero,
   tr.conta_origem_nome AS origem_conta, tr.conta_destino_nome AS destino_conta
  FROM public.financeiro_movimentos m
  CROSS JOIN f
  JOIN public.contas_bancarias cb ON cb.id = m.conta_bancaria_id
  LEFT JOIN cat ON cat.id = m.categoria_id
  LEFT JOIN public.financeiro_baixas b ON b.id = m.baixa_id
  LEFT JOIN public.financeiro_titulos t ON t.id = b.titulo_id
  LEFT JOIN public.financeiro_transferencias tr ON tr.id = m.transferencia_id
  WHERE m.empresa_id = _empresa AND m.data_movimento BETWEEN _de AND _ate
   -- A transfer has a debit and a credit: only the debit leg (and its reversal) is counted.
   AND (m.transferencia_id IS NULL OR m.sentido = CASE WHEN m.estorno_de IS NULL THEN -1 ELSE 1 END)
   AND (f.conta IS NULL OR CASE WHEN tr.id IS NULL THEN m.conta_bancaria_id = f.conta
        ELSE f.conta IN (tr.conta_origem_id, tr.conta_destino_id) END)
   AND (f.categoria IS NULL OR f.categoria = ANY (cat.caminho))
   AND (f.situacao IS NULL OR t.status = f.situacao)
 )
 SELECT mv.* FROM mv CROSS JOIN f
 WHERE (f.tipo IS NULL OR mv.grupo = f.tipo)
  AND (f.dg IS NULL OR mv.grupo = f.dg)
  AND (f.dr IS NULL OR CASE WHEN f.dr = '-' THEN mv.raiz_id IS NULL ELSE mv.raiz_id = f.dr::uuid END)
  AND (f.ds IS NULL OR CASE WHEN f.ds = '-' THEN mv.sub_id IS NULL ELSE mv.sub_id = f.ds::uuid END)
  AND (f.q IS NULL OR mv.descricao ILIKE f.q OR mv.parceiro ILIKE f.q OR mv.documento ILIKE f.q
   OR mv.categoria ILIKE f.q OR coalesce(mv.subcategoria, '') ILIKE f.q OR mv.conta ILIKE f.q)
$$;

-- Summary of the balance report: indicators, comparison, categories, transfers and evolution, all from the same base.
CREATE FUNCTION public.report_balance(_empresa uuid, _filtros jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 f jsonb := coalesce(_filtros, '{}'::jsonb) - 'dg' - 'dr' - 'ds' - 'q';
 v_de date := nullif(f->>'de', '')::date;
 v_ate date := nullif(f->>'ate', '')::date;
 v_comp text := coalesce(nullif(f->>'comp', ''), 'anterior');
 v_unit text := coalesce(nullif(f->>'visao', ''), 'month');
 v_ade date; v_aate date; v_res jsonb;
BEGIN
 IF coalesce(auth.jwt()->>'role', current_setting('role', true), '') <> 'service_role'
  AND _empresa NOT IN (SELECT public.allowed_companies('relatorios-gerenciais', 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar este relatório.' USING ERRCODE = '42501';
 END IF;
 IF v_de IS NULL OR v_ate IS NULL OR v_ate < v_de THEN RAISE EXCEPTION 'Informe um período válido.' USING ERRCODE = 'NX001'; END IF;
 IF v_ate - v_de > 3660 THEN RAISE EXCEPTION 'O período máximo do balanço é de 10 anos.' USING ERRCODE = 'NX001'; END IF;
 IF v_unit NOT IN ('day', 'week', 'month') THEN v_unit := 'month'; END IF;
 -- Keeps the evolution chart readable on long periods.
 IF (v_unit = 'day' AND v_ate - v_de > 366) OR (v_unit = 'week' AND v_ate - v_de > 1100) THEN v_unit := 'month'; END IF;
 IF v_comp = 'ano' THEN
  v_ade := (v_de - interval '1 year')::date; v_aate := (v_ate - interval '1 year')::date;
 ELSE
  v_comp := 'anterior'; v_aate := v_de - 1; v_ade := v_de - (v_ate - v_de + 1);
 END IF;
 WITH cur AS MATERIALIZED (SELECT * FROM public.report_balance_base(_empresa, v_de, v_ate, f)),
 ant AS MATERIALIZED (SELECT * FROM public.report_balance_base(_empresa, v_ade, v_aate, f)),
 tc AS (SELECT coalesce(sum(valor) FILTER (WHERE grupo = 'receita'), 0) AS r, coalesce(sum(valor) FILTER (WHERE grupo = 'despesa'), 0) AS d,
   coalesce(sum(valor) FILTER (WHERE grupo = 'investimento'), 0) AS i, coalesce(sum(valor) FILTER (WHERE grupo = 'transferencia'), 0) AS t,
   count(*) FILTER (WHERE grupo = 'receita') AS qr, count(*) FILTER (WHERE grupo = 'despesa') AS qd,
   count(*) FILTER (WHERE grupo = 'investimento') AS qi, count(*) FILTER (WHERE grupo = 'transferencia') AS qt FROM cur),
 ta AS (SELECT coalesce(sum(valor) FILTER (WHERE grupo = 'receita'), 0) AS r, coalesce(sum(valor) FILTER (WHERE grupo = 'despesa'), 0) AS d,
   coalesce(sum(valor) FILTER (WHERE grupo = 'investimento'), 0) AS i, count(*) FILTER (WHERE grupo <> 'transferencia') AS n FROM ant),
 raiz AS (SELECT grupo, raiz_id, max(categoria) AS categoria, sum(valor) AS valor, count(*) AS qtd FROM cur WHERE grupo <> 'transferencia' GROUP BY grupo, raiz_id),
 raiz_ant AS (SELECT grupo, raiz_id, sum(valor) AS valor FROM ant WHERE grupo <> 'transferencia' GROUP BY grupo, raiz_id),
 sub AS (SELECT grupo, raiz_id, sub_id, max(subcategoria) AS subcategoria, sum(valor) AS valor, count(*) AS qtd FROM cur WHERE grupo <> 'transferencia' GROUP BY grupo, raiz_id, sub_id),
 transf AS (SELECT origem_conta, destino_conta, sum(valor) AS valor, count(*) AS qtd FROM cur WHERE grupo = 'transferencia' GROUP BY origem_conta, destino_conta),
 serie AS (SELECT b.periodo, coalesce(x.r, 0) AS r, coalesce(x.d, 0) AS d, coalesce(x.i, 0) AS i
  FROM (SELECT g::date AS periodo FROM generate_series(date_trunc(v_unit, v_de::timestamp), v_ate::timestamp, ('1 ' || v_unit)::interval) g) b
  LEFT JOIN (SELECT date_trunc(v_unit, data::timestamp)::date AS periodo, sum(valor) FILTER (WHERE grupo = 'receita') AS r,
    sum(valor) FILTER (WHERE grupo = 'despesa') AS d, sum(valor) FILTER (WHERE grupo = 'investimento') AS i FROM cur GROUP BY 1) x USING (periodo))
 SELECT jsonb_build_object(
  'periodo', jsonb_build_object('de', v_de, 'ate', v_ate),
  'visao', v_unit,
  'totais', jsonb_build_object(
   'receitas', tc.r::text, 'despesas', tc.d::text, 'investimentos', tc.i::text, 'transferencias', tc.t::text,
   'resultado', (tc.r - tc.d)::text,
   'margem', (CASE WHEN tc.r > 0 THEN round(100 * (tc.r - tc.d) / tc.r, 2) END)::text,
   'investimentos_pct', (CASE WHEN tc.r > 0 THEN round(100 * tc.i / tc.r, 2) END)::text,
   'qtd_receitas', tc.qr, 'qtd_despesas', tc.qd, 'qtd_investimentos', tc.qi, 'qtd_transferencias', tc.qt),
  'anterior', jsonb_build_object(
   'tipo', v_comp, 'de', v_ade, 'ate', v_aate, 'disponivel', ta.n > 0,
   'receitas', ta.r::text, 'despesas', ta.d::text, 'investimentos', ta.i::text, 'resultado', (ta.r - ta.d)::text,
   'margem', (CASE WHEN ta.r > 0 THEN round(100 * (ta.r - ta.d) / ta.r, 2) END)::text,
   'var_receitas', (CASE WHEN ta.n > 0 AND ta.r <> 0 THEN round(100 * (tc.r - ta.r) / abs(ta.r), 2) END)::text,
   'var_despesas', (CASE WHEN ta.n > 0 AND ta.d <> 0 THEN round(100 * (tc.d - ta.d) / abs(ta.d), 2) END)::text,
   'var_investimentos', (CASE WHEN ta.n > 0 AND ta.i <> 0 THEN round(100 * (tc.i - ta.i) / abs(ta.i), 2) END)::text,
   'var_resultado', (CASE WHEN ta.n > 0 AND ta.r - ta.d <> 0 THEN round(100 * ((tc.r - tc.d) - (ta.r - ta.d)) / abs(ta.r - ta.d), 2) END)::text,
   'dif_resultado', (CASE WHEN ta.n > 0 THEN (tc.r - tc.d) - (ta.r - ta.d) END)::text,
   'dif_margem', (CASE WHEN ta.n > 0 AND tc.r > 0 AND ta.r > 0 THEN round(100 * (tc.r - tc.d) / tc.r, 2) - round(100 * (ta.r - ta.d) / ta.r, 2) END)::text),
  'categorias', coalesce((SELECT jsonb_agg(jsonb_build_object(
    'grupo', r.grupo, 'raiz', coalesce(r.raiz_id::text, '-'), 'categoria', r.categoria, 'valor', r.valor::text, 'qtd', r.qtd,
    'pct', (CASE WHEN (CASE r.grupo WHEN 'receita' THEN tc.r WHEN 'despesa' THEN tc.d ELSE tc.i END) > 0
      THEN round(100 * r.valor / (CASE r.grupo WHEN 'receita' THEN tc.r WHEN 'despesa' THEN tc.d ELSE tc.i END), 2) END)::text,
    'anterior', (CASE WHEN ta.n > 0 THEN coalesce(a.valor, 0) END)::text,
    'var', (CASE WHEN ta.n > 0 AND coalesce(a.valor, 0) <> 0 THEN round(100 * (r.valor - a.valor) / abs(a.valor), 2) END)::text)
    ORDER BY r.valor DESC, r.categoria)
   FROM raiz r LEFT JOIN raiz_ant a ON a.grupo = r.grupo AND a.raiz_id IS NOT DISTINCT FROM r.raiz_id), '[]'::jsonb),
  'subcategorias', coalesce((SELECT jsonb_agg(jsonb_build_object(
    'grupo', s.grupo, 'raiz', coalesce(s.raiz_id::text, '-'), 'sub', coalesce(s.sub_id::text, '-'), 'subcategoria', s.subcategoria,
    'valor', s.valor::text, 'qtd', s.qtd,
    'pct', (CASE WHEN (CASE s.grupo WHEN 'receita' THEN tc.r WHEN 'despesa' THEN tc.d ELSE tc.i END) > 0
      THEN round(100 * s.valor / (CASE s.grupo WHEN 'receita' THEN tc.r WHEN 'despesa' THEN tc.d ELSE tc.i END), 2) END)::text)
    ORDER BY s.valor DESC, s.subcategoria NULLS LAST) FROM sub s), '[]'::jsonb),
  'transferencias', coalesce((SELECT jsonb_agg(jsonb_build_object('origem', t.origem_conta, 'destino', t.destino_conta, 'valor', t.valor::text, 'qtd', t.qtd)
    ORDER BY t.valor DESC, t.origem_conta, t.destino_conta) FROM transf t), '[]'::jsonb),
  'serie', coalesce((SELECT jsonb_agg(jsonb_build_object('periodo', s.periodo, 'receitas', s.r::text, 'despesas', s.d::text, 'investimentos', s.i::text) ORDER BY s.periodo) FROM serie s), '[]'::jsonb),
  'opcoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'categoria_pai_id', c.categoria_pai_id, 'tipo', c.tipo, 'investimento', c.investimento) ORDER BY c.nome)
    FROM public.categorias_financeiras c WHERE c.empresa_id = _empresa), '[]'::jsonb))
 INTO v_res FROM tc, ta;
 RETURN v_res;
END $$;

-- Movements behind the balance report, with search, ordering, paging and totals in the database.
CREATE FUNCTION public.report_balance_moves(_empresa uuid, _filtros jsonb, _ordem text, _desc boolean, _limite integer, _pagina integer, _exportar boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 f jsonb := coalesce(_filtros, '{}'::jsonb);
 v_de date := nullif(f->>'de', '')::date;
 v_ate date := nullif(f->>'ate', '')::date;
 v_col text := coalesce(nullif(_ordem, ''), 'data');
 v_dir text := CASE WHEN coalesce(_desc, false) THEN 'DESC' ELSE 'ASC' END;
 v_limite integer := least(greatest(coalesce(_limite, 25), 1), 200);
 v_offset integer; v_res jsonb;
BEGIN
 IF coalesce(auth.jwt()->>'role', current_setting('role', true), '') <> 'service_role' THEN
  IF _empresa NOT IN (SELECT public.allowed_companies('relatorios-gerenciais', 'visualizar')) THEN
   RAISE EXCEPTION 'Você não tem permissão para visualizar este relatório.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(_exportar, false) AND _empresa NOT IN (SELECT public.allowed_companies('relatorios-gerenciais', 'exportar')) THEN
   RAISE EXCEPTION 'Você não tem permissão para exportar este relatório.' USING ERRCODE = '42501';
  END IF;
 END IF;
 IF v_de IS NULL OR v_ate IS NULL OR v_ate < v_de THEN RAISE EXCEPTION 'Informe um período válido.' USING ERRCODE = 'NX001'; END IF;
 IF v_ate - v_de > 3660 THEN RAISE EXCEPTION 'O período máximo do balanço é de 10 anos.' USING ERRCODE = 'NX001'; END IF;
 IF v_col NOT IN ('data', 'descricao', 'grupo', 'categoria', 'subcategoria', 'conta', 'parceiro', 'documento', 'valor') THEN
  RAISE EXCEPTION 'Ordenação inválida para este relatório.' USING ERRCODE = 'NX001';
 END IF;
 v_offset := (greatest(coalesce(_pagina, 1), 1) - 1) * v_limite;
 IF coalesce(_exportar, false) THEN v_limite := 20000; v_offset := 0; END IF;
 EXECUTE format($q$WITH base AS MATERIALIZED (SELECT * FROM public.report_balance_base($1, $2, $3, $4)),
  pg AS (SELECT b.*, row_number() OVER (ORDER BY b.%I %s NULLS LAST, b.ordem %s) AS _n FROM base b ORDER BY _n LIMIT $5 OFFSET $6)
  SELECT jsonb_build_object('total', (SELECT count(*) FROM base),
   'totais', (SELECT jsonb_build_object(
     'receitas', coalesce(sum(valor) FILTER (WHERE grupo = 'receita'), 0)::text,
     'despesas', coalesce(sum(valor) FILTER (WHERE grupo = 'despesa'), 0)::text,
     'investimentos', coalesce(sum(valor) FILTER (WHERE grupo = 'investimento'), 0)::text,
     'transferencias', coalesce(sum(valor) FILTER (WHERE grupo = 'transferencia'), 0)::text) FROM base),
   'linhas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'grupo', pg.grupo, 'estorno', pg.estorno,
     'valor', pg.valor::text, 'descricao', pg.descricao, 'categoria', pg.categoria, 'subcategoria', coalesce(pg.subcategoria, ''),
     'conta', pg.conta, 'parceiro', pg.parceiro, 'documento', pg.documento, 'titulo_id', pg.titulo_id, 'titulo_tipo', pg.titulo_tipo,
     'titulo_numero', pg.titulo_numero) ORDER BY pg._n) FROM pg), '[]'::jsonb))$q$, v_col, v_dir, v_dir)
 INTO v_res USING _empresa, v_de, v_ate, f, v_limite, v_offset;
 IF coalesce(_exportar, false) AND (v_res->>'total')::bigint > 20000 THEN
  RAISE EXCEPTION 'O relatório tem mais de 20.000 linhas. Reduza o período ou use mais filtros para exportar.' USING ERRCODE = 'NX001';
 END IF;
 RETURN v_res;
END $$;

REVOKE ALL ON FUNCTION public.report_balance_base(uuid, date, date, jsonb), public.report_balance(uuid, jsonb),
 public.report_balance_moves(uuid, jsonb, text, boolean, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_balance_base(uuid, date, date, jsonb), public.report_balance(uuid, jsonb),
 public.report_balance_moves(uuid, jsonb, text, boolean, integer, integer, boolean) TO service_role;