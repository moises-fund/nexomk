# Fundação Nexo MK

- [x] Autenticação, recuperação e alteração de senha.
- [x] Empresa, perfis, vínculos, permissões e auditoria com RLS.
- [x] Navegação privada e páginas vazias dos módulos solicitados.
- [x] Verificação, testes e documentação da arquitetura.

## Cadastros

- [x] Criar sete cadastros com vínculos por empresa, validação, RLS e auditoria.
- [x] Implementar listas, pesquisa, filtros, ordenação, paginação e formulários com permissões.
- [x] Verificar os fluxos autenticados, testar regras e documentar decisões e limites.

## Pedidos

- [x] Criar pedidos de entrada e saída com itens, parcelas, histórico, status e cancelamento, com gravação transacional e auditoria.
- [x] Implementar listagem com filtros e tela do pedido com ações por status e permissão.
- [x] Verificar os fluxos, testar regras de valores, parcelas e transições e documentar a integração futura com estoque e financeiro.

## Estoque

- [x] Criar a base do estoque por movimentações: locais, documentos, saldos, custo médio, transferências, inventário e integração com pedidos.
- [x] Implementar telas de estoque atual, kardex, movimentações, transferências e inventário, e o lançamento de estoque no pedido.
- [x] Verificar os fluxos, testar regras e documentar tabelas, transações, RLS e idempotência.

## Financeiro

- [x] Criar a base do financeiro: categorias, contas a pagar e a receber, parcelas, baixas, estornos, movimentos, transferências e geração na conclusão do pedido.
- [x] Implementar telas de contas a pagar, contas a receber, baixa de documentos, contas bancárias com extrato, transferências, fluxo de caixa e categorias financeiras.
- [x] Verificar os fluxos, testar regras e documentar tabelas, transações, RLS e integrações.

## Conciliação bancária

- [x] Gerar contas a pagar e a receber somente na conclusão do pedido, junto com o estoque.
- [x] Importar extratos bancários por CSV e conciliar os lançamentos com os movimentos do financeiro.
- [x] Testar regras e fluxo na tela e documentar.

## Integração dos módulos

- [x] Cancelamento de pedido concluído com estorno de estoque e cancelamento da conta; rastreio do pedido no banco.
- [x] Dashboard com indicadores reais (vendas, compras, contas, vencidas, estoque baixo, saldo, previstos, fluxo de caixa).
- [x] Navegação entre pedido, estoque, conta, parcelas, baixas e movimentos, e linha do tempo de auditoria.
- [x] Testes de integração dos fluxos de entrada, saída, cancelamento e duplicidade; documentação.

## Gestão de usuários, perfis e permissões

- [x] Base no banco: nome de usuário, status de perfil, permissões individuais, proteções e operações protegidas.
- [x] Operações do servidor: cadastrar, editar, ativar/desativar, redefinir senha, perfis, permissões e auditoria.
- [x] Telas de usuários, detalhes do usuário, perfis, permissões e auditoria; bloqueio de inativo e troca de senha no primeiro acesso.
- [x] Ações separadas para confirmar, processar e concluir pedidos e para entradas, saídas e ajustes de estoque.
- [x] Testes funcionais e de segurança (18 cenários) e documentação em `docs/usuarios.md`.

## Pedido: estoque, espelho, WhatsApp e prazo do cliente

- [x] Estoque disponível e saldo previsto por item ao lançar o pedido.
- [x] Imprimir espelho do pedido e enviar cópia ao cliente pelo WhatsApp (conversa pronta).
- [x] Prazo de pagamento opcional no cadastro do cliente, aplicado nas parcelas do pedido.
- [x] Verificar as três melhorias na tela.
- [x] Limpar a base: manter empresa SOFTWARES MK, seus usuários e perfis e o plano de contas; apagar todo o resto.

## Relatórios

- [x] Leitor único no banco com filtros, ordenação, paginação e totais; permissões de visualizar e exportar por grupo.
- [x] 57 relatórios de vendas, compras, estoque, financeiro, fluxo de caixa e gerenciais.
- [x] Painel de relatórios com indicadores e gráficos por período.
- [x] Exportação para Excel e PDF e impressão.
- [x] Testes de consistência com o dashboard e o fluxo de caixa; documentação em `docs/relatorios.md`.

## Parceiro único

- [x] Escolher cliente ou fornecedor em pedidos e em contas a pagar/receber, sem cadastro duplicado.

## Configurações

- [x] Base no banco: configurações tipadas por empresa, permissões por seção, gravação única com auditoria.
- [x] Regras ligadas a pedidos, estoque, financeiro, relatórios, notificações, sessão, senha e aparência.
- [x] Tela de Configurações com dez seções, alterações pendentes, confirmação crítica e histórico.
- [x] Testes das regras no banco e na tela; documentação em `docs/configuracoes.md`.
- [ ] Fluxo de aprovações (pedidos, ajustes de estoque, estornos) — aguarda definição de um módulo próprio.

## Balanço Financeiro

- [x] Marcação "Investimento" nas categorias de despesa.
- [x] Leitores do balanço no banco (indicadores, comparativo, categorias, transferências, evolução, movimentações).
- [x] Tela dentro de Relatórios → Gerenciais → Relatório, com filtros, gráficos, detalhamento, Excel, PDF e impressão.
- [x] Testes dos 12 cenários no banco, da tela e documentação.

## Nexo MK Vendas

- [x] Base no banco: vendedor, origem e chave contra duplicidade no pedido; carteira de clientes; permissões e perfil Vendedor.
- [x] Leituras do vendedor e envio do pedido pela gravação do ERP (chega aguardando o escritório).
- [x] Telas do celular: início, clientes, novo pedido em 5 etapas, pedidos, perfil; carteira na tela do usuário.
- [x] Instalação na tela inicial, rascunho salvo no aparelho e aviso sem conexão.
- [x] Testes das regras no banco e na tela; documentação em `docs/vendas.md`.
- [ ] Autorização de desconto acima do limite — depende do fluxo de aprovações.


## Gestão de Preços

- [ ] Base no banco: tabelas, itens, faixas, vínculos, histórico, permissões e cálculo central do preço.
- [ ] Pedido: preço da tabela, cópia congelada, alteração manual com justificativa e autorização acima do limite.
- [ ] Telas: Tabelas de preços, Vinculações, Histórico, consulta no cliente e configurações.
- [ ] Nexo MK Vendas usando o mesmo cálculo de preço.
- [ ] Testes dos 12 cenários e documentação em `docs/precos.md`.
