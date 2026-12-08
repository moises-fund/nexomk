# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS

## Nexo MK — Cadastros

Consulte [a documentação do módulo](docs/cadastros.md) para tabelas, relacionamentos, RLS, rotas, componentes, regras, verificações e limites desta etapa.

## Nexo MK — Pedidos

Consulte [a documentação do módulo](docs/pedidos.md) para tabelas, valores, fluxo de status, transações, permissões, auditoria, verificações e a integração com estoque e financeiro.

## Nexo MK — Estoque

Consulte [a documentação do módulo](docs/estoque.md) para tabelas, relacionamentos, regras, transações, políticas RLS, integração com pedidos e prevenção de movimentações duplicadas.

## Nexo MK — Financeiro

Consulte [a documentação do módulo](docs/financeiro.md) para tabelas, relacionamentos, baixas, estornos, transferências, fluxo de caixa, políticas RLS e integração com pedidos.

## Nexo MK — Integração

Pedidos, estoque, financeiro e auditoria funcionam em uma única transação por mudança de status. Consulte [a documentação da integração](docs/integracao.md) para o fluxo, cancelamentos, idempotência, navegação entre documentos, dashboard e testes.

## Gestão de usuários, perfis e permissões

Cadastro de usuários, perfis configuráveis, permissões por módulo e ação, permissões individuais e auditoria. Detalhes em `docs/usuarios.md`.
