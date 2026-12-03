CREATE INDEX pedido_itens_pedido_empresa_idx ON public.pedido_itens (pedido_id, empresa_id);
CREATE INDEX pedido_parcelas_pedido_empresa_idx ON public.pedido_parcelas (pedido_id, empresa_id);
CREATE INDEX pedido_historico_pedido_empresa_idx ON public.pedido_historico (pedido_id, empresa_id);