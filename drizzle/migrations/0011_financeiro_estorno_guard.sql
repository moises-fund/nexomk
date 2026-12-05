CREATE OR REPLACE FUNCTION public.finance_ledger_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_free text[] := ARRAY['estornada_em','estornada_por','estornada_por_nome','motivo_estorno','valor_movimento'];
BEGIN
 IF TG_OP = 'DELETE' THEN
  RAISE EXCEPTION 'Um registro financeiro efetivado não pode ser excluído; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 IF TG_TABLE_NAME = 'financeiro_movimentos' THEN
  RAISE EXCEPTION 'Um movimento financeiro não pode ser alterado; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 -- valor_movimento is a generated column: it is still empty in NEW inside a BEFORE trigger and is derived from guarded columns.
 IF OLD.estornada_em IS NOT NULL OR NEW.estornada_em IS NULL
  OR (to_jsonb(NEW) - v_free) IS DISTINCT FROM (to_jsonb(OLD) - v_free) THEN
  RAISE EXCEPTION 'Um registro financeiro efetivado não pode ser alterado; registre um estorno.' USING ERRCODE = 'NX001';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.finance_ledger_guard() FROM PUBLIC, anon, authenticated;

CREATE INDEX categorias_financeiras_pai_fk_idx ON public.categorias_financeiras (categoria_pai_id, empresa_id);
CREATE INDEX financeiro_titulos_cliente_fk_idx ON public.financeiro_titulos (cliente_id, empresa_id);
CREATE INDEX financeiro_titulos_fornecedor_fk_idx ON public.financeiro_titulos (fornecedor_id, empresa_id);
CREATE INDEX financeiro_titulos_categoria_fk_idx ON public.financeiro_titulos (categoria_id, empresa_id);
CREATE INDEX financeiro_titulos_pedido_fk_idx ON public.financeiro_titulos (origem_id, empresa_id);
CREATE INDEX financeiro_parcelas_titulo_fk_idx ON public.financeiro_parcelas (titulo_id, empresa_id);
CREATE INDEX financeiro_parcelas_forma_fk_idx ON public.financeiro_parcelas (forma_pagamento_id, empresa_id);
CREATE INDEX financeiro_baixas_titulo_fk_idx ON public.financeiro_baixas (titulo_id, empresa_id);
CREATE INDEX financeiro_baixas_parcela_fk_idx ON public.financeiro_baixas (parcela_id, empresa_id);
CREATE INDEX financeiro_baixas_conta_fk_idx ON public.financeiro_baixas (conta_bancaria_id, empresa_id);
CREATE INDEX financeiro_baixas_forma_fk_idx ON public.financeiro_baixas (forma_pagamento_id, empresa_id);
CREATE INDEX financeiro_transferencias_origem_fk_idx ON public.financeiro_transferencias (conta_origem_id, empresa_id);
CREATE INDEX financeiro_transferencias_destino_fk_idx ON public.financeiro_transferencias (conta_destino_id, empresa_id);
CREATE INDEX financeiro_transferencias_categoria_fk_idx ON public.financeiro_transferencias (categoria_id, empresa_id);
CREATE INDEX financeiro_movimentos_conta_fk_idx ON public.financeiro_movimentos (conta_bancaria_id, empresa_id);
CREATE INDEX financeiro_movimentos_baixa_fk_idx ON public.financeiro_movimentos (baixa_id, empresa_id);
CREATE INDEX financeiro_movimentos_transferencia_fk_idx ON public.financeiro_movimentos (transferencia_id, empresa_id);
CREATE INDEX financeiro_movimentos_categoria_fk_idx ON public.financeiro_movimentos (categoria_id, empresa_id);