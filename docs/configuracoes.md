# Configurações

Tela: **Administração → Configurações**. Seções: Geral, Pedidos, Estoque, Financeiro, Documentos, Notificações, Segurança, Personalização, Relatórios e Histórico.

## Onde os dados ficam

| Estrutura | Conteúdo |
| --- | --- |
| `empresas` (já existia) | Dados cadastrais; a seção Geral só exibe e leva ao cadastro da empresa. |
| `configuracoes_empresa` (nova, 1 por empresa) | Nome do sistema, logotipo, cor principal, notificações, sessão e senha, padrões dos relatórios. |
| `pedido_configuracoes` (nova, por empresa e tipo `entrada`/`saida`) | Prefixo, dígitos, número inicial, observações padrão, desconto, acréscimo, reabrir confirmado, cancelar concluído. |
| `financeiro_configuracoes` (nova, por empresa e tipo `pagar`/`receber`) | Categoria e conta padrão, baixa parcial, vencimento, juros, multa, desconto, percentuais e tolerância. |
| `estoque_configuracoes` (já existia, ampliada) | Controle ativo, estoque negativo, movimentação manual, transferências, mínimo e máximo padrão. |
| `perfis.limite_desconto` (coluna nova) | Limite de desconto do perfil em pedidos de saída. |
| `profiles.preferences` (já existia) | Tema, densidade e blocos ocultos do dashboard, por usuário. |
| Arquivos `empresa-logos` | Logotipo, pasta por empresa. |

Todas as tabelas novas referenciam `empresas` (exclusão em cascata); categoria e conta padrão usam chave composta `(id, empresa_id)` com RESTRICT. Cada empresa recebe suas linhas com os padrões ao ser criada.

## Acesso

- Leitura: usuários ativos da empresa (os módulos dependem das regras). Escrita direta: ninguém.
- Gravação: função `save_settings(empresa, seção, dados)`, que exige `configuracoes:visualizar` e a permissão da seção — `configuracoes-gerais` (Geral, Documentos, Notificações, Relatórios), `-pedidos`, `-estoque`, `-financeiro`, `-seguranca`, `-personalizacao`, ação `editar`.
- Histórico: `settings_history` exige `configuracoes:visualizar`; os registros ficam em `auditoria` (módulo `configuracoes`), com valor anterior e novo, e não podem ser alterados nem apagados.
- Logotipo: leitura para usuários da empresa; envio e exclusão para quem tem `configuracoes-gerais:editar`.
- Preferências pessoais: `save_my_preferences`, sempre do próprio usuário.

## Efeito de cada configuração

| Configuração | Onde é aplicada |
| --- | --- |
| Número inicial | `save_order`: próximo número = maior entre o último + 1 e o inicial. Um inicial menor ou igual ao último pedido é recusado com explicação. |
| Prefixo e dígitos | Exibição do número na lista, no pedido, no espelho, no WhatsApp e no rastreio; o número gravado não muda. |
| Observações padrão | Preenchem as observações de um novo pedido. |
| Permitir desconto / acréscimo | `save_order` recusa; a tela bloqueia os campos. |
| Limite de desconto por perfil | `save_order` (pedidos de saída): desconto total ÷ valor bruto. |
| Alterar pedidos confirmados | `change_order_status` aceita confirmado → rascunho (permissão `editar`), se o pedido não tiver estoque lançado; evento `reabertura` no histórico. |
| Cancelar pedidos concluídos | `change_order_status` recusa quando desligado. |
| Controle de estoque | Desligado: pedidos concluem sem lançar estoque; movimentações, transferências e inventários são recusados (estornos continuam). |
| Estoque negativo | `stock_post` (já existia). Não pode ser bloqueado enquanto houver saldo negativo. |
| Movimentação manual | `stock_manual` recusa entradas e saídas avulsas (ajustes continuam). |
| Transferências | `save_stock_transfer` e a efetivação são recusadas. |
| Mínimo e máximo padrão | Sugeridos no cadastro de um novo produto. |
| Categoria padrão | Contas geradas por pedidos (`finance_post_order`) e sugestão em nova conta. |
| Conta padrão | Vem selecionada na baixa. |
| Baixa parcial, juros, multa, desconto | `finance_settle` recusa; a tela bloqueia os campos. |
| Juros e multa padrão | Sugeridos na baixa de parcela vencida (multa sobre o saldo; juros ao mês proporcionais aos dias). |
| Tolerância | `finance_settle`: diferença até o valor vira desconto e a parcela é quitada. |
| Alteração de vencimento | `save_finance_title` recusa mudar vencimentos de conta já lançada. |
| Notificações | `notifications_summary` alimenta o sino, respeitando as permissões do usuário. |
| Sessão por inatividade | O navegador encerra a sessão após o tempo sem uso (vale entre abas). |
| Uma sessão por usuário | Ao entrar, as outras sessões do usuário são encerradas (até 1 hora para expirar). |
| Política de senhas | Troca de senha, primeiro acesso e, no servidor, cadastro e redefinição por administrador. |
| Cor, nome e logotipo | Menu, espelho do pedido e relatórios. |
| Relatórios | Período e paginação padrão, totais, formato em destaque, logotipo, cabeçalho e rodapé (tela, impressão, Excel e PDF). |

## Regras fixas (sem opção)

Numeração automática; motivo no cancelamento, nos ajustes e nos estornos; custo médio ponderado; confirmação em operações críticas; auditoria; idioma português, datas `dd/mm/aaaa`, números `1.234,56`, moeda BRL e horário de Brasília.

## Dependem de módulos futuros

- Aprovação antes da confirmação de pedidos, aprovação de ajustes de estoque e de estornos, e o aviso de pedidos pendentes de aprovação: precisam de um fluxo de aprovações.
- Reinicialização anual da numeração: exigiria número composto por ano.
- Idioma, formatos de data e número, moeda e fuso configuráveis: exigem internacionalização.
- Consulta de tentativas de autenticação dentro do sistema.
- Prefixo e máscara para contas, baixas e movimentações, e nos relatórios (hoje mostram o número puro).
- A política de senhas não é aplicada no link "Esqueci a senha" (a empresa só é conhecida depois da entrada); vale a regra básica.
