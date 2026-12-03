# Controle de Estoque

O estoque do Nexo MK é baseado em movimentações. O saldo nunca é digitado: ele é o resultado de
entradas, saídas, ajustes, transferências, inventários e estornos gravados em um livro que só
aceita inclusões.

## Telas

| Tela              | Rota                                              | Permissão para ver            |
| ----------------- | ------------------------------------------------- | ----------------------------- |
| Estoque atual     | `/estoque/atual`                                  | `estoque-atual` / visualizar  |
| Kardex do produto | `/estoque/kardex/$id`                             | `estoque-atual` / visualizar  |
| Movimentações     | `/estoque/movimentacoes`                          | `movimentacoes` / visualizar  |
| Transferências    | `/estoque/transferencias`                         | `transferencias` / visualizar |
| Inventário        | `/estoque/inventario` e `/estoque/inventario/$id` | `inventario` / visualizar     |
| Estoque no pedido | seção "Estoque" em `/pedidos/*/$id`               | visualizar o pedido           |

O código fica em `src/modules/stock` (configuração, validação, funções de servidor, consultas e
telas). As rotas apenas validam a busca, carregam os dados e renderizam a tela.

## Tabelas

| Tabela                                                   | Conteúdo                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `estoque_locais`                                         | Locais de estoque da empresa. Um é o padrão (índice único parcial) e recebe os lançamentos dos pedidos.                                                                                                                   |
| `estoque_documentos`                                     | Cabeçalho de cada operação efetivada: número sequencial por empresa, tipo, origem, documento de origem, motivo, observação, usuário, data/hora, chave de idempotência e vínculo de estorno.                               |
| `estoque_movimentacoes`                                  | Linhas do livro: produto, local, sentido (+1/−1), quantidade, custo unitário, saldo do local e do produto após a linha, custo médio após a linha, item do pedido e cópias de código, descrição, unidade, local e usuário. |
| `estoque_saldos`                                         | Saldo por produto e local, derivado das movimentações.                                                                                                                                                                    |
| `estoque_produtos`                                       | Saldo total e custo médio por produto, derivados das movimentações.                                                                                                                                                       |
| `estoque_configuracoes`                                  | Configuração por empresa; hoje só `permitir_estoque_negativo` (padrão falso, sem tela).                                                                                                                                   |
| `estoque_transferencias` / `estoque_transferencia_itens` | Transferência entre dois locais com status rascunho, efetivada, cancelada ou estornada.                                                                                                                                   |
| `estoque_inventarios` / `estoque_inventario_itens`       | Inventário físico de um local: saldo do sistema, contagem, diferença, quem iniciou e quem aprovou.                                                                                                                        |

### Relacionamentos

- Todas as tabelas têm `empresa_id` e usam chaves estrangeiras compostas `(id, empresa_id)` com
  `RESTRICT`, de modo que nada aponta para outra empresa e um produto ou local com histórico não
  pode ser excluído.
- `estoque_movimentacoes.documento_id` → `estoque_documentos`; `produto_id` → `produtos`;
  `local_id` → `estoque_locais`; `pedido_item_id` → `pedido_itens`.
- `estoque_documentos.origem` + `origem_id` apontam para o documento que gerou a operação: pedido,
  transferência, inventário ou, no estorno, a movimentação estornada. `estorno_de` e
  `estornado_por` ligam o original ao estorno.
- `estoque_transferencias.documento_id` e `estoque_inventarios.documento_id` guardam a
  movimentação gerada.

## Regras

- **Tipos de movimentação**: entrada, saída, ajuste, transferência, inventário e estorno. Origens:
  manual, ajuste, pedido de entrada, pedido de saída, transferência, inventário e estorno.
- **Estoque negativo**: bloqueado por padrão, por local. A saída falha com a mensagem
  "Estoque insuficiente de … em …: disponível X, solicitado Y". A regra lê
  `estoque_configuracoes.permitir_estoque_negativo`, pronta para uma futura configuração por empresa.
- **Status do produto**: SEM ESTOQUE com saldo ≤ 0; ESTOQUE BAIXO com estoque mínimo definido e
  saldo abaixo dele; caso contrário NORMAL. Calculado em `stock_position` e espelhado em
  `stockSituation` (`src/modules/stock/config.ts`).
- **Ajuste manual**: exige a permissão `movimentacoes` / editar, produto, quantidade, sentido
  (entrada ou saída), motivo e observação (mínimo de 5 caracteres).
- **Entrada e saída manuais**: permissão `movimentacoes` / criar. Entrada exige produto ativo.
- **Sem edição**: gatilhos recusam qualquer `UPDATE` ou `DELETE` em `estoque_movimentacoes` e
  qualquer alteração em `estoque_documentos` além de marcar o estorno uma única vez. A correção é
  sempre um estorno (`movimentacoes` / estornar), que cria um novo documento com as linhas
  invertidas e mantém o original. Estorno não pode ser estornado; o ajuste de um inventário
  aprovado também não (faz-se novo inventário ou ajuste).
- **Saldos protegidos**: `estoque_saldos` e `estoque_produtos` só aceitam escrita enquanto
  `stock_post` está gravando uma movimentação (marcador de transação `nexo.stock_post`); usuários
  não têm permissão de escrita em nenhuma tabela de estoque.
- **Transferência**: salva como rascunho; ao efetivar (`transferencias` / aprovar) gera, no mesmo
  documento, saída na origem e entrada no destino. Rascunho pode ser cancelado
  (`transferencias` / cancelar). Origem e destino devem ser locais ativos e diferentes.
- **Inventário**: iniciar (`inventario` / criar) lista os produtos do local, opcionalmente de uma
  categoria, até 2000 por inventário e um inventário aberto por local. A contagem
  (`inventario` / editar) não altera o estoque. A tela compara físico × sistema e mostra a
  diferença. Só a aprovação (`inventario` / aprovar) ajusta o estoque, usando o saldo do momento
  da aprovação; produtos não contados não são alterados. Ficam registrados quem iniciou e quem
  aprovou. Cancelar (`inventario` / cancelar) descarta as contagens.
- **Locais**: criar e editar exigem `estoque-atual` / criar e editar. O local padrão não pode ser
  inativado, nem um local com saldo ou com inventário/transferência em aberto.
- **Custo médio**: entradas com custo (manual com custo informado ou pedido de entrada, usando
  subtotal ÷ quantidade do item) recalculam o custo médio móvel do produto:
  `(saldo × custo médio + quantidade × custo) ÷ (saldo + quantidade)`. Saídas, transferências,
  inventários e estornos não recalculam; registram o custo médio vigente. Métodos fiscais de custo
  não foram implementados; `custo_medio` em `estoque_produtos` e em cada linha fica disponível
  para relatórios futuros.

## Transações

Toda gravação passa por funções PostgreSQL `SECURITY DEFINER` chamadas por funções de servidor
autenticadas. Cada chamada é uma única transação: se a movimentação não puder ser registrada, o
saldo não muda, e vice-versa.

| Função                                                                    | O que faz                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stock_post` (interna)                                                    | Único ponto que grava o livro. Bloqueia a empresa (`pg_advisory_xact_lock`), numera o documento, valida saldo por linha, atualiza `estoque_saldos` e `estoque_produtos`, grava as linhas com saldo após e registra a auditoria. |
| `stock_manual`                                                            | Entrada, saída e ajuste manuais.                                                                                                                                                                                                |
| `stock_reverse` / `stock_reverse_internal`                                | Estorno de um documento.                                                                                                                                                                                                        |
| `post_order_stock` / `stock_post_order`                                   | Lançamento do pedido no estoque.                                                                                                                                                                                                |
| `save_stock_transfer`, `change_stock_transfer`                            | Rascunho, efetivação e cancelamento de transferência.                                                                                                                                                                           |
| `start_stock_inventory`, `count_stock_inventory`, `close_stock_inventory` | Início, contagem, aprovação e cancelamento de inventário.                                                                                                                                                                       |
| `save_stock_location`                                                     | Cadastro de locais.                                                                                                                                                                                                             |
| `stock_position`, `stock_inventory_detail`, `order_stock_state`           | Leituras com conferência de permissão.                                                                                                                                                                                          |

As funções internas não podem ser chamadas por usuários (`REVOKE` de `authenticated`).

## Políticas RLS

Todas as tabelas de estoque têm RLS ativa e apenas `GRANT SELECT` para `authenticated`; não há
política de escrita.

| Tabelas                                                                         | Quem lê                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `estoque_locais`, `estoque_saldos`, `estoque_produtos`, `estoque_configuracoes` | Quem pode visualizar algum módulo de estoque na empresa (`stock_companies()`). |
| `estoque_documentos`, `estoque_movimentacoes`                                   | `movimentacoes` ou `estoque-atual` / visualizar.                               |
| `estoque_transferencias`, `estoque_transferencia_itens`                         | `transferencias` / visualizar.                                                 |
| `estoque_inventarios`, `estoque_inventario_itens`                               | `inventario` / visualizar.                                                     |

As ações são conferidas dentro de cada função com `allowed_companies(módulo, ação)`; ocultar um
botão na tela não é a proteção.

## Integração com pedidos

- Um pedido confirmado, em processamento ou concluído pode ser lançado no estoque. Pedido de
  entrada gera entrada; pedido de saída gera saída, sempre no local padrão.
- **Automático**: `change_order_status` lança o estoque ao **concluir** o pedido. Se faltar
  estoque para uma saída, a conclusão é recusada.
- **Antecipado**: o botão "Lançar … no estoque agora" no pedido chama `post_order_stock`
  (`movimentacoes` / criar).
- **Cancelamento**: cancelar um pedido que já movimentou o estoque estorna a movimentação na
  mesma transação.
- A tela do pedido mostra a situação por `order_stock_state`.

## Prevenção de movimentações duplicadas

- Índice único `(empresa_id, origem, origem_id)` em `estoque_documentos`: um pedido, uma
  transferência ou um inventário gera no máximo um documento de estoque, e um documento só pode
  ser estornado uma vez. A regra vale mesmo que a função seja chamada duas vezes ao mesmo tempo.
- `stock_post_order` e `post_order_stock` são idempotentes: se o pedido já foi lançado, devolvem o
  documento existente (por isso concluir um pedido lançado antes não duplica).
- Movimentações manuais levam uma `chave_idempotencia` gerada quando o formulário é aberto, com
  índice único por empresa; reenviar o mesmo formulário devolve a movimentação já gravada.
- O bloqueio por empresa serializa as gravações, evitando disputa de saldo e de numeração.

## Auditoria

`stock_post` grava em `auditoria` (módulo `movimentacoes`) um registro por documento com o
cabeçalho e todas as linhas, com a ação igual ao tipo: entrada, saída, ajuste, transferência,
inventário ou estorno. Transferências (criar, efetivar, cancelar), inventários (iniciar, contar,
aprovar, cancelar) e locais (criar, editar) também são auditados. O cancelamento de pedido já era
auditado e agora inclui o estorno gerado.

## Limites atuais

- Lotes, validade, números de série, reserva de estoque e múltiplas unidades por produto não foram
  implementados.
- O pedido movimenta sempre o local padrão.
- Não há tela para permitir estoque negativo.
- Relatórios de estoque e métodos fiscais de custo ficam para os próximos módulos.
