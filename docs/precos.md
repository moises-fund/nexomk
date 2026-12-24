# Gestão de Preços

Menu **Comercial**: Tabelas de preços, Vinculações e Histórico de alterações.

## O que foi reaproveitado

Produtos, clientes, usuários, carteira do vendedor (`vendedor_clientes`), pedidos (`save_order`, `change_order_status`), limite de desconto por perfil, permissões, configurações da empresa e o aplicativo Nexo MK Vendas.

## O que foi criado

| Objeto | Para quê |
| --- | --- |
| `tabelas_precos` | Cabeçalho: código, nome, validade, situação, modalidade e responsáveis |
| `tabela_preco_itens` | Produto, preço, quantidade mínima, observação e situação |
| `tabela_preco_faixas` | Preço a partir de uma quantidade |
| `tabela_preco_vendedores`, `tabela_preco_clientes` | Vinculações |
| `tabela_preco_historico` | Histórico que não pode ser alterado |
| `pedidos.tabela_preco_id`, `autorizacao_*`, `autorizado_*` | Tabela escolhida à mão e autorização de desconto |
| `pedido_itens.tabela_preco_*`, `preco_origem`, `preco_tabela`, `faixa_quantidade`, `preco_justificativa`, `preco_alterado_por*`, `preco_aplicado_em` | Condições congeladas no item |
| `configuracoes_empresa.preco_*` | Regras da empresa |

Migração: `0027_gestao_de_precos.sql`.

## Hierarquia

1. Tabela escolhida no pedido (só com permissão).
2. Tabela específica do cliente.
3. Tabela do vendedor responsável, pela carteira.
4. Tabela geral.
5. Sem tabela: preço do cadastro ou venda bloqueada, conforme Configurações → Preços.

Só entram tabelas ativas e vigentes na data do pedido. Produto fora da tabela aplicada segue para a próxima da lista (ou direto para a regra 5, se configurado). Duas tabelas no mesmo nível geram mensagem de conflito.

Vendedor responsável é quem lança o pedido, se o cliente estiver na carteira dele; senão, os vendedores que têm o cliente na carteira. Se eles usam tabelas diferentes, há conflito, listado em Vinculações.

## Pedidos

- A tela consulta `order_prices`; ao gravar, `save_order` recalcula cada item e recusa preço diferente sem permissão.
- Item salvo e não alterado mantém as condições da época, mesmo em rascunho reaberto. A tela oferece "Atualizar preços" quando a tabela mudou.
- Trocar cliente ou tabela pede confirmação se algum preço mudar.
- Alterar preço exige a permissão, justificativa (quando o preço vem de uma tabela) e respeita o limite do perfil; preço abaixo da tabela conta como desconto.
- Acima do limite: recusar (padrão) ou gravar aguardando autorização; sem autorização o pedido não é confirmado.

## Permissões

`tabelas-precos` (visualizar, criar, editar, inativar, duplicar, precificar, reajustar, vincular), `historico-precos` (visualizar), `precos-pedidos` (selecionar, editar, aprovar). Verificadas nas funções do banco. Quem já criava ou editava pedidos de saída recebeu `precos-pedidos:editar`, porque já digitava o preço; o perfil Vendedor não recebeu.

## Limites

- O cadastro de clientes não tem código interno; a busca usa nome, nome fantasia e CPF/CNPJ.
- Importação por Excel (.xlsx) ou CSV, até 2.000 produtos por arquivo, pelo código do produto.
