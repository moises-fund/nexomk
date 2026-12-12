# Relatórios

Módulo de relatórios gerenciais sobre Pedidos, Estoque e Financeiro. Não tem tabelas próprias: lê os lançamentos reais dos outros módulos.

## Telas

| Tela                 | Rota                      | Permissão                                                  |
| -------------------- | ------------------------- | ---------------------------------------------------------- |
| Painel de relatórios | `/relatorios/painel`      | qualquer grupo de relatório; cada bloco exige o grupo dele |
| Vendas               | `/relatorios/vendas`      | `relatorios-vendas`                                        |
| Compras              | `/relatorios/compras`     | `relatorios-compras`                                       |
| Estoque              | `/relatorios/estoque`     | `relatorios-estoque`                                       |
| Financeiro           | `/relatorios/financeiro`  | `relatorios-financeiro`                                    |
| Fluxo de caixa       | `/relatorios/fluxo-caixa` | `relatorios-fluxo-caixa`                                   |
| Gerenciais           | `/relatorios/gerenciais`  | `relatorios-gerenciais`                                    |

Cada grupo tem as ações `visualizar` e `exportar` (Excel e PDF). Filtros, ordenação e página ficam na URL.

## Relatórios (57)

O catálogo fica em `src/modules/reports/config.ts`. Cada relatório aponta para uma fonte do banco e pode fixar um filtro.

- **Vendas (9)**: relação de pedidos de saída, vendas por período, por cliente, ranking de clientes, por produto, produtos mais vendidos, por categoria, por status, ticket médio.
- **Compras (7)**: relação de pedidos de entrada, compras por período, por fornecedor, ranking de fornecedores, por produto, produtos mais comprados, por categoria.
- **Estoque (15)**: posição atual, por produto, por categoria, abaixo do mínimo, sem estoque, acima do máximo, histórico de movimentações, kardex por produto, entradas por período, saídas por período, transferências, ajustes de inventário, divergências de inventário, valorização, evolução do valor do estoque.
- **Financeiro (14)**: para contas a pagar e a receber: em aberto, vencidas, a vencer, pagas/recebidas, pagamentos/recebimentos por período, por fornecedor/cliente, despesas/receitas por categoria.
- **Fluxo de caixa (6)**: diário, semanal, mensal, por conta bancária, por categoria, comparativo entre entradas e saídas (todos com saldo inicial, total de entradas, total de saídas e saldo final).
- **Gerenciais (6)**: resultado financeiro por período (comparativo e evolução de receitas e despesas), evolução das vendas e das compras, margem bruta estimada, rentabilidade por produto, rentabilidade por categoria, capital imobilizado em estoque.

## Banco de dados

| Objeto                                                                                   | Papel                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `report_run(_empresa, _relatorio, _filtros, _ordem, _desc, _limite, _pagina, _exportar)` | Leitor único, executável somente pelo servidor. Aplica filtros, ordenação e paginação e devolve `total`, `totais` e `linhas` (valores como texto decimal), depois da verificação de permissão feita com a sessão do usuário. |
| `report_options(_empresa, _fonte, _q, _selecionado)`                                     | Opções dos filtros (clientes, fornecedores, produtos, categorias, categorias financeiras, contas) para quem pode ver algum relatório.                                                               |
| `pedidos_concluidos_idx`                                                                 | `pedidos (empresa_id, tipo, concluido_em) WHERE status = 'concluido'`.                                                                                                                              |
| `estoque_movimentacoes_data_idx`                                                         | `estoque_movimentacoes (empresa_id, data_movimento)`.                                                                                                                                               |

As consultas completas estão em `drizzle/migrations/0019_relatorios_gerenciais.sql`. Fontes: `vendas-*`/`compras-*` (`pedidos`, `periodo`, `parceiro`, `produto`, `categoria`, `status`), `estoque-*` (`posicao`, `categoria`, `movimentacoes`, `transferencias`, `divergencias`, `evolucao`), `pagar-*`/`receber-*` (`parcelas`, `baixas`, `parceiro`, `categoria`), `fluxo-*` (`periodo`, `conta`, `categoria`) e `ger-*` (`resultado`, `evolucao`, `margem-produto`, `margem-categoria`, `margem-periodo`, `capital`).

Não há views nem materialized views: todas as fontes leem tabelas já indexadas por empresa e data, e a paginação e os totais rodam na mesma consulta. Materialized views ficam como opção se o volume crescer.

## Segurança

- `report_run` é `SECURITY DEFINER` com `search_path` fixo e execução exclusiva do papel de serviço; `anon` e `authenticated` não podem chamá-lo diretamente.
- Antes de usar esse leitor, as server functions consultam `allowed_companies(<grupo>, 'visualizar' | 'exportar')` com a sessão do usuário. Assim, a autorização usa a mesma regra dos demais módulos: vínculo ativo, empresa ativa, perfil ativo e permissões individuais.
- As tabelas continuam com as políticas RLS existentes; nenhuma política foi criada ou alterada.
- A ordenação recebida da tela é tratada como identificador (`%I`); os filtros entram como parâmetros, nunca concatenados.
- As server functions (`runReport`, `runReports`, `reportOptions`) exigem sessão e validam a entrada com zod; o relatório é resolvido no servidor a partir do catálogo, e os filtros fixos do relatório prevalecem. O cliente administrativo é carregado somente depois dessas validações.

## Regras de cálculo

- **Vendas e compras**: pedidos concluídos, pela data de conclusão (fuso de São Paulo), mesma regra do dashboard. A relação de pedidos e o relatório por status usam a data do pedido e todos os status.
- **Rateio**: o desconto e o acréscimo do pedido são distribuídos entre os itens proporcionalmente ao subtotal; a diferença de centavos vai para o primeiro item, então a soma dos itens é igual ao valor líquido do pedido.
- **Ticket médio**: valor ÷ quantidade de pedidos concluídos.
- **Estoque**: valor = quantidade × custo médio (`estoque_produtos`), nunca preço de venda. Situação: sem estoque (≤ 0), abaixo do mínimo, acima do máximo, normal.
- **Evolução do estoque**: saldo × custo médio de cada produto após a última movimentação até o fim de cada período.
- **Divergências de inventário**: valorizadas pelo custo médio atual (estimativa).
- **Previsto**: parcelas em aberto ou parciais, pelo vencimento e saldo pendente. Vencida = em aberto com vencimento anterior a hoje, calculado na consulta.
- **Realizado**: baixas não estornadas, pela data da baixa, por `valor_movimento` (valor + juros + multa − desconto). No fluxo de caixa, os movimentos de `financeiro_movimentos`.
- **Transferências**: fora de entradas e saídas quando não há filtro de conta; no relatório por conta aparecem em coluna própria.
- **Saldo inicial**: saldo de abertura das contas + movimentos anteriores ao período.
- **Margem bruta estimada**: valor líquido vendido − (quantidade × custo médio registrado na saída de estoque do item). Não inclui despesas, impostos nem custos financeiros.
- **Resultado financeiro**: regime de caixa, receitas recebidas − despesas pagas; não é resultado contábil.
- Filtros de categoria incluem as subcategorias.

## Exportação e impressão

- **Excel (.xlsx)** e **PDF** são gerados no navegador (`src/modules/reports/export.ts`) a partir de todas as linhas do relatório, lidas com a permissão `exportar` (limite de 20.000 linhas). Trazem Nexo MK, empresa, título, período, data e hora, filtros, dados, totais e regras de cálculo; o PDF numera as páginas.
- No Excel, números e datas mantêm o tipo (formato numérico e de data), com cabeçalho congelado e filtro automático.
- **Imprimir** usa a impressão do navegador para a página exibida, com cabeçalho próprio.

## Testes de consistência

Executados no banco dentro de uma transação desfeita ao final (nada fica gravado): compra de 10 un. a R$ 8,00, venda de 4 un. a R$ 20,00 com desconto de R$ 5,00, recebimento de R$ 40,00 + R$ 2,00 de juros e pagamento de R$ 80,00.

- As 35 fontes executam, com e sem filtro de produto e em modo de exportação.
- Vendas R$ 75,00 e compras R$ 80,00, iguais ao dashboard.
- Estoque: 6 un., R$ 48,00 a custo médio.
- Margem: receita R$ 75,00, custo R$ 32,00, margem R$ 43,00 (57,33%).
- A receber em aberto R$ 35,00, igual ao dashboard; nenhuma vencida.
- Receitas R$ 42,00, despesas R$ 80,00; fluxo com saldo inicial R$ 1.000,00, entradas R$ 42,00, saídas R$ 80,00, saldo final R$ 962,00, previsto R$ 35,00 — iguais à tela de fluxo de caixa e ao saldo do dashboard.
- Ordenação inválida e chamada sem sessão são recusadas.

Testes automáticos: `src/test/reports.test.ts` e `src/test/reports-export.test.ts`.

## Balanço Financeiro

Aberto em **Relatórios → Gerenciais → Relatório → Balanço Financeiro** (`r=ger-balanco`), sem item de menu nem rota própria. Tela em `src/modules/reports/balance-page.tsx`; gráficos em `balance-charts.tsx`; Excel e PDF em `balance-export.ts`.

| Objeto | Papel |
| --- | --- |
| `categorias_financeiras.investimento` | Marca uma categoria de despesa (e as subcategorias dela) como investimento. Única alteração de estrutura; nenhuma tabela nova. |
| `report_balance_base(_empresa, _de, _ate, _f)` | Uma linha classificada por movimento realizado (`financeiro_movimentos`): grupo, valor com sinal, categoria raiz, subcategoria, conta, parceiro e documento. Fonte única dos demais leitores. |
| `report_balance(_empresa, _filtros)` | Indicadores, comparativo, categorias, subcategorias, transferências, evolução e opções de filtro. |
| `report_balance_moves(_empresa, _filtros, _ordem, _desc, _limite, _pagina, _exportar)` | Movimentações com pesquisa, ordenação, paginação e totais por grupo (limite de 20.000 linhas na exportação). |

Os três são executáveis somente pelo papel de serviço; `balanceSummary` e `balanceMoves` conferem antes `allowed_companies('relatorios-gerenciais', 'visualizar' | 'exportar')` com a sessão do usuário. A consulta usa o índice existente `financeiro_movimentos_data_idx`.

Regras:

- **Regime de caixa**, pela data do movimento. Contas em aberto não entram; baixa parcial entra pelo valor baixado (com juros e multa, menos desconto).
- **Receitas**: movimentos de baixas a receber. **Despesas**: baixas a pagar em categorias não marcadas. **Investimentos**: baixas a pagar em categoria marcada como investimento (ou descendente de uma).
- **Estornos**: valor negativo na data do estorno; o lançamento original permanece na data dele.
- **Transferências**: só a perna de débito é contada (e o estorno dela, negativo); ficam fora de receitas, despesas e resultado. Com filtro de conta, entram as que têm a conta como origem ou destino. Com filtro de situação do documento, ficam fora.
- **Resultado** = receitas − despesas, antes dos investimentos. **Margem** = resultado ÷ receitas × 100, nula sem receitas.
- **Comparativo**: período imediatamente anterior de mesma duração ou mesmo período do ano anterior; sem movimentações no período comparado, as variações ficam indisponíveis (nulas).
- Filtros: período (com atalhos), conta, categoria, subcategoria, tipo de movimentação, situação do documento. O detalhamento por categoria usa `dg`/`dr`/`ds` na URL.

Teste no banco (transação desfeita): recebimento total com juros (R$ 1.010), parcial (R$ 200 de R$ 600), conta a receber em aberto, pagamento total (R$ 400), parcial (R$ 150 de R$ 500), conta a pagar em aberto, transferência de R$ 250, investimento de R$ 2.000, estornos de pagamento (R$ 90) e de recebimento (R$ 120) e conta em 3 parcelas com 2 recebidas. Novembro: receitas R$ 1.530, despesas R$ 640, investimentos R$ 2.000, transferências R$ 250 (uma vez), resultado R$ 890, margem 58,17%; os totais das 10 movimentações são iguais aos indicadores; os estornos aparecem negativos em dezembro; outra empresa e usuário sem permissão não recebem dados.
