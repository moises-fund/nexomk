# Gestão de usuários, perfis e permissões

## Estruturas reaproveitadas
- Login, sessão, recuperação e hash de senha: serviço de autenticação já existente (nenhuma tabela paralela de usuários).
- `profiles` (dados pessoais), `user_roles` (vínculo usuário × empresa × perfil, com status), `perfis`, `permissoes`, `perfil_permissoes` e `auditoria`.
- `allowed_companies`, `my_permissions`, `stock_companies` e `finance_companies` continuam sendo o ponto único de verificação de todos os módulos.

## Banco de dados
Alterado:
- `profiles.username` (único, minúsculo); o próprio usuário só edita nome, avatar e preferências.
- `user_roles.observacoes` e `user_roles.trocar_senha`.
- `perfis.status` (ativo/inativo).
- `permissoes.disponivel` (ações que o sistema realmente verifica) e novas ações: `confirmar`, `processar`, `concluir` (pedidos) e `entrada`, `saida`, `ajustar` (movimentações). Perfis que tinham as ações antigas receberam as novas equivalentes.

Criado:
- `usuario_permissoes` (vínculo × permissão × `conceder`/`negar`).

`perfis`, `user_roles`, `perfil_permissoes`, `usuario_permissoes` e `auditoria` são somente leitura para os usuários; toda gravação passa pelas funções abaixo.

## Hierarquia de permissões
1. Permissão individual **retirada** (`negar`) prevalece sobre tudo.
2. Permissão individual **concedida** soma ao perfil.
3. Perfil ativo concede suas permissões; perfil inativo não concede nada.
4. Usuário inativo, empresa inativa, sessão encerrada, login bloqueado ou troca de senha pendente: nenhuma permissão.

## Operações (funções do banco chamadas por funções do servidor)
| Função do servidor | Função do banco | Permissão exigida |
| --- | --- | --- |
| `accessUsers`, `accessUserDetail` | `access_users`, `access_user_detail` | usuarios/visualizar |
| `accessProfiles` | `access_profiles`, `access_catalog` | visualizar usuários, perfis ou permissões |
| `createAccessUser` | `access_check_new_user`, `access_attach_user` | usuarios/criar |
| `updateAccessUser` | `save_access_user` | usuarios/editar |
| `resetAccessPassword` | `access_target`, `access_admin_event` | usuarios/editar |
| `saveAccessProfile` | `save_access_profile` | perfis/criar ou editar; permissoes/editar para alterar permissões |
| `saveUserPermissions` | `save_user_permissions` | permissoes/editar |
| `accessAudit` | `access_audit` | auditoria/visualizar |

Modificados: `change_order_status` (ação própria para confirmar, processar e concluir), `stock_manual` (entrada, saída e ajuste) e `getFoundation` (situação do vínculo e troca de senha).

## Regras de segurança
- Toda verificação ocorre no banco com o usuário autenticado; o cliente nunca envia permissões.
- Funções do servidor respondem 401 sem sessão e 403 sem permissão.
- Ninguém concede ou altera permissão que não possui, nem altera usuário com mais acesso que o seu.
- Ninguém altera o próprio perfil, status ou permissões.
- A empresa mantém ao menos um administrador ativo (quem visualiza, cria e edita usuários e perfis e visualiza e edita permissões); as alterações são serializadas por empresa (`access_lock`).
- Desativar o usuário bloqueia o login e zera as permissões de sessões abertas; a tela se atualiza em até 15 segundos.
- A senha inicial só deixa de ser exigida quando a senha é realmente trocada.
- Usuários nunca são excluídos fisicamente; são desativados.

## Auditoria
Criação e alteração de vínculos, perfis, permissões de perfil e individuais, dados cadastrais, e-mail e redefinição de senha geram registro com responsável, registro afetado, operação, valores e horário. Senhas nunca são registradas.

## Telas
`/usuarios`, `/usuarios/$id`, `/administracao/perfis`, `/administracao/permissoes`, `/administracao/auditoria`, além do bloqueio de acesso desativado e da troca de senha no primeiro acesso.

## Limites
- O login é por e-mail; o nome de usuário é identificação única.
- Relatórios e Configurações ainda não têm funcionalidade e não aparecem na configuração de permissões.
- Exportação de relatórios não existe no sistema e por isso não há permissão para ela.
