# Settings module rules

- Company settings live in typed, constrained tables (`configuracoes_empresa`, `pedido_configuracoes` and `financeiro_configuracoes` per document type, `estoque_configuracoes`); never add a generic key/value table, and keep company registration data only in `empresas`.
- `save_settings` is the only writer: it checks `configuracoes:visualizar` plus the section's `configuracoes-<area>:editar`, validates, and the audit trigger records only the changed values under module `configuracoes`; tables are read-only for users.
- A setting must change behaviour where the rule is enforced: order, stock and finance rules are checked inside the existing transactional PostgreSQL functions (`settings_*_check` helpers); screens only mirror them. Do not add a switch without wiring it.
- Settings reach every screen through `getFoundation` (`data.settings`, defaults merged in `config.ts`), so a change propagates with the account polling; read them with `useSettings()` instead of new queries.
- Settings never rewrite posted documents: numbering only moves forward (`greatest(max + 1, start)`), prefixes and digits are display-only (`orderNumber`), and the valuation method is fixed at weighted average cost.
- Security settings can only tighten the base rules (password floor of 8 with letter and number, audit and confirmations always on); never add an option that turns a protection off.
- Personal look (theme, density, hidden dashboard blocks) is per user in `profiles.preferences` via `save_my_preferences`; company identity (system name, logo in the private `empresa-logos` bucket, main colour) is per company.
- Rules that need an approval workflow (orders, stock adjustments, reversals) are intentionally absent until that workflow exists; details in `docs/configuracoes.md`.
