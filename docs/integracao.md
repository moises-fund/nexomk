# Integração entre Pedidos, Estoque, Financeiro e Auditoria

Nenhuma arquitetura nova: a integração acontece dentro de `change_order_status`, em uma única transação. Ou tudo é gravado (pedido, estoque, conta, parcelas, histórico, auditoria) ou nada é.

## Fluxo

```text
RASCUNHO -> CONFIRMADO -> EM PROCESSAMENTO -> CONCLUÍDO -> (CANCELADO)
               |                                  |             |
        valida parceiro,                  lança estoque    estorna estoque
        produtos, totais                  gera conta e     cancela conta
        e parcelas                        parcelas         (nada é apagado)
```

| Passo | Pedido de entrada | Pedido de saída |
| --- | --- | --- |
| Confirmar | Fornecedor e produtos ativos, itens, totais e soma das parcelas conferidos. | Cliente e produtos ativos, itens, totais e soma das parcelas conferidos. |
| Concluir | Entrada no estoque (`stock_post_order`) e conta a pagar com uma parcela por parcela do pedido (`finance_post_order`). | Saldo conferido, saída do estoque e conta a receber com as parcelas. Sem saldo, a conclusão é recusada e nada é gerado. |
| Cancelar | Antes da conclusão não há efeitos a desfazer (exceto estoque lançado antecipadamente, que é estornado). Depois da conclusão: estorno do estoque e cancelamento da conta. | Idem. |

Decisões do usuário: estoque e contas nascem **na conclusão** do pedido; cancelamento com baixas ativas é **bloqueado** até as baixas serem estornadas manualmente (sem estorno automático de baixas).

O cancelamento também é recusado quando o estorno deixaria o estoque negativo (por exemplo, compra cuja mercadoria já foi vendida).

## Idempotência

- Estoque: índice único `(empresa_id, origem, origem_id)` em `estoque_documentos`; `stock_post_order` devolve o documento existente.
- Financeiro: índice único de conta ativa por pedido em `financeiro_titulos`; `finance_post_order` devolve a conta existente. As parcelas nascem junto com a conta, então também não se repetem.
- Status: o pedido é bloqueado (`FOR UPDATE`) e a transição repetida é recusada pelo fluxo de status.

## Consistência

Garantida por restrições e gatilhos, não pela tela: saldos só mudam por `stock_post`; movimentação sempre pertence a um documento; movimento financeiro sempre tem baixa ou transferência; baixa e movimento são gravados juntos; soma das parcelas é conferida ao criar a conta; movimentos, baixas e documentos de estoque são imutáveis (correção por estorno).

Consulta de verificação executada em 05/12/2026 sobre todo o banco, com zero ocorrências: saldo diferente da soma das movimentações, documento de estoque sem linhas ou sem pedido de origem, conta ou estoque duplicado por pedido, baixa sem movimento, baixa estornada sem movimento inverso, movimento sem origem, conta com valor diferente das parcelas, valor baixado diferente das baixas ativas, conta com valor diferente do pedido, pedido cancelado com efeito ativo. Única ocorrência de "pedido concluído sem conta": um pedido de uma empresa de teste inativa, concluído antes de o financeiro existir (o botão "Gerar conta" no pedido cobre esse caso).

## Navegação entre documentos

- Pedido -> seção **Documentos relacionados** (`order_trace`): movimentações de estoque (inclusive estornos), conta, parcelas, baixas e movimentos financeiros, cada um com link para a tela correspondente, e a lista "Quem fez o quê" com os registros de auditoria desses documentos.
- Movimentação de estoque -> pedido de origem (lista e detalhe); `/estoque/movimentacoes?ver=<id>` abre uma movimentação.
- Conta a pagar/receber -> pedido de origem (detalhe da conta).
- `order_trace` só devolve estoque para quem vê Movimentações e financeiro para quem vê Contas a pagar/receber.

## Auditoria

Quem criou, alterou, confirmou, processou, concluiu e cancelou fica em `pedido_historico` (seção Histórico) e em `auditoria`. Lançamentos e estornos de estoque, geração e cancelamento de contas, baixas, baixas parciais e estornos de baixa ficam em `auditoria` com usuário e data, e aparecem no pedido em "Quem fez o quê".

## Dashboard

`dashboard_summary(empresa, de, ate)` calcula tudo no banco; cada bloco só é devolvido para quem pode ver o módulo.

| Indicador | Regra |
| --- | --- |
| Vendas / compras do período | Soma do valor líquido dos pedidos de saída / entrada concluídos no período (data da conclusão). Pedido cancelado deixa de contar. |
| Contas a receber / a pagar | Saldo das parcelas em aberto ou parciais. |
| Contas vencidas | Parcelas em aberto com vencimento anterior a hoje. |
| Entradas / saídas previstas | Saldo das parcelas não vencidas com vencimento dentro do período. |
| Estoque baixo | Produtos ativos com saldo maior que zero e abaixo do mínimo (mesma regra da tela de estoque). |
| Saldo financeiro | Saldo inicial mais movimentos das contas bancárias ativas. |
| Fluxo de caixa | `finance_cash_flow` no período: realizado e previsto, por dia, semana ou mês conforme o tamanho do período. |

Períodos: este mês, mês anterior, este ano.

## Testes de integração (05/12/2026, empresa de teste)

No banco, em uma transação com verificações a cada passo: entrada de 10 unidades (estoque 10, conta a pagar de R$ 500,00 em 2 parcelas); repetição do lançamento de estoque, da geração da conta e da conclusão sem duplicar nada; venda de 100 unidades recusada na conclusão sem efeitos parciais; venda de 4 unidades (estoque 6, conta a receber de R$ 480,00); cancelamento da compra recusado por deixar o estoque negativo; cancelamento da venda concluída (estoque 10, conta e parcelas canceladas, rastreio com 2 movimentações); cancelamento da compra recusado com baixa ativa e sem estorno parcial do estoque; indicadores do dashboard iguais aos valores esperados.

Na tela: indicadores do dashboard, troca de período, rastreio do pedido de entrada com baixa e movimento financeiro, recusa de cancelamento com baixa ativa, navegação pedido -> movimentação -> pedido, cancelamento de venda concluída com estorno de estoque e cancelamento da conta.

Não verificado pela tela: uso com permissões parciais (as funções foram conferidas apenas pela lógica de permissão no banco).
