CREATE OR REPLACE FUNCTION public.sales_orders(_empresa uuid, _q text, _status text, _de date, _ate date, _ordem text, _pagina integer) RETURNS jsonb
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
  SELECT p.id, p.status, p.valor_liquido FROM public.pedidos p
  WHERE p.empresa_id = _empresa AND p.tipo = 'saida' AND p.vendedor_id = v_uid
   AND (coalesce(_status, '') IN ('', 'todos') OR p.status = _status)
   AND (_de IS NULL OR p.data_pedido >= _de) AND (_ate IS NULL OR p.data_pedido <= _ate)
   AND (v_q = '' OR p.parceiro_nome ILIKE v_like OR (v_num IS NOT NULL AND p.numero = v_num)))
 SELECT jsonb_build_object('total', (SELECT count(*) FROM base), 'soma', (SELECT coalesce(sum(b.valor_liquido) FILTER (WHERE b.status <> 'cancelado'), 0)::text FROM base b),
  'itens', (SELECT coalesce(jsonb_agg(public.sales_order_row(t.pr) ORDER BY t.ord), '[]'::jsonb) FROM (
   SELECT p AS pr, row_number() OVER (ORDER BY
     CASE WHEN v_ordem = 'data_asc' THEN p.data_pedido END ASC,
     CASE WHEN v_ordem = 'data_desc' THEN p.data_pedido END DESC,
     CASE WHEN v_ordem = 'valor_asc' THEN p.valor_liquido END ASC,
     CASE WHEN v_ordem = 'valor_desc' THEN p.valor_liquido END DESC,
     p.numero DESC) AS ord
   FROM public.pedidos p WHERE p.id IN (SELECT b.id FROM base b) ORDER BY ord LIMIT 20 OFFSET (v_pag - 1) * 20) t))
 INTO v_res;
 RETURN v_res;
END $$;