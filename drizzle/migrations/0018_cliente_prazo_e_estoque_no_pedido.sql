ALTER TABLE public.clientes ADD COLUMN prazo_pagamento text NOT NULL DEFAULT '';
ALTER TABLE public.clientes ADD CONSTRAINT clientes_prazo_pagamento_check
  CHECK (prazo_pagamento ~ '^([0-9]{1,3}(/[0-9]{1,3}){0,23})?$');
COMMENT ON COLUMN public.clientes.prazo_pagamento IS 'Prazo opcional: dias após a data do pedido, um por parcela, separados por "/" (ex.: 30/60/90; 0 = à vista).';

-- Balance of the order's products in the location orders post to (the default one).
CREATE OR REPLACE FUNCTION public.order_stock_available(_empresa uuid, _tipo text, _produtos uuid[])
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_local uuid; v_negativo boolean; v_saldos jsonb;
BEGIN
 IF _tipo NOT IN ('entrada','saida')
  OR _empresa NOT IN (SELECT public.allowed_companies('pedidos-' || _tipo, 'visualizar')) THEN
  RAISE EXCEPTION 'Você não tem permissão para esta ação.' USING ERRCODE = '42501';
 END IF;
 IF coalesce(array_length(_produtos, 1), 0) > 200 THEN
  RAISE EXCEPTION 'Muitos produtos na consulta.' USING ERRCODE = 'NX001';
 END IF;
 -- Same choice as stock_default_location, without creating anything.
 SELECT l.id INTO v_local FROM public.estoque_locais l
  WHERE l.empresa_id = _empresa AND (l.padrao OR l.status = 'ativo')
  ORDER BY l.padrao DESC, l.created_at LIMIT 1;
 SELECT coalesce(c.permitir_estoque_negativo, false) INTO v_negativo
  FROM public.estoque_configuracoes c WHERE c.empresa_id = _empresa;
 SELECT coalesce(jsonb_agg(jsonb_build_object('produto_id', p.id, 'quantidade', coalesce(s.quantidade, 0)::text)), '[]'::jsonb)
  INTO v_saldos
  FROM public.produtos p
  LEFT JOIN public.estoque_saldos s ON s.produto_id = p.id AND s.local_id = v_local
  WHERE p.empresa_id = _empresa AND p.id = ANY(coalesce(_produtos, '{}'::uuid[]));
 RETURN jsonb_build_object('permite_negativo', coalesce(v_negativo, false), 'saldos', v_saldos);
END $function$;
REVOKE EXECUTE ON FUNCTION public.order_stock_available(uuid, text, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.order_stock_available(uuid, text, uuid[]) TO authenticated, service_role;