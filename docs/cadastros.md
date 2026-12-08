# Cadastros — Nexo MK

## Entrega

Sete cadastros com listagem, pesquisa, filtros, ordenação, paginação, criação, edição, visualização, validação, mensagens de resultado e confirmação de exclusão. A navegação e a fundação existentes foram preservadas.

## Tabelas criadas

| Tabela | Informações principais |
| --- | --- |
| `clientes` | Pessoa física/jurídica, nome, fantasia, CPF/CNPJ, inscrição estadual, contato, endereço completo, observações e status |
| `fornecedores` | Mesma estrutura de identificação, contato e endereço, em entidade independente |
| `produtos` | Código interno/barras, descrições, categoria, unidade, custo, venda, limites de estoque, observações e status |
| `categorias` | Nome, descrição, categoria superior e status |
| `unidades_medida` | Unidade, descrição, símbolo e status |
| `formas_pagamento` | Nome, tipo, configuração de movimento automático e status |
| `contas_bancarias` | Banco, agência, conta, dígito, descrição, tipo, saldo inicial, data inicial e status |

Todas possuem empresa, identificador e datas. As tabelas existentes não foram recriadas; `auditoria` recebe registros pelos novos gatilhos, e as permissões já cadastradas são reutilizadas. Clientes, fornecedores e produtos reservam `dados_fiscais`, sem exposição ou comportamento fiscal nesta etapa.

## Relacionamentos e integridade

- Cada cadastro referencia `empresas`.
- Produtos referenciam categorias e unidades por `(id, empresa_id)`; categorias referenciam sua categoria superior da mesma forma. Não é possível vincular empresas diferentes.
- Referências usam `ON DELETE RESTRICT`: categorias com filhos/produtos e unidades utilizadas não podem ser excluídas. A tela oferece edição/inativação após o bloqueio.
- Empresa e identidade do registro são imutáveis após criação.
- A hierarquia impede autorreferência e ciclos. A validação utiliza bloqueio transacional por empresa.
- CPF/CNPJ opcionais são normalizados e, quando informados, têm dígitos verificadores validados conforme o tipo de pessoa. Documentos repetidos na mesma entidade/empresa são bloqueados.
- Código interno e código de barras informado são únicos por empresa. Unidades, formas, contas e categorias possuem regras de unicidade contextual.
- Custo, preço e limites de estoque não podem ser negativos; máximo deve ser maior ou igual ao mínimo. Valores monetários usam duas casas, quantidades usam três.
- Saldo inicial pode ser negativo, mas valores diferentes de zero exigem data inicial. Saldo atual não é armazenado como campo manual: a futura fórmula será saldo inicial mais movimentos efetivados.
- Comprimentos, status, tipos, UF, CEP, e-mail e datas são validados. Validação compartilhada no cliente/servidor é complementada pelas regras do banco.
- Índices cobrem empresa/data, empresa/status, nomes, documentos, códigos e referências; pesquisa parcial usa índices trigramas. A extensão foi isolada no esquema `extensions`.

## RLS e auditoria

As sete tabelas possuem RLS e quatro políticas cada: leitura, criação, edição e exclusão. Cada ação exige empresa ativa, vínculo ativo e permissão específica de módulo/ação por `allowed_companies`. Autenticação isolada não concede acesso; não há concessões anônimas.

As funções de aplicação exigem autenticação e usam o cliente sujeito a RLS. Gravações por essas funções exigem também leitura para que o resultado possa ser consultado. Botões espelham as permissões, mas não substituem o bloqueio no servidor/banco.

Gatilhos registram inserções, alterações e exclusões na auditoria com empresa, usuário, entidade e valores anteriores/posteriores. As funções de gatilho não podem ser invocadas diretamente por usuários comuns. As funções existentes de acesso e criação inicial permanecem disponíveis para usuários autenticados de forma intencional; os cinco avisos do verificador referentes a elas foram mantidos, sem alteração de regras fora do módulo.

## Rotas e componentes

Rotas protegidas: `/cadastros/clientes`, `/cadastros/fornecedores`, `/cadastros/produtos`, `/cadastros/categorias`, `/cadastros/unidades`, `/cadastros/formas-pagamento`, `/cadastros/contas-bancarias`.

As rotas utilizam carregadores com cache de consultas e filtros na URL. Cada uma possui metadados próprios. `/financeiro/contas-bancarias` continua como espaço não implementado, sem lógica financeira.

Em `src/modules/catalogs`:
- `config.ts`: campos, opções, filtros e colunas por cadastro.
- `validation.ts`: validação compartilhada e tipos de entrada.
- `catalogs.functions.ts`: consultas paginadas e gravações autenticadas.
- `queries.ts`: opções de consulta e carregamento inicial.
- `catalog-page.tsx`: listagem, filtros, ordenação, paginação e exclusão.
- `catalog-editor.tsx`: criação, edição e visualização.
- `relation-picker.tsx`: vínculos pesquisáveis e paginados, incluindo vínculos inativos existentes.

## Verificações realizadas

- 35 testes passaram, incluindo 24 testes das regras de cadastros.
- Conta isolada criou e consultou os sete cadastros no navegador.
- Verificados edição de cliente, filtro de status, pesquisa, paginação com 12 clientes e visualização após gravação.
- Verificados categoria/subcategoria, produto com categoria/unidade, bloqueio de ciclo, bloqueio de exclusão de unidade utilizada e inativação sem perda do vínculo.
- Banco rejeitou documento inválido, limites de estoque inválidos e gravação em outra empresa.
- Perfil sem permissão recebeu acesso negado na tela, nenhuma linha na consulta direta e bloqueio de gravação no banco.
- Auditoria confirmou registros dos sete cadastros e alterações de cliente/unidade.
- Lista e formulário foram conferidos no tamanho de tela 576 × 585 e em desktop.
- Cadastros, vínculos e perfis de teste foram removidos; as empresas isoladas foram mantidas inativas, pois o gatilho de auditoria existente impede sua exclusão física.

## Limites desta etapa

Não foram implementados pedidos, estoque operacional, movimentos financeiros, saldos atuais calculados, emissão fiscal, NCM/CEST/CST/CFOP, tributação, múltiplas unidades, lotes ou validade. A opção de movimento financeiro automático é apenas configuração persistida; não gera movimentos ainda.

As tabelas de futuros documentos deverão referenciar os cadastros por identificador e empresa com exclusão restrita, e preservar os dados históricos necessários. Essa integração não pode ser verificada antes da criação desses módulos. Os cadastros iniciam vazios: exemplos do documento não foram convertidos em registros da empresa.
## Prazo de pagamento do cliente

Campo opcional `clientes.prazo_pagamento`: dias após a data do pedido, um por parcela, gravado como `30/60/90` (`0` = à vista, vazio = sem prazo; até 24 parcelas, em ordem crescente). A regra fica em `src/modules/catalogs/terms.ts` e é repetida por uma restrição no banco.
