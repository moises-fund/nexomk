# Price tables module rules

- `price_resolve` (built on `price_candidates`) is the only price calculation: ERP orders (`order_prices`), Nexo MK Vendas (`sales_products`, `sales_prices`) and `save_order` (`price_item_check`) all call it. Never choose a table or a tier in the client.
- Priority is manual table > customer > responsible seller > company; "avulsa" only enters when picked by hand. Two valid tables at the same level return a conflict, never a pick.
- The responsible seller comes from `vendedor_clientes` only: the seller of the order when the customer is in his portfolio, otherwise every seller of the customer. Never store another portfolio here.
- Writes go only through the `price_*` functions under `price_lock`, which check the action permission, `price_conflict_check` and log to the immutable `tabela_preco_historico`; the tables are read-only for users.
- A tier stores only `a_partir`, so tiers cannot overlap or leave gaps; do not add an upper bound column.
- Tables are never deleted, only made inactive, because orders reference them.
- What happens without a valid table, with a missing product and above the discount limit is company configuration (`configuracoes_empresa.preco_*`), not code.
- Order lines keep `preco_tabela` (what the rule gave) next to `preco_unitario` (what was charged); a price below the table counts as discount in `price_limit_check`.
- `adjust` previews and applies with the same function; `versao` refuses to apply over a table changed after the preview.
