ALTER TABLE public.pedidos DROP CONSTRAINT pedidos_parceiro_ck;
ALTER TABLE public.pedidos ADD CONSTRAINT pedidos_parceiro_ck CHECK (num_nonnulls(cliente_id, fornecedor_id) = 1);
ALTER TABLE public.financeiro_titulos DROP CONSTRAINT financeiro_titulos_check1;
ALTER TABLE public.financeiro_titulos ADD CONSTRAINT financeiro_titulos_parceiro_ck CHECK (num_nonnulls(cliente_id, fornecedor_id) <= 1);

DO $mig$
DECLARE
 v_def text; v_new text; r record;
BEGIN
 FOR r IN
  SELECT * FROM (VALUES
   -- save_order
   ('save_order', 'lit', $a$ v_parceiro uuid; v_pnome text;$a$, $b$ v_parceiro uuid; v_origem text; v_pnome text;$b$),
   ('save_order', 'lit', $a$ v_parceiro := nullif(_dados->>'parceiro_id', '')::uuid;$a$,
    $b$ v_parceiro := nullif(_dados->>'parceiro_id', '')::uuid;
 -- The partner may come from either registry; the default follows the order type.
 v_origem := coalesce(nullif(_dados->>'parceiro_origem', ''), CASE WHEN _tipo = 'entrada' THEN 'fornecedores' ELSE 'clientes' END);
 IF v_origem NOT IN ('clientes','fornecedores') THEN RAISE EXCEPTION 'Cadastro do parceiro inválido.' USING ERRCODE = 'NX001'; END IF;$b$),
   ('save_order', 're', $a$IF _tipo = 'entrada' THEN(\s+SELECT f\.nome, f\.cpf_cnpj, f\.status INTO v_pnome)$a$, $b$IF v_origem = 'fornecedores' THEN\1$b$),
   ('save_order', 'lit', $a$CASE WHEN _tipo = 'entrada' THEN 'Selecione um fornecedor válido.'$a$, $b$CASE WHEN v_origem = 'fornecedores' THEN 'Selecione um fornecedor válido.'$b$),
   ('save_order', 'lit', $a$CASE WHEN _tipo = 'entrada' THEN 'O fornecedor selecionado está inativo.'$a$, $b$CASE WHEN v_origem = 'fornecedores' THEN 'O fornecedor selecionado está inativo.'$b$),
   ('save_order', 'lit', $a$CASE WHEN _tipo = 'saida' THEN v_parceiro END$a$, $b$CASE WHEN v_origem = 'clientes' THEN v_parceiro END$b$),
   ('save_order', 'lit', $a$CASE WHEN _tipo = 'entrada' THEN v_parceiro END$a$, $b$CASE WHEN v_origem = 'fornecedores' THEN v_parceiro END$b$),
   -- change_order_status
   ('change_order_status', 'lit', $a$IF v_atual.tipo = 'entrada' THEN SELECT f.status INTO v_pstatus$a$, $b$IF v_atual.fornecedor_id IS NOT NULL THEN SELECT f.status INTO v_pstatus$b$),
   ('change_order_status', 'lit', $a$CASE WHEN v_atual.tipo = 'entrada' THEN 'O fornecedor do pedido está inativo.'$a$, $b$CASE WHEN v_atual.fornecedor_id IS NOT NULL THEN 'O fornecedor do pedido está inativo.'$b$),
   -- save_finance_title
   ('save_finance_title', 'lit', $a$ v_cliente uuid; v_fornecedor uuid;$a$, $b$ v_cliente uuid; v_fornecedor uuid; v_origem text;$b$),
   ('save_finance_title', 'lit', $a$v_cat_esperada := 'despesa'; v_fornecedor := v_parceiro; ELSE v_cliente := v_parceiro; END IF;$a$,
    $b$v_cat_esperada := 'despesa'; END IF;
 -- The partner may come from either registry; the default follows the account type.
 v_origem := coalesce(nullif(_dados ->> 'parceiro_origem', ''), CASE WHEN _tipo = 'pagar' THEN 'fornecedores' ELSE 'clientes' END);
 IF v_origem NOT IN ('clientes','fornecedores') THEN RAISE EXCEPTION 'Cadastro do parceiro inválido.' USING ERRCODE = 'NX001'; END IF;
 IF v_origem = 'fornecedores' THEN v_fornecedor := v_parceiro; ELSE v_cliente := v_parceiro; END IF;$b$),
   ('save_finance_title', 're', $a$IF _tipo = 'pagar' THEN(\s+SELECT f\.nome, f\.cpf_cnpj, f\.status INTO v_nome)$a$, $b$IF v_origem = 'fornecedores' THEN\1$b$),
   -- finance_title_detail
   ('finance_title_detail', 'lit', $a$'parceiro_id', coalesce(v_t.cliente_id, v_t.fornecedor_id),$a$,
    $b$'parceiro_origem', CASE WHEN v_t.fornecedor_id IS NOT NULL THEN 'fornecedores' WHEN v_t.cliente_id IS NOT NULL THEN 'clientes' END, 'parceiro_id', coalesce(v_t.cliente_id, v_t.fornecedor_id),$b$)
  ) AS t(fn, kind, old, new)
 LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT v_def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.fn;
  IF r.kind = 'lit' THEN v_new := replace(v_def, r.old, r.new); ELSE v_new := regexp_replace(v_def, r.old, r.new); END IF;
  IF v_new = v_def THEN RAISE EXCEPTION 'Trecho não encontrado em %: %', r.fn, r.old; END IF;
  EXECUTE v_new;
 END LOOP;
END
$mig$;