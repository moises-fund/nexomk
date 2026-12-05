# Financeiro

O financeiro trabalha com documentos financeiros e seus movimentos. Pedido, conta financeira, baixa e movimento de caixa são entidades diferentes, apenas relacionadas.

## Tabelas

| Tabela | Papel |
| --- | --- |
| `categorias_financeiras` | Categorias de receita, despesa e transferência, com hierarquia (`categoria_pai_id`, mesmo tipo do pai, sem ciclos). |
| `financeiro_titulos` | Documento financeiro: conta a pagar (`tipo = pagar`, fornecedor) ou a receber (`receber`, cliente). Guarda origem (`manual`, `pedido_entrada`, `pedido_saida` + `origem_id`), descrição, categoria, emissão, observações e totais. |
| `financeiro_parcelas` | Parcelas do documento, cada uma com vencimento, valor, juros, multa, desconto, valor baixado, saldo e status próprios. |
| `financeiro_baixas` | Baixa de uma parcela: valor baixado, data, conta bancária, forma de pagamento, juros, multa, desconto, observação, usuário e, se houver, os dados do estorno. |
| `financeiro_transferencias` | Transferência entre duas contas bancárias (operação única). |
| `financeiro_movimentos` | Livro de movimentos por conta bancária: entrada (`sentido = 1`) ou saída (`-1`), ligado a uma baixa ou a uma transferência; `estorno_de` aponta o movimento revertido. |

Relacionamentos (todos com chave composta `(id, empresa_id)` e `RESTRICT`, exceto parcelas → título, que é `CASCADE`):

```text
pedidos ─(origem_id)─> financeiro_titulos ──< financeiro_parcelas ──< financeiro_baixas ──< financeiro_movimentos >── contas_bancarias
clientes / fornecedores ─> financeiro_titulos            pedido_parcelas ─> financeiro_parcelas
categorias_financeiras ─> titulos, transferencias, movimentos
financeiro_transferencias ──< financeiro_movimentos (2 por transferência)
formas_pagamento ─> parcelas, baixas
```

## Valores e status

- Todos os valores são `NUMERIC(14,2)`; trafegam como texto decimal e são calculados com `BigInt` em `src/modules/finance/calc.ts`.
- `valor_atualizado = valor_original + juros + multa − desconto` e `saldo = valor_original − valor_baixado` são colunas calculadas pelo banco.
- O valor do documento é sempre a soma das parcelas; os totais do documento são recalculados a partir das parcelas (`finance_refresh_title`).
- Status gravados: `aberto`, `parcial`, `quitado`, `cancelado`. Na tela aparecem como Aberto, Parcialmente pago/recebido, Pago/Recebido e Cancelado.
- **Vencido** não é gravado: é derivado na leitura (parcela aberta ou parcial com vencimento anterior a hoje, no horário de Brasília).

## Baixa e estorno

`finance_settle` (permissão `baixar`), em uma transação: valida parcela, documento, valores, data e conta bancária; grava a baixa; grava o movimento financeiro (entrada para receber, saída para pagar) no valor `baixado + juros + multa − desconto`; atualiza parcela e documento; registra auditoria (`baixa` ou `baixa_parcial`). O valor baixado não pode passar do saldo da parcela; a data não pode ser futura nem anterior ao saldo inicial da conta. Uma chave de idempotência impede baixa duplicada.

`finance_reverse_settlement` (permissão `estornar`): a baixa nunca é apagada. Grava o motivo, usuário e data na baixa, lança o movimento inverso com a data do dia, devolve o saldo à parcela e recalcula o status. Auditoria `estorno`.

Gatilhos (`finance_ledger_guard`) impedem alterar ou excluir movimentos, baixas e transferências; a única alteração aceita é marcar o estorno uma vez.

## Contas bancárias, transferências e fluxo de caixa

- O saldo de uma conta é `saldo_inicial + entradas − saídas` dos movimentos (`finance_accounts`, `finance_statement`). Não existe campo de saldo editável.
- `finance_transfer` grava a transferência e os dois movimentos (saída na origem, entrada no destino) juntos; `finance_reverse_transfer` lança os dois inversos.
- `finance_cash_flow`: **realizado** usa apenas movimentos registrados; **previsto** usa o saldo das parcelas ainda não baixadas, pela data de vencimento. Filtros de período, conta, categoria (inclui subcategorias) e tipo; visão diária, semanal ou mensal. Sem filtro de conta, transferências são ignoradas (não mudam o caixa total). Um estorno aparece como movimento inverso na data do estorno. O previsto não é filtrado por conta.

## Integração com pedidos

- Ao **confirmar** um pedido, `change_order_status` chama `finance_post_order`: pedido de entrada gera conta a pagar; pedido de saída gera conta a receber, com uma parcela por parcela do pedido (ou uma parcela única na data do pedido).
- Um índice único `(empresa_id, origem, origem_id)` para documentos não cancelados impede geração duplicada; a função devolve o documento existente.
- Pedidos confirmados antes do módulo podem gerar a conta pelo botão no pedido (`post_order_finance`, permissão `criar` em contas a pagar/receber).
- Ao **cancelar** o pedido, a conta é cancelada junto. Se houver baixa não estornada, o cancelamento do pedido é recusado.
- Contas geradas por pedido não têm parceiro, emissão nem parcelas editáveis.

## Segurança (RLS)

Nenhum usuário grava direto nas tabelas (somente `SELECT` concedido). Leitura por política:

| Tabela | Quem lê |
| --- | --- |
| `financeiro_titulos`, `financeiro_parcelas`, `financeiro_baixas` | `visualizar` em `contas-pagar` (tipo pagar) ou `contas-receber` (tipo receber) |
| `financeiro_movimentos` | `visualizar` em `contas-bancarias` ou `fluxo-caixa` |
| `financeiro_transferencias` | `visualizar` em `transferencias-financeiras` |
| `categorias_financeiras` | `visualizar` em qualquer módulo do financeiro |

Gravações passam por funções `SECURITY DEFINER` que conferem a permissão da ação na empresa:

| Função | Permissão |
| --- | --- |
| `save_finance_title` | `criar` / `editar` em contas a pagar ou a receber |
| `cancel_finance_title` | `cancelar` |
| `finance_settle` | `baixar` |
| `finance_reverse_settlement` | `estornar` |
| `finance_transfer`, `finance_reverse_transfer` | `criar` / `estornar` em `transferencias-financeiras` |
| `save_finance_category` | `criar` / `editar` em `categorias-financeiras` |

Auditoria (`auditoria`): criar, editar, baixa, baixa_parcial, estorno, cancelar e transferencia.

## Limites atuais

- Juros e multa são informados na baixa; não há cálculo automático por atraso.
- Não há lançamento avulso direto na conta bancária (toda movimentação vem de baixa ou transferência), nem conciliação bancária.
- A tela "Baixa de documentos" usa as permissões de contas a pagar/receber para decidir o que mostrar e baixar.
- Relatórios financeiros da área "Relatórios" continuam fora deste módulo.
