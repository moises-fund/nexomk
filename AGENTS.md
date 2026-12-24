<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Application architecture

- Keep routable screens in TanStack file routes and reusable domain code under `src/modules`; this preserves the existing SSR and routing foundation.
- All operational routes live under the client-only authenticated layout; every protected server function additionally uses `requireSupabaseAuth` and an RLS-scoped client.
- Use `profiles` only for personal data and `user_roles` for company-scoped access-profile memberships; do not duplicate Auth identities in a separate users table.
- Evaluate permissions by company, module and action in PostgreSQL helpers and mirror them in navigation; authenticated identity alone grants no business access.
- Create the first company and its explicit administrator membership transactionally through authenticated PostgreSQL RPC; never grant global admin from user-editable metadata.
- Use query options with protected route loaders for initial reads; invalidate account and company caches after writes and clear all protected caches before sign-out.
- Keep database audit writes in protected triggers and expose read-only audit access; future critical business transitions must add transaction-scoped audit records.
- New internal server logic uses TanStack server functions, not new Edge Functions, because the existing application targets the managed Worker runtime.
- Catalog screens share typed field definitions, validation and protected query/mutation functions under `src/modules/catalogs`; this keeps all seven registries consistent without recreating the foundation.
- Catalog references use `(id, empresa_id)` foreign keys with RESTRICT and immutable company ownership; this prevents cross-company links and preserves referenced history.
- Category hierarchy validation and catalog audit logging run in database triggers; this protects integrity even when writes bypass the screen.
- Financial accounts store opening balances only; future balances must be derived from posted movements instead of manually overwriting an account balance.
- Fiscal placeholders remain excluded from catalog queries and writes; future fiscal, lot and multi-unit concepts are separate extensions rather than active catalog behavior.
- Order writes go only through the transactional PostgreSQL functions `save_order` and `change_order_status`; order tables are read-only for users, so a document is never partially saved.
- Order status rules, draft-only editing and installment-sum checks are enforced by database triggers and mirrored in `src/modules/orders/config.ts`; the screen never decides a transition alone.
- Monetary and quantity values stay NUMERIC in the database, travel as decimal strings and are computed with BigInt in `src/modules/orders/money.ts`; JavaScript floats must not carry money.
- Orders are commercial documents only; the payable/receivable is a separate `financeiro_titulos` document that references the order, generated once by `finance_post_order` when `change_order_status` concludes the order (same step as the stock posting).
- Finance keeps document (`financeiro_titulos`), installment, settlement and cash movement as separate tables written only by permission-checked functions under `finance_lock`; one entity never stands in for another.
- Settlements, transfers and movements are immutable; corrections are reversals posting inverse movements, and BEFORE-trigger guards must ignore generated columns.
- Bank balances and cash flow derive from `financeiro_movimentos` plus the opening balance; "vencido" is derived at read time, never stored.
- Finance screens and rules live in `src/modules/finance` (BigInt money math in `calc.ts`); details are in `docs/financeiro.md`.
- Orders snapshot partner, product, unit and payment-method names at save time; this keeps past documents readable after registry edits.
- Stock is a ledger: `stock_post` is the only writer of `estoque_documentos`/`estoque_movimentacoes` and of the derived balances; never add a manually editable balance or another write path.
- Posted stock movements are immutable (guard triggers); corrections are reversal documents created by `stock_reverse`, so history is never rewritten.
- Stock tables are read-only for users; every operation is a permission-checked SECURITY DEFINER function under one per-company advisory lock, so balance and movement commit together.
- Stock idempotency relies on the unique `(empresa_id, origem, origem_id)` index plus a client `chave_idempotencia`; any new source document must post through it rather than check-then-insert in the app.
- Orders post stock on conclusion and reverse it on cancellation inside `change_order_status`; the order screen only triggers early posting through `post_order_stock`.
- Stock screens and rules live in `src/modules/stock`, with quantities as decimal strings and BigInt math like order money; details are in `docs/estoque.md`.
- Bank reconciliation only links imported statement lines (`extrato_*` tables) to existing `financeiro_movimentos`; it never creates or edits movements, and a reconciled movement must be unreconciled before it can be reversed.
- A concluded order can only be cancelled; `change_order_status` then reverses stock and cancels the financial document in the same transaction, and refuses while settlements are active (the user rejected automatic settlement reversal).
- Dashboard indicators and the order's related-documents panel come from the permission-aware read functions `dashboard_summary` and `order_trace`; never compute them in the client or from static values. Integration rules are in `docs/integracao.md`.

- Order stock preview, print mirror, WhatsApp copy and customer payment term: see `src/modules/orders/AGENTS.md`.
- Reports read only through `report_run` and the balance readers `report_balance*` (filters, ordering, paging and totals in PostgreSQL) and live in `src/modules/reports`; see its `AGENTS.md` and `docs/relatorios.md`.
- Access management extends existing identities and permission readers in `src/modules/access`; see its `AGENTS.md` for authorization and session rules.
- Company settings live in `src/modules/settings`; see its `AGENTS.md`.
- The seller phone app (Nexo MK Vendas) lives in `src/modules/sales` with routes under `/vendas`; see its `AGENTS.md` and `docs/vendas.md`.
