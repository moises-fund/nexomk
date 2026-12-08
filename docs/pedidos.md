# Pedidos — Nexo MK

## Entrega

Pedidos de entrada (fornecedor) e de saída (cliente) com itens, totais automáticos, condição de pagamento, parcelas, fluxo de status, histórico e cancelamento com motivo. Empresa, permissões, cadastros e auditoria existentes foram reaproveitados; nada foi recriado.

O pedido é um documento comercial. Ao ser concluído ele movimenta o estoque e gera a conta a pagar ou a receber, no mesmo passo (ver `docs/integracao.md`); ele **não** é a conta e **não** emite NF-e.

## Tabelas criadas

| Tabela             | Conteúdo                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pedidos`          | Tipo (`entrada`/`saida`), número sequencial por empresa e tipo, cliente ou fornecedor, data, previsão de entrega, condição de pagamento, observações, status, quantidade de itens, valor total, desconto, acréscimo, valor líquido, responsáveis e datas de confirmação, conclusão e cancelamento, motivo e status anterior ao cancelamento |
| `pedido_itens`     | Sequência, produto, unidade, quantidade, preço unitário, desconto, acréscimo e subtotal                                                                                                                                                                                                                                                     |
| `pedido_parcelas`  | Número, vencimento, valor e forma de pagamento                                                                                                                                                                                                                                                                                              |
| `pedido_historico` | Evento, status anterior e novo, motivo, resumo de valores, usuário e data/hora (somente inclusão)                                                                                                                                                                                                                                           |

Nome e documento do cliente/fornecedor, código e descrição do produto, unidade e nome da forma de pagamento são copiados para o pedido no momento da gravação. O documento permanece legível mesmo que o cadastro seja alterado depois.

## Valores

- Todos os valores são `NUMERIC`: dinheiro com 2 casas, quantidade com 3.
- Subtotal do item = `round(quantidade × preço, 2) − desconto + acréscimo`. Valor total = soma dos subtotais. Valor líquido = total − desconto + acréscimo.
- O banco recalcula tudo ao salvar; o que a tela envia serve apenas de entrada. Restrições de tabela repetem as fórmulas.
- Na tela, os cálculos usam inteiros exatos (centavos e milésimos), nunca ponto flutuante, e os valores trafegam como texto decimal (`src/modules/orders/money.ts`).
- Parcelas: a soma deve ser exatamente igual ao valor líquido. Ao gerar, os centavos que não dividem igualmente vão um a um para as primeiras parcelas (R$ 100,02 em 4 = 25,01 · 25,01 · 25,00 · 25,00). Vencimentos mensais mantêm o dia e respeitam meses mais curtos.

## Status

```text
RASCUNHO → CONFIRMADO → EM PROCESSAMENTO → CONCLUÍDO
    └──────────┴────────────────┴──→ CANCELADO
```

- Somente rascunhos podem ser editados.
- Confirmar exige ao menos um item, cliente/fornecedor e produtos ativos e parcelas somando o valor líquido.
- Cancelado é final: não volta a confirmado. Concluído não é editado e só pode ser cancelado, com motivo; o cancelamento estorna o estoque e cancela a conta gerada (ver `docs/integracao.md`).
- Cancelar exige motivo (5 a 500 caracteres) e registra usuário, data/hora, status anterior e novo. O pedido nunca é apagado.

## Transações e integridade

Usuários não gravam diretamente nas tabelas (apenas leitura). Toda gravação passa por duas operações do banco, cada uma em uma única transação:

- `save_order(empresa, tipo, id, dados)`: cria ou edita o rascunho — cabeçalho, itens, parcelas, histórico e auditoria. Qualquer falha desfaz tudo.
- `change_order_status(empresa, id, status, motivo)`: confirma, processa, conclui ou cancela, com bloqueio da linha do pedido.

Gatilhos repetem as regras para qualquer gravação, inclusive administrativa: transições inválidas, alteração de pedido que não é rascunho, alteração de itens/parcelas fora de rascunho e alteração do histórico são rejeitadas. Empresa, tipo e número são imutáveis. A numeração usa bloqueio transacional por empresa e tipo.

Vínculos com cliente, fornecedor, produto, unidade e forma de pagamento usam `(id, empresa_id)` com exclusão restrita: não há vínculo entre empresas e cadastros usados em pedidos não podem ser excluídos (devem ser inativados).

## Permissões

Módulos `pedidos-entrada` e `pedidos-saida`, com as ações já existentes:

| Ação         | Permite                                     |
| ------------ | ------------------------------------------- |
| `visualizar` | Listar e abrir pedidos (RLS)                |
| `criar`      | Criar rascunho                              |
| `editar`     | Editar rascunho                             |
| `aprovar`    | Confirmar, iniciar processamento e concluir |
| `cancelar`   | Cancelar                                    |

As permissões são conferidas no banco, por empresa ativa e vínculo ativo; os botões apenas espelham essas regras. A ação `excluir` não é usada: pedidos não são apagados.

## Auditoria

Cada pedido gera registros em `auditoria` com módulo `pedidos-entrada`/`pedidos-saida`: criação (`insert`), edição (`update`, com valores anteriores e posteriores), `confirmar`, `processar`, `concluir` e `cancelar`. Um registro adicional (`pedido_itens`) guarda itens e parcelas antes e depois de cada gravação. O histórico do pedido mostra os mesmos eventos na tela.

## Rotas e código

- `/pedidos/entrada`, `/pedidos/saida`: listagem com número, data, cliente/fornecedor, itens, valor, status e ações; filtros por número, status, cliente/fornecedor e período, guardados na URL.
- `/pedidos/entrada/novo`, `/pedidos/entrada/$id` (e equivalentes de saída): tela do pedido com cabeçalho, itens, totais, parcelas, histórico e ações conforme status e permissões.

Em `src/modules/orders`: `config.ts` (status, transições, permissões), `money.ts` (aritmética exata e parcelas), `validation.ts`, `orders.functions.ts` (funções de servidor autenticadas), `queries.ts`, `orders-list-page.tsx`, `order-page.tsx`, `order-picker.tsx`, `order-links.tsx`.

## Integração futura

**Estoque.** Implementado: `change_order_status` lança o estoque na conclusão e estorna no cancelamento, uma única vez por pedido; os detalhes estão em `docs/estoque.md`.

**Financeiro.** Cada linha de `pedido_parcelas` já contém vencimento, valor e forma de pagamento: pedido de entrada origina contas a pagar, pedido de saída origina contas a receber, uma por parcela, referenciando `pedido_parcelas (id, empresa_id)`. Como a soma das parcelas é garantida igual ao valor líquido, os títulos fecham com o pedido. A opção "gera movimento financeiro" da forma de pagamento poderá decidir a baixa automática. O cancelamento deverá cancelar/estornar os títulos em aberto.

**Auditoria.** As novas transições devem ser acrescentadas dentro de `change_order_status`, para que pedido, estoque, financeiro e auditoria sejam gravados juntos ou nenhum seja.

## Verificações realizadas

- 52 testes passaram, 17 deles das regras de pedidos (transições, cálculo exato, parcelas, validações).
- No navegador, com conta e empresa de teste: pedido de saída de R$ 3.000,00 em 3 parcelas de R$ 1.000,00 (10/12/2026, 10/01/2027, 10/02/2027); bloqueio de parcelas com diferença de 1 centavo; rascunho → confirmado → em processamento → concluído; tela somente leitura após confirmar; cancelamento exigindo motivo; filtros por status e número; pedido de entrada com fornecedor, preço de custo e numeração própria.
- Direto no banco: reabertura de pedido cancelado, edição e cancelamento de pedido concluído, salto de etapas, confirmação sem parcelas, alteração de itens/parcelas/histórico fora de rascunho e uso por usuário sem vínculo foram rejeitados.
- Os dados de teste foram removidos; a empresa de teste ficou inativa.

## Limites desta etapa

Sem contas a pagar/receber, NF-e ou dados fiscais. Sem cadastro reutilizável de condições de pagamento: a condição é um texto do pedido e as parcelas são geradas na própria tela. A unidade do item é a unidade do produto (múltiplas unidades permanecem como extensão futura). Não há impressão/PDF do pedido.

## Estoque no lançamento, espelho e WhatsApp

- **Estoque disponível**: em pedidos em rascunho, cada item mostra o saldo do produto no local padrão (onde o pedido lança) e o saldo previsto após o pedido, somando todas as linhas do mesmo produto. A leitura é a função `order_stock_available`, que exige permissão de visualizar pedidos daquele tipo; é só informativa, o bloqueio de estoque negativo continua na conclusão do pedido.
- **Imprimir espelho**: pedido salvo pode ser impresso (ou salvo em PDF) pelo botão "Imprimir espelho"; o conteúdo vem do pedido gravado, não do rascunho em edição.
- **Enviar no WhatsApp** (pedidos de saída): abre a conversa com o telefone do cadastro do cliente e o resumo do pedido já escrito (`src/modules/orders/share.ts`). O sistema não envia mensagens sozinho.
- **Prazo do cliente**: se o cliente tem prazo de pagamento, o pedido preenche a condição de pagamento e oferece "Usar prazo do cliente", que gera uma parcela por prazo a partir da data do pedido.

## Parceiro: cliente ou fornecedor

Em qualquer pedido (entrada ou saída) e em qualquer conta a pagar ou a receber, o parceiro pode ser escolhido no cadastro de clientes **ou** no de fornecedores, pelo seletor "Clientes | Fornecedores". O documento guarda um único vínculo (`cliente_id` ou `fornecedor_id`); `save_order` e `save_finance_title` recebem `parceiro_origem` e, sem ele, usam o cadastro padrão do tipo do documento. Nenhuma tabela nova foi criada e nenhum cadastro é copiado de um lado para o outro. Os relatórios filtrados por cliente consideram apenas documentos vinculados a clientes; os filtrados por fornecedor, apenas a fornecedores.
