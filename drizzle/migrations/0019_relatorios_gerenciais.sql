ALTER TABLE public.permissoes DROP CONSTRAINT permissoes_acao_check;
ALTER TABLE public.permissoes ADD CONSTRAINT permissoes_acao_check CHECK (acao = ANY (ARRAY['visualizar','criar','editar','excluir','aprovar','cancelar','baixar','estornar','confirmar','processar','concluir','entrada','saida','ajustar','exportar']));

INSERT INTO public.permissoes (modulo, acao, disponivel)
SELECT m, a, true
FROM unnest(ARRAY['relatorios-vendas','relatorios-compras','relatorios-estoque','relatorios-financeiro','relatorios-fluxo-caixa','relatorios-gerenciais']) m
CROSS JOIN unnest(ARRAY['visualizar','exportar']) a
ON CONFLICT (modulo, acao) DO UPDATE SET disponivel = true;

-- Whoever could already open a report may also export it.
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT pp.perfil_id, n.id
FROM public.perfil_permissoes pp
JOIN public.permissoes o ON o.id = pp.permissao_id AND o.acao = 'visualizar' AND o.modulo IN ('relatorios-vendas','relatorios-compras','relatorios-estoque','relatorios-financeiro','relatorios-fluxo-caixa')
JOIN public.permissoes n ON n.modulo = o.modulo AND n.acao = 'exportar'
ON CONFLICT DO NOTHING;
-- Profiles that see all five report groups also get the managerial reports.
INSERT INTO public.perfil_permissoes (perfil_id, permissao_id)
SELECT pf.id, n.id
FROM public.perfis pf
CROSS JOIN public.permissoes n
WHERE n.modulo = 'relatorios-gerenciais' AND n.acao IN ('visualizar','exportar')
 AND (SELECT count(*) FROM public.perfil_permissoes pp JOIN public.permissoes o ON o.id = pp.permissao_id
      WHERE pp.perfil_id = pf.id AND o.acao = 'visualizar'
       AND o.modulo IN ('relatorios-vendas','relatorios-compras','relatorios-estoque','relatorios-financeiro','relatorios-fluxo-caixa')) = 5
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS pedidos_concluidos_idx ON public.pedidos (empresa_id, tipo, concluido_em) WHERE status = 'concluido';
CREATE INDEX IF NOT EXISTS estoque_movimentacoes_data_idx ON public.estoque_movimentacoes (empresa_id, data_movimento);

-- Filter options for the report screens (names the reports themselves already show).
CREATE OR REPLACE FUNCTION public.report_options(_empresa uuid, _fonte text, _q text, _selecionado uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_q text := coalesce(btrim(_q), ''); v_res jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.permissoes p WHERE p.acao = 'visualizar' AND p.disponivel AND p.modulo LIKE 'relatorios-%'
   AND _empresa IN (SELECT public.allowed_companies(p.modulo, 'visualizar'))) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 WITH s AS (
  SELECT c.id, c.nome AS label FROM public.clientes c WHERE _fonte = 'clientes' AND c.empresa_id = _empresa
  UNION ALL SELECT f.id, f.nome FROM public.fornecedores f WHERE _fonte = 'fornecedores' AND f.empresa_id = _empresa
  UNION ALL SELECT p.id, p.codigo_interno || ' — ' || p.descricao FROM public.produtos p WHERE _fonte = 'produtos' AND p.empresa_id = _empresa
  UNION ALL SELECT c.id, c.nome FROM public.categorias c WHERE _fonte = 'categorias' AND c.empresa_id = _empresa
  UNION ALL SELECT c.id, c.nome FROM public.categorias_financeiras c WHERE _fonte = 'categorias-financeiras' AND c.empresa_id = _empresa
  UNION ALL SELECT c.id, c.descricao FROM public.contas_bancarias c WHERE _fonte = 'contas' AND c.empresa_id = _empresa
 )
 SELECT jsonb_build_object(
  'opcoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label) ORDER BY o.label, o.id)
    FROM (SELECT s.id, s.label FROM s WHERE v_q = '' OR s.label ILIKE '%' || v_q || '%' ORDER BY s.label, s.id LIMIT 30) o), '[]'::jsonb),
  'selecionado', (SELECT jsonb_build_object('id', s.id, 'label', s.label) FROM s WHERE s.id = _selecionado))
 INTO v_res;
 RETURN v_res;
END $function$;
REVOKE EXECUTE ON FUNCTION public.report_options(uuid, text, text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_options(uuid, text, text, uuid) TO authenticated, service_role;

-- One reader for every report: filters, ordering, paging and totals run in the database.
CREATE OR REPLACE FUNCTION public.report_run(_empresa uuid, _relatorio text, _filtros jsonb, _ordem text, _desc boolean, _limite integer, _pagina integer, _exportar boolean)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
 f jsonb := coalesce(_filtros, '{}'::jsonb);
 v_de date := nullif(f->>'de', '')::date;
 v_ate date := nullif(f->>'ate', '')::date;
 v_cliente uuid := nullif(f->>'cliente', '')::uuid;
 v_fornecedor uuid := nullif(f->>'fornecedor', '')::uuid;
 v_produto uuid := nullif(f->>'produto', '')::uuid;
 v_categoria uuid := nullif(f->>'categoria', '')::uuid;
 v_status text := nullif(f->>'status', '');
 v_conta uuid := nullif(f->>'conta', '')::uuid;
 v_unit text := coalesce(nullif(f->>'visao', ''), 'month');
 v_hoje date := public.finance_today();
 v_cats uuid[]; v_mod text; v_tipo text; v_sub text; v_sql text;
 v_sum text[] := '{}'; v_extra text := ''; v_tot text;
 v_ordem text; v_desc boolean := false;
 v_fin boolean := false; v_periodo boolean := true; v_serie boolean := false;
 v_itens text; v_conc text; v_buckets text; v_part text; v_pct text;
 v_res jsonb; v_limite integer; v_offset integer;
BEGIN
 IF _relatorio LIKE 'vendas-%' THEN v_tipo := 'saida'; v_mod := 'relatorios-vendas'; v_sub := substr(_relatorio, 8);
 ELSIF _relatorio LIKE 'compras-%' THEN v_tipo := 'entrada'; v_mod := 'relatorios-compras'; v_sub := substr(_relatorio, 9);
 ELSIF _relatorio LIKE 'estoque-%' THEN v_mod := 'relatorios-estoque'; v_sub := substr(_relatorio, 9);
 ELSIF _relatorio LIKE 'pagar-%' THEN v_tipo := 'pagar'; v_mod := 'relatorios-financeiro'; v_fin := true; v_sub := substr(_relatorio, 7);
 ELSIF _relatorio LIKE 'receber-%' THEN v_tipo := 'receber'; v_mod := 'relatorios-financeiro'; v_fin := true; v_sub := substr(_relatorio, 9);
 ELSIF _relatorio LIKE 'fluxo-%' THEN v_mod := 'relatorios-fluxo-caixa'; v_fin := true; v_sub := substr(_relatorio, 7);
 ELSIF _relatorio LIKE 'ger-%' THEN v_mod := 'relatorios-gerenciais'; v_sub := substr(_relatorio, 5); v_fin := v_sub = 'resultado';
 ELSE RAISE EXCEPTION 'Relatório não encontrado.' USING ERRCODE = 'NX001';
 END IF;
 IF _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para visualizar este relatório.' USING ERRCODE = '42501';
 END IF;
 IF coalesce(_exportar, false) AND _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'exportar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para exportar este relatório.' USING ERRCODE = '42501';
 END IF;
 IF v_unit NOT IN ('day', 'week', 'month') THEN v_unit := 'month'; END IF;
 -- A category filter includes its subcategories.
 IF v_categoria IS NOT NULL THEN
  IF v_fin THEN
   WITH RECURSIVE tree AS (
    SELECT c.id FROM public.categorias_financeiras c WHERE c.id = v_categoria AND c.empresa_id = _empresa
    UNION SELECT c.id FROM public.categorias_financeiras c JOIN tree t ON c.categoria_pai_id = t.id WHERE c.empresa_id = _empresa
   ) SELECT coalesce(array_agg(tree.id), '{}'::uuid[]) INTO v_cats FROM tree;
  ELSE
   WITH RECURSIVE tree AS (
    SELECT c.id FROM public.categorias c WHERE c.id = v_categoria AND c.empresa_id = _empresa
    UNION SELECT c.id FROM public.categorias c JOIN tree t ON c.categoria_pai_id = t.id WHERE c.empresa_id = _empresa
   ) SELECT coalesce(array_agg(tree.id), '{}'::uuid[]) INTO v_cats FROM tree;
  END IF;
 END IF;

 v_buckets := $s$(SELECT g::date AS periodo FROM generate_series(date_trunc($11, $2::timestamp), $3::timestamp, ('1 ' || $11)::interval) g)$s$;
 v_conc := $s$p.concluido_em >= ($2::timestamp AT TIME ZONE 'America/Sao_Paulo') AND p.concluido_em < (($3 + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')$s$;
 v_pct := $s$CASE WHEN sum(sum({v})) OVER () <> 0 THEN round(100 * sum({v}) / sum(sum({v})) OVER (), 2) ELSE 0 END$s$;
 -- Items of concluded orders; the order discount/increase is shared among the items so that the sum matches the order's net value.
 v_itens := $s$(SELECT y.*, pr.categoria_id, coalesce(c.nome, 'Sem categoria') AS categoria_nome FROM (
   SELECT x.*, x.rateado + CASE WHEN x.sequencia = x.primeira THEN x.valor_liquido - x.soma ELSE 0 END AS liquido FROM (
    SELECT p.id AS pedido_id, p.cliente_id, p.fornecedor_id, p.parceiro_nome, p.valor_liquido,
     (p.concluido_em AT TIME ZONE 'America/Sao_Paulo')::date AS data,
     i.id AS item_id, i.sequencia, i.produto_id, i.produto_codigo, i.produto_descricao, i.unidade, i.quantidade,
     round(i.subtotal * CASE WHEN p.valor_total > 0 THEN p.valor_liquido / p.valor_total ELSE 1 END, 2) AS rateado,
     sum(round(i.subtotal * CASE WHEN p.valor_total > 0 THEN p.valor_liquido / p.valor_total ELSE 1 END, 2)) OVER (PARTITION BY p.id) AS soma,
     min(i.sequencia) OVER (PARTITION BY p.id) AS primeira
    FROM public.pedidos p JOIN public.pedido_itens i ON i.pedido_id = p.id
    WHERE p.empresa_id = $1 AND p.tipo = {tipo} AND p.status = 'concluido' AND {conc}
     AND ($4 IS NULL OR p.cliente_id = $4) AND ($5 IS NULL OR p.fornecedor_id = $5)) x) y
   JOIN public.produtos pr ON pr.id = y.produto_id LEFT JOIN public.categorias c ON c.id = pr.categoria_id
   WHERE ($6 IS NULL OR y.produto_id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7))) it$s$;
 v_itens := replace(replace(v_itens, '{conc}', v_conc), '{tipo}', quote_literal(CASE WHEN v_tipo = 'entrada' THEN 'entrada' ELSE 'saida' END));

 IF v_tipo IN ('saida', 'entrada') THEN
  IF v_sub = 'pedidos' THEN
   v_sql := $s$SELECT p.id, p.numero, p.data_pedido AS data, p.parceiro_nome AS parceiro, p.status, p.quantidade_itens AS itens,
     p.valor_total, p.desconto, p.acrescimo, p.valor_liquido
    FROM public.pedidos p
    WHERE p.empresa_id = $1 AND p.tipo = {tipo} AND p.data_pedido BETWEEN $2 AND $3
     AND ($4 IS NULL OR p.cliente_id = $4) AND ($5 IS NULL OR p.fornecedor_id = $5) AND ($8 IS NULL OR p.status = $8)
     AND (($6 IS NULL AND $7 IS NULL) OR EXISTS (SELECT 1 FROM public.pedido_itens i JOIN public.produtos pr ON pr.id = i.produto_id
       WHERE i.pedido_id = p.id AND ($6 IS NULL OR i.produto_id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7))))$s$;
   v_sql := replace(v_sql, '{tipo}', quote_literal(v_tipo));
   v_sum := ARRAY['valor_total', 'desconto', 'acrescimo', 'valor_liquido']; v_ordem := 'data'; v_desc := true;
  ELSIF v_sub = 'status' THEN
   v_sql := $s$SELECT p.status, count(*) AS pedidos, sum(p.valor_liquido) AS valor, {pct} AS participacao
    FROM public.pedidos p
    WHERE p.empresa_id = $1 AND p.tipo = {tipo} AND p.data_pedido BETWEEN $2 AND $3
     AND ($4 IS NULL OR p.cliente_id = $4) AND ($5 IS NULL OR p.fornecedor_id = $5)
    GROUP BY p.status$s$;
   v_sql := replace(replace(v_sql, '{pct}', replace(v_pct, '{v}', 'p.valor_liquido')), '{tipo}', quote_literal(v_tipo));
   v_sum := ARRAY['pedidos', 'valor']; v_ordem := 'valor'; v_desc := true;
  ELSIF v_sub = 'periodo' THEN
   v_serie := true;
   v_sql := 'SELECT b.periodo, coalesce(s.pedidos, 0) AS pedidos, coalesce(s.valor, 0) AS valor, coalesce(s.ticket_medio, 0) AS ticket_medio FROM ' || v_buckets
    || ' b LEFT JOIN (SELECT date_trunc($11, it.data::timestamp)::date AS periodo, count(DISTINCT it.pedido_id) AS pedidos, sum(it.liquido) AS valor,'
    || ' round(sum(it.liquido) / count(DISTINCT it.pedido_id), 2) AS ticket_medio FROM ' || v_itens || ' GROUP BY 1) s USING (periodo)';
   v_sum := ARRAY['pedidos', 'valor']; v_ordem := 'periodo';
   v_extra := $s$'ticket_medio', coalesce(round(sum(valor) / nullif(sum(pedidos), 0), 2), 0)::text$s$;
  ELSIF v_sub = 'parceiro' THEN
   v_sql := 'SELECT coalesce(it.cliente_id, it.fornecedor_id) AS id, rank() OVER (ORDER BY sum(it.liquido) DESC) AS posicao, max(it.parceiro_nome) AS parceiro,'
    || ' count(DISTINCT it.pedido_id) AS pedidos, sum(it.liquido) AS valor, round(sum(it.liquido) / count(DISTINCT it.pedido_id), 2) AS ticket_medio, '
    || replace(v_pct, '{v}', 'it.liquido') || ' AS participacao FROM ' || v_itens || ' GROUP BY 1';
   v_sum := ARRAY['pedidos', 'valor']; v_ordem := 'posicao';
  ELSIF v_sub = 'produto' THEN
   v_sql := 'SELECT it.produto_id AS id, rank() OVER (ORDER BY sum(it.quantidade) DESC, sum(it.liquido) DESC) AS posicao, max(it.produto_codigo) AS codigo, max(it.produto_descricao) AS produto,'
    || ' max(it.categoria_nome) AS categoria, max(it.unidade) AS unidade, sum(it.quantidade) AS quantidade, sum(it.liquido) AS valor,'
    || ' round(sum(it.liquido) / nullif(sum(it.quantidade), 0), 2) AS preco_medio, count(DISTINCT it.pedido_id) AS pedidos, '
    || replace(v_pct, '{v}', 'it.liquido') || ' AS participacao FROM ' || v_itens || ' GROUP BY it.produto_id';
   v_sum := ARRAY['valor']; v_ordem := 'posicao';
  ELSIF v_sub = 'categoria' THEN
   v_sql := 'SELECT coalesce(it.categoria_id::text, ''-'') AS id, it.categoria_nome AS categoria, count(DISTINCT it.produto_id) AS produtos, sum(it.quantidade) AS quantidade,'
    || ' sum(it.liquido) AS valor, count(DISTINCT it.pedido_id) AS pedidos, ' || replace(v_pct, '{v}', 'it.liquido') || ' AS participacao FROM ' || v_itens || ' GROUP BY 1, 2';
   v_sum := ARRAY['valor']; v_ordem := 'valor'; v_desc := true;
  END IF;

 ELSIF v_mod = 'relatorios-estoque' OR (v_mod = 'relatorios-gerenciais' AND v_sub = 'capital') THEN
  IF v_sub IN ('posicao', 'categoria', 'capital') THEN
   v_periodo := false;
   v_sql := $s$SELECT * FROM (SELECT pr.id, pr.codigo_interno AS codigo, pr.descricao AS produto, pr.categoria_id, coalesce(c.nome, 'Sem categoria') AS categoria,
      coalesce(u.unidade, '') AS unidade, coalesce(e.quantidade, 0) AS quantidade, pr.estoque_minimo AS minimo, pr.estoque_maximo AS maximo,
      coalesce(e.custo_medio, 0) AS custo_medio, round(coalesce(e.quantidade, 0) * coalesce(e.custo_medio, 0), 2) AS valor,
      CASE WHEN coalesce(e.quantidade, 0) <= 0 THEN 'sem_estoque'
       WHEN pr.estoque_minimo > 0 AND coalesce(e.quantidade, 0) < pr.estoque_minimo THEN 'estoque_baixo'
       WHEN pr.estoque_maximo > 0 AND coalesce(e.quantidade, 0) > pr.estoque_maximo THEN 'acima_maximo' ELSE 'normal' END AS situacao
     FROM public.produtos pr LEFT JOIN public.estoque_produtos e ON e.produto_id = pr.id
     LEFT JOIN public.categorias c ON c.id = pr.categoria_id LEFT JOIN public.unidades_medida u ON u.id = pr.unidade_medida_id
     WHERE pr.empresa_id = $1 AND pr.status = 'ativo' AND ($6 IS NULL OR pr.id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7))) b
    WHERE ($8 IS NULL OR b.situacao = $8)$s$;
   IF v_sub = 'posicao' THEN
    v_sum := ARRAY['valor']; v_ordem := 'produto';
   ELSE
    v_sql := 'SELECT coalesce(s.categoria_id::text, ''-'') AS id, s.categoria, count(*) AS produtos, count(*) FILTER (WHERE s.quantidade > 0) AS com_estoque, sum(s.valor) AS valor, '
     || replace(v_pct, '{v}', 's.valor') || ' AS participacao FROM (' || v_sql || ') s GROUP BY 1, 2';
    v_sum := ARRAY['produtos', 'com_estoque', 'valor']; v_ordem := 'valor'; v_desc := true;
   END IF;
  ELSIF v_sub = 'movimentacoes' THEN
   v_sql := $s$SELECT m.id, m.ordem, (m.data_movimento AT TIME ZONE 'America/Sao_Paulo')::date AS data, m.documento_numero AS documento, m.tipo, m.origem,
     m.produto_id, m.produto_codigo AS codigo, m.produto_descricao AS produto, m.unidade, m.local_nome AS local,
     CASE WHEN m.sentido = 1 THEN m.quantidade ELSE 0 END AS entrada, CASE WHEN m.sentido = -1 THEN m.quantidade ELSE 0 END AS saida,
     m.custo_unitario, m.saldo_produto AS saldo, m.custo_medio, m.usuario_nome AS usuario
    FROM public.estoque_movimentacoes m JOIN public.produtos pr ON pr.id = m.produto_id
    WHERE m.empresa_id = $1 AND m.data_movimento >= ($2::timestamp AT TIME ZONE 'America/Sao_Paulo') AND m.data_movimento < (($3 + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
     AND ($6 IS NULL OR m.produto_id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7))
     AND ($8 IS NULL OR ($8 = 'entradas' AND m.sentido = 1) OR ($8 = 'saidas' AND m.sentido = -1) OR ($8 = 'ajustes' AND m.tipo IN ('ajuste', 'inventario')) OR m.tipo = $8)$s$;
   v_sum := ARRAY['entrada', 'saida']; v_ordem := 'ordem';
  ELSIF v_sub = 'transferencias' THEN
   v_sql := $s$SELECT t.id, t.numero, t.data_transferencia AS data, t.local_origem_nome AS origem, t.local_destino_nome AS destino, t.status, t.quantidade_itens AS itens,
     coalesce((SELECT sum(i.quantidade) FROM public.estoque_transferencia_itens i WHERE i.transferencia_id = t.id AND ($6 IS NULL OR i.produto_id = $6)), 0) AS quantidade,
     t.criado_por_nome AS usuario
    FROM public.estoque_transferencias t
    WHERE t.empresa_id = $1 AND t.data_transferencia BETWEEN $2 AND $3 AND ($8 IS NULL OR t.status = $8)
     AND ($6 IS NULL OR EXISTS (SELECT 1 FROM public.estoque_transferencia_itens i WHERE i.transferencia_id = t.id AND i.produto_id = $6))$s$;
   v_sum := ARRAY['quantidade']; v_ordem := 'data'; v_desc := true;
  ELSIF v_sub = 'divergencias' THEN
   v_sql := $s$SELECT ii.id, inv.numero AS inventario, (coalesce(inv.aprovado_em, inv.iniciado_em) AT TIME ZONE 'America/Sao_Paulo')::date AS data, inv.local_nome AS local, inv.status,
     ii.produto_codigo AS codigo, ii.produto_descricao AS produto, ii.unidade, ii.quantidade_sistema AS sistema, ii.quantidade_contada AS contada, ii.diferenca,
     round(ii.diferenca * coalesce(e.custo_medio, 0), 2) AS valor
    FROM public.estoque_inventario_itens ii JOIN public.estoque_inventarios inv ON inv.id = ii.inventario_id
    JOIN public.produtos pr ON pr.id = ii.produto_id LEFT JOIN public.estoque_produtos e ON e.produto_id = ii.produto_id
    WHERE ii.empresa_id = $1 AND ii.diferenca IS NOT NULL AND ii.diferenca <> 0 AND inv.status <> 'cancelado'
     AND (coalesce(inv.aprovado_em, inv.iniciado_em) AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $2 AND $3
     AND ($6 IS NULL OR ii.produto_id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7)) AND ($8 IS NULL OR inv.status = $8)$s$;
   v_sum := ARRAY['valor']; v_ordem := 'data'; v_desc := true;
  ELSIF v_sub = 'evolucao' THEN
   v_serie := true;
   v_sql := $s$SELECT b.periodo, coalesce(sum(round(l.saldo_produto * l.custo_medio, 2)), 0) AS valor, count(*) FILTER (WHERE l.saldo_produto > 0) AS produtos
    FROM (SELECT g::date AS periodo, least((g + ('1 ' || $11)::interval)::date - 1, $3) AS fim
      FROM generate_series(date_trunc($11, $2::timestamp), $3::timestamp, ('1 ' || $11)::interval) g) b
    LEFT JOIN public.produtos pr ON pr.empresa_id = $1 AND ($6 IS NULL OR pr.id = $6) AND ($7 IS NULL OR pr.categoria_id = ANY ($7))
    LEFT JOIN LATERAL (SELECT m.saldo_produto, m.custo_medio FROM public.estoque_movimentacoes m
      WHERE m.produto_id = pr.id AND m.data_movimento < ((b.fim + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo') ORDER BY m.ordem DESC LIMIT 1) l ON true
    GROUP BY b.periodo$s$;
   v_ordem := 'periodo';
  END IF;

 ELSIF v_tipo IN ('pagar', 'receber') THEN
  v_part := $s$($4 IS NULL OR t.cliente_id = $4) AND ($5 IS NULL OR t.fornecedor_id = $5) AND ($7 IS NULL OR t.categoria_id = ANY ($7))$s$;
  IF v_sub = 'parcelas' THEN
   v_sql := $s$SELECT pa.id, t.id AS titulo_id, t.numero AS titulo, pa.numero AS parcela, t.parceiro_nome AS parceiro, t.documento, coalesce(cf.nome, 'Sem categoria') AS categoria,
     t.data_emissao AS emissao, pa.vencimento, pa.valor_original, pa.valor_baixado, pa.saldo,
     CASE WHEN pa.status = 'quitado' THEN 'quitado' WHEN pa.vencimento < $10 THEN 'vencido' ELSE 'a_vencer' END AS situacao,
     CASE WHEN pa.status <> 'quitado' AND pa.vencimento < $10 THEN $10 - pa.vencimento ELSE 0 END AS dias_atraso
    FROM public.financeiro_parcelas pa JOIN public.financeiro_titulos t ON t.id = pa.titulo_id LEFT JOIN public.categorias_financeiras cf ON cf.id = t.categoria_id
    WHERE pa.empresa_id = $1 AND pa.tipo = {tipo} AND pa.status <> 'cancelado' AND pa.vencimento BETWEEN $2 AND $3 AND {part}
     AND ($8 IS NULL OR ($8 = 'aberto' AND pa.status IN ('aberto', 'parcial'))
      OR ($8 = 'vencido' AND pa.status IN ('aberto', 'parcial') AND pa.vencimento < $10)
      OR ($8 = 'a_vencer' AND pa.status IN ('aberto', 'parcial') AND pa.vencimento >= $10)
      OR ($8 = 'quitado' AND pa.status = 'quitado'))$s$;
   v_sum := ARRAY['valor_original', 'valor_baixado', 'saldo']; v_ordem := 'vencimento';
  ELSIF v_sub = 'baixas' THEN
   v_sql := $s$SELECT b.id, b.numero, b.data_baixa AS data, b.titulo_numero AS titulo, b.parcela_numero AS parcela, b.parceiro_nome AS parceiro,
     coalesce(cf.nome, 'Sem categoria') AS categoria, b.conta_nome AS conta, b.forma_pagamento_nome AS forma, b.valor, b.juros, b.multa, b.desconto, b.valor_movimento AS total
    FROM public.financeiro_baixas b JOIN public.financeiro_titulos t ON t.id = b.titulo_id LEFT JOIN public.categorias_financeiras cf ON cf.id = t.categoria_id
    WHERE b.empresa_id = $1 AND b.tipo = {tipo} AND b.estornada_em IS NULL AND b.data_baixa BETWEEN $2 AND $3 AND {part}
     AND ($9 IS NULL OR b.conta_bancaria_id = $9)$s$;
   v_sum := ARRAY['valor', 'juros', 'multa', 'desconto', 'total']; v_ordem := 'data'; v_desc := true;
  ELSIF v_sub = 'parceiro' THEN
   v_sql := $s$SELECT coalesce(t.cliente_id::text, t.fornecedor_id::text, t.parceiro_nome) AS id, rank() OVER (ORDER BY sum(b.valor_movimento) DESC) AS posicao,
     max(t.parceiro_nome) AS parceiro, count(*) AS baixas, sum(b.valor_movimento) AS total, {pct} AS participacao
    FROM public.financeiro_baixas b JOIN public.financeiro_titulos t ON t.id = b.titulo_id
    WHERE b.empresa_id = $1 AND b.tipo = {tipo} AND b.estornada_em IS NULL AND b.data_baixa BETWEEN $2 AND $3 AND {part}
     AND ($9 IS NULL OR b.conta_bancaria_id = $9)
    GROUP BY 1$s$;
   v_sum := ARRAY['baixas', 'total']; v_ordem := 'posicao';
  ELSIF v_sub = 'categoria' THEN
   v_sql := $s$SELECT coalesce(cf.id::text, '-') AS id, coalesce(cf.nome, 'Sem categoria') AS categoria, count(*) AS baixas, sum(b.valor_movimento) AS total, {pct} AS participacao
    FROM public.financeiro_baixas b JOIN public.financeiro_titulos t ON t.id = b.titulo_id LEFT JOIN public.categorias_financeiras cf ON cf.id = t.categoria_id
    WHERE b.empresa_id = $1 AND b.tipo = {tipo} AND b.estornada_em IS NULL AND b.data_baixa BETWEEN $2 AND $3 AND {part}
     AND ($9 IS NULL OR b.conta_bancaria_id = $9)
    GROUP BY 1, 2$s$;
   v_sum := ARRAY['baixas', 'total']; v_ordem := 'total'; v_desc := true;
  END IF;
  v_sql := replace(replace(replace(v_sql, '{pct}', replace(v_pct, '{v}', 'b.valor_movimento')), '{part}', v_part), '{tipo}', quote_literal(v_tipo));

 ELSIF v_mod = 'relatorios-fluxo-caixa' THEN
  IF v_sub = 'periodo' THEN
   v_serie := true;
   v_sql := 'WITH b AS ' || v_buckets || $s$,
    r AS (SELECT date_trunc($11, m.data_movimento::timestamp)::date AS periodo, sum(m.valor) FILTER (WHERE m.sentido = 1) AS e, sum(m.valor) FILTER (WHERE m.sentido = -1) AS s
     FROM public.financeiro_movimentos m
     WHERE m.empresa_id = $1 AND m.data_movimento BETWEEN $2 AND $3 AND ($9 IS NULL OR m.conta_bancaria_id = $9)
      AND ($9 IS NOT NULL OR m.transferencia_id IS NULL) AND ($7 IS NULL OR m.categoria_id = ANY ($7)) GROUP BY 1),
    pv AS (SELECT date_trunc($11, pa.vencimento::timestamp)::date AS periodo, sum(pa.saldo) FILTER (WHERE pa.tipo = 'receber') AS e, sum(pa.saldo) FILTER (WHERE pa.tipo = 'pagar') AS s
     FROM public.financeiro_parcelas pa JOIN public.financeiro_titulos t ON t.id = pa.titulo_id
     WHERE pa.empresa_id = $1 AND pa.status IN ('aberto', 'parcial') AND pa.vencimento BETWEEN $2 AND $3 AND ($7 IS NULL OR t.categoria_id = ANY ($7)) GROUP BY 1),
    ini AS (SELECT coalesce((SELECT sum(c.saldo_inicial) FROM public.contas_bancarias c WHERE c.empresa_id = $1 AND ($9 IS NULL OR c.id = $9)), 0)
     + coalesce((SELECT sum(m.sentido * m.valor) FROM public.financeiro_movimentos m WHERE m.empresa_id = $1 AND ($9 IS NULL OR m.conta_bancaria_id = $9) AND m.data_movimento < $2), 0) AS v)
    SELECT b.periodo,
     ini.v + coalesce(sum(coalesce(r.e, 0) - coalesce(r.s, 0)) OVER (ORDER BY b.periodo ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS saldo_inicial,
     coalesce(r.e, 0) AS entradas, coalesce(r.s, 0) AS saidas, coalesce(r.e, 0) - coalesce(r.s, 0) AS resultado,
     ini.v + sum(coalesce(r.e, 0) - coalesce(r.s, 0)) OVER (ORDER BY b.periodo) AS saldo_final,
     coalesce(pv.e, 0) AS previsto_entradas, coalesce(pv.s, 0) AS previsto_saidas
    FROM b LEFT JOIN r USING (periodo) LEFT JOIN pv USING (periodo) CROSS JOIN ini$s$;
   v_sum := ARRAY['entradas', 'saidas', 'resultado', 'previsto_entradas', 'previsto_saidas']; v_ordem := 'periodo';
   v_extra := $s$'saldo_inicial', ((array_agg(saldo_inicial ORDER BY periodo))[1])::text, 'saldo_final', ((array_agg(saldo_final ORDER BY periodo DESC))[1])::text$s$;
  ELSIF v_sub = 'conta' THEN
   v_sql := $s$SELECT c.id, c.descricao AS conta, c.banco, c.saldo_inicial + coalesce(a.antes, 0) AS saldo_inicial,
     coalesce(a.e, 0) AS entradas, coalesce(a.s, 0) AS saidas, coalesce(a.t, 0) AS transferencias, c.saldo_inicial + coalesce(a.total, 0) AS saldo_final
    FROM public.contas_bancarias c
    LEFT JOIN LATERAL (SELECT sum(m.sentido * m.valor) FILTER (WHERE m.data_movimento < $2) AS antes,
      sum(m.valor) FILTER (WHERE m.data_movimento >= $2 AND m.sentido = 1 AND m.transferencia_id IS NULL) AS e,
      sum(m.valor) FILTER (WHERE m.data_movimento >= $2 AND m.sentido = -1 AND m.transferencia_id IS NULL) AS s,
      sum(m.sentido * m.valor) FILTER (WHERE m.data_movimento >= $2 AND m.transferencia_id IS NOT NULL) AS t,
      sum(m.sentido * m.valor) AS total
     FROM public.financeiro_movimentos m WHERE m.conta_bancaria_id = c.id AND m.data_movimento <= $3) a ON true
    WHERE c.empresa_id = $1 AND ($9 IS NULL OR c.id = $9) AND (c.status = 'ativo' OR a.total IS NOT NULL)$s$;
   v_sum := ARRAY['saldo_inicial', 'entradas', 'saidas', 'transferencias', 'saldo_final']; v_ordem := 'conta';
  ELSIF v_sub = 'categoria' THEN
   v_sql := $s$SELECT coalesce(cf.id::text, '-') AS id, coalesce(cf.nome, 'Sem categoria') AS categoria, coalesce(cf.tipo, '') AS tipo,
     coalesce(sum(m.valor) FILTER (WHERE m.sentido = 1), 0) AS entradas, coalesce(sum(m.valor) FILTER (WHERE m.sentido = -1), 0) AS saidas, sum(m.sentido * m.valor) AS resultado
    FROM public.financeiro_movimentos m LEFT JOIN public.categorias_financeiras cf ON cf.id = m.categoria_id
    WHERE m.empresa_id = $1 AND m.data_movimento BETWEEN $2 AND $3 AND m.transferencia_id IS NULL
     AND ($9 IS NULL OR m.conta_bancaria_id = $9) AND ($7 IS NULL OR m.categoria_id = ANY ($7))
    GROUP BY 1, 2, 3$s$;
   v_sum := ARRAY['entradas', 'saidas', 'resultado']; v_ordem := 'categoria';
  END IF;

 ELSIF v_mod = 'relatorios-gerenciais' THEN
  IF v_sub = 'resultado' THEN
   v_serie := true;
   v_sql := 'SELECT b.periodo, coalesce(x.r, 0) AS receitas, coalesce(x.d, 0) AS despesas, coalesce(x.r, 0) - coalesce(x.d, 0) AS resultado FROM ' || v_buckets || $s$ b
    LEFT JOIN (SELECT date_trunc($11, bx.data_baixa::timestamp)::date AS periodo,
      sum(bx.valor_movimento) FILTER (WHERE bx.tipo = 'receber') AS r, sum(bx.valor_movimento) FILTER (WHERE bx.tipo = 'pagar') AS d
     FROM public.financeiro_baixas bx JOIN public.financeiro_titulos t ON t.id = bx.titulo_id
     WHERE bx.empresa_id = $1 AND bx.estornada_em IS NULL AND bx.data_baixa BETWEEN $2 AND $3
      AND ($7 IS NULL OR t.categoria_id = ANY ($7)) AND ($9 IS NULL OR bx.conta_bancaria_id = $9) GROUP BY 1) x USING (periodo)$s$;
   v_sum := ARRAY['receitas', 'despesas', 'resultado']; v_ordem := 'periodo';
  ELSIF v_sub = 'evolucao' THEN
   v_serie := true;
   v_sql := 'SELECT b.periodo, coalesce(o.vendas, 0) AS vendas, coalesce(o.pedidos_venda, 0) AS pedidos_venda, coalesce(o.compras, 0) AS compras, coalesce(o.pedidos_compra, 0) AS pedidos_compra FROM '
    || v_buckets || $s$ b LEFT JOIN (SELECT date_trunc($11, p.concluido_em AT TIME ZONE 'America/Sao_Paulo')::date AS periodo,
      sum(p.valor_liquido) FILTER (WHERE p.tipo = 'saida') AS vendas, count(*) FILTER (WHERE p.tipo = 'saida') AS pedidos_venda,
      sum(p.valor_liquido) FILTER (WHERE p.tipo = 'entrada') AS compras, count(*) FILTER (WHERE p.tipo = 'entrada') AS pedidos_compra
     FROM public.pedidos p WHERE p.empresa_id = $1 AND p.status = 'concluido' AND $s$ || v_conc || ' GROUP BY 1) o USING (periodo)';
   v_sum := ARRAY['vendas', 'pedidos_venda', 'compras', 'pedidos_compra']; v_ordem := 'periodo';
  ELSIF v_sub IN ('margem-produto', 'margem-categoria', 'margem-periodo') THEN
   -- Gross margin: net sale value less the average cost recorded by the stock exit of each item.
   v_part := v_itens || $s$ LEFT JOIN LATERAL (SELECT sum(m.quantidade * m.custo_medio) AS custo FROM public.estoque_movimentacoes m
     WHERE m.pedido_item_id = it.item_id AND m.origem = 'pedido_saida') k ON true$s$;
   v_pct := $s$sum(it.liquido) AS receita, round(coalesce(sum(k.custo), 0), 2) AS custo, sum(it.liquido) - round(coalesce(sum(k.custo), 0), 2) AS margem,
     CASE WHEN sum(it.liquido) <> 0 THEN round(100 * (sum(it.liquido) - round(coalesce(sum(k.custo), 0), 2)) / sum(it.liquido), 2) ELSE 0 END AS margem_pct$s$;
   IF v_sub = 'margem-produto' THEN
    v_sql := 'SELECT it.produto_id AS id, max(it.produto_codigo) AS codigo, max(it.produto_descricao) AS produto, max(it.categoria_nome) AS categoria, max(it.unidade) AS unidade,'
     || ' sum(it.quantidade) AS quantidade, ' || v_pct || ' FROM ' || v_part || ' GROUP BY it.produto_id';
    v_ordem := 'margem'; v_desc := true;
   ELSIF v_sub = 'margem-categoria' THEN
    v_sql := 'SELECT coalesce(it.categoria_id::text, ''-'') AS id, it.categoria_nome AS categoria, count(DISTINCT it.produto_id) AS produtos, ' || v_pct
     || ' FROM ' || v_part || ' GROUP BY 1, 2';
    v_ordem := 'margem'; v_desc := true;
   ELSE
    v_serie := true;
    v_sql := 'SELECT b.periodo, coalesce(s.receita, 0) AS receita, coalesce(s.custo, 0) AS custo, coalesce(s.margem, 0) AS margem, coalesce(s.margem_pct, 0) AS margem_pct FROM '
     || v_buckets || ' b LEFT JOIN (SELECT date_trunc($11, it.data::timestamp)::date AS periodo, ' || v_pct || ' FROM ' || v_part || ' GROUP BY 1) s USING (periodo)';
    v_ordem := 'periodo';
   END IF;
   v_sum := ARRAY['receita', 'custo', 'margem'];
   v_extra := $s$'margem_pct', coalesce(round(100 * sum(margem) / nullif(sum(receita), 0), 2), 0)::text$s$;
  END IF;
 END IF;

 IF v_sql IS NULL THEN RAISE EXCEPTION 'Relatório não encontrado.' USING ERRCODE = 'NX001'; END IF;
 IF v_periodo THEN
  IF v_de IS NULL OR v_ate IS NULL OR v_ate < v_de THEN
   RAISE EXCEPTION 'Informe um período válido.' USING ERRCODE = 'NX001';
  END IF;
  IF v_serie AND (v_ate - v_de > 1100 OR (v_unit = 'day' AND v_ate - v_de > 366)) THEN
   RAISE EXCEPTION 'Período muito longo: use até 1 ano na visão diária e até 3 anos nas demais.' USING ERRCODE = 'NX001';
  END IF;
 END IF;

 IF nullif(_ordem, '') IS NOT NULL THEN v_ordem := _ordem; v_desc := coalesce(_desc, false); END IF;
 IF coalesce(_exportar, false) THEN v_limite := 20000; v_offset := 0;
 ELSE v_limite := least(greatest(coalesce(_limite, 25), 1), 200); v_offset := (greatest(coalesce(_pagina, 1), 1) - 1) * v_limite;
 END IF;
 SELECT string_agg(format('%L, coalesce(sum(%I), 0)::text', c, c), ', ') INTO v_tot FROM unnest(v_sum) c;
 v_tot := concat_ws(', ', nullif(v_tot, ''), nullif(v_extra, ''));
 IF coalesce(v_tot, '') = '' THEN v_tot := '''_'', null'; END IF;
 v_sql := format($w$WITH base AS (%s),
  pg AS (SELECT b.*, row_number() OVER (ORDER BY b.%I %s NULLS LAST, to_jsonb(b.*)::text) AS _n FROM base b ORDER BY _n LIMIT $12 OFFSET $13)
  SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'totais', (SELECT jsonb_build_object(%s) FROM base),
   'linhas', coalesce((SELECT jsonb_agg((SELECT jsonb_object_agg(e.key, e.value #>> '{}') FROM jsonb_each(to_jsonb(pg.*) - '_n') e) ORDER BY pg._n) FROM pg), '[]'::jsonb))$w$,
  v_sql, v_ordem, CASE WHEN v_desc THEN 'DESC' ELSE 'ASC' END, v_tot);
 BEGIN
  EXECUTE v_sql INTO v_res USING _empresa, v_de, v_ate, v_cliente, v_fornecedor, v_produto, v_cats, v_status, v_conta, v_hoje, v_unit, v_limite, v_offset;
 EXCEPTION WHEN undefined_column THEN
  RAISE EXCEPTION 'Ordenação inválida para este relatório.' USING ERRCODE = 'NX001';
 END;
 IF coalesce(_exportar, false) AND (v_res->>'total')::bigint > 20000 THEN
  RAISE EXCEPTION 'O relatório tem mais de 20.000 linhas. Reduza o período ou use mais filtros para exportar.' USING ERRCODE = 'NX001';
 END IF;
 RETURN v_res;
END $function$;
REVOKE EXECUTE ON FUNCTION public.report_run(uuid, text, jsonb, text, boolean, integer, integer, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_run(uuid, text, jsonb, text, boolean, integer, integer, boolean) TO authenticated, service_role;