# Nexo MK Vendas — aplicativo do vendedor

## O que é

Uma experiência para celular dentro do próprio Nexo MK, em `/vendas`, com navegação inferior (Início, Clientes, Novo pedido, Pedidos, Perfil). Usa o mesmo login, a mesma empresa, os mesmos cadastros e as mesmas tabelas de pedidos do ERP. Pode ser instalada na tela inicial do celular.

## O que foi reaproveitado

- Login, recuperação e troca de senha, bloqueio de usuário inativo, sessão e política de senha.
- Perfis, permissões por empresa e auditoria.
- Cadastros de clientes (com prazo de pagamento), produtos (preço de venda, unidade, categoria) e formas de pagamento.
- Tabelas `pedidos`, `pedido_itens`, `pedido_parcelas`, `pedido_historico`, a numeração, os status e a gravação `save_order`.
- Limite de desconto do perfil e as configurações de pedidos de saída.
- Espelho de impressão e cópia para WhatsApp do pedido.

## O que foi criado

| Objeto | Para quê |
| --- | --- |
| `pedidos.vendedor_id`, `vendedor_nome` | Vendedor responsável (quem lançou). Pedidos antigos receberam quem os criou. |
| `pedidos.origem` (`erp` / `mobile`) | Origem do lançamento. |
| `pedidos.chave_idempotencia` | Impede pedido duplicado em duplo toque ou reenvio. |
| `vendedor_clientes` | Carteira: quais clientes cada vendedor atende. |
| Permissões `vendas-mobile` (visualizar, criar), `vendas-clientes` (visualizar), `vendas-estoque` (visualizar) | Acesso ao aplicativo, lançamento, ver todos os clientes e ver estoque. |
| Perfil `Vendedor` | Já vem com acesso ao aplicativo e lançamento de pedidos. |
| Funções `sales_*` | Leituras do vendedor, envio do pedido e gestão da carteira. |

## Regras

- O vendedor vê somente os clientes da sua carteira (ou todos, com a permissão "Ver todos os clientes") e somente os próprios pedidos.
- O preço vem da Gestão de Preços (`docs/precos.md`), pela mesma função usada no ERP. Se a tabela mudar entre montar e enviar, o preço é atualizado com aviso e o envio com preço antigo é recusado.
- O vendedor só altera preço com a permissão "Alterar preços manualmente", com justificativa e dentro do limite do perfil.
- Desconto só no total do pedido, dentro do limite do perfil e se a empresa permitir. Acima do limite o envio é recusado; um responsável lança o pedido pelo ERP.
- O servidor define data, vendedor, empresa, número e origem. O aplicativo não escolhe nenhum deles.
- O pedido chega ao ERP como rascunho ("Aguardando aprovação" no celular) e segue o fluxo normal. Estoque e contas só são gerados na conclusão, como em qualquer pedido.
- O vendedor não edita nem cancela pedidos enviados.
- A carteira é gerenciada em Usuários → usuário → "Carteira de clientes" e fica registrada na auditoria.

## Conexão

O aplicativo funciona online. O pedido em montagem fica salvo no aparelho; sem internet, o envio fica bloqueado e a tela avisa que o pedido ainda não foi enviado. Não há sincronização automática nem cópia local de clientes, preços ou pedidos.

## Limites desta versão

Sem foto de produto, metas e solicitação de novo cliente — o ERP ainda não tem essas estruturas. Desconto acima do limite segue a regra da empresa em Configurações → Preços: recusar ou enviar aguardando autorização.
