DO $mig$
DECLARE v_def text; v_new text;
BEGIN
 SELECT pg_get_functiondef('public.change_order_status(uuid,uuid,text,text)'::regprocedure) INTO v_def;
 v_new := regexp_replace(v_def, 'ELSIF _status = ''cancelado'' THEN(\s+)SELECT d\.id INTO v_doc',
  'ELSIF _status = ''cancelado'' THEN
  -- Settlements are checked first so the user is told to reverse them before any stock is touched.
  IF EXISTS (SELECT 1 FROM public.financeiro_baixas b JOIN public.financeiro_titulos t ON t.id = b.titulo_id
   WHERE t.empresa_id = _empresa AND t.origem = ''pedido_'' || v_atual.tipo AND t.origem_id = _id AND t.status <> ''cancelado'' AND b.estornada_em IS NULL) THEN
   RAISE EXCEPTION ''Este pedido possui baixas financeiras. Estorne as baixas antes de cancelar o pedido.'' USING ERRCODE = ''NX001'';
  END IF;\1SELECT d.id INTO v_doc');
 IF v_new = v_def THEN RAISE EXCEPTION 'change_order_status: cancel branch not found'; END IF;
 v_def := v_new;
 v_new := regexp_replace(v_def, '(PERFORM public\.stock_reverse_internal\(_empresa, v_doc, [^;]+;)',
  'BEGIN
    \1
   EXCEPTION WHEN SQLSTATE ''NX001'' THEN
    RAISE EXCEPTION ''O pedido não pode ser cancelado porque o estorno do estoque foi recusado. %'', SQLERRM USING ERRCODE = ''NX001'';
   END;');
 IF v_new = v_def THEN RAISE EXCEPTION 'change_order_status: stock reversal not found'; END IF;
 EXECUTE v_new;
END $mig$;