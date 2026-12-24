# Nexo MK Vendas (seller phone app)

- The seller app is a second layout (`SalesShell`, routes under `/vendas`) over the same accounts, company and order tables; never add a parallel order, customer or product table for it.
- Phone orders are saved by `sales_save_order`, which checks portfolio, no item discount/increase and the idempotency key, then calls the ERP's `save_order`; prices are resolved by the pricing module (`sales_products`, `sales_prices`) and validated in `save_order`; never write order or price rules in the app or a second save path.
- A seller reads only through the `sales_*` functions (own orders by `pedidos.vendedor_id`, customers of `vendedor_clientes` unless `vendas-clientes:visualizar`); they never expose cost price, and stock only with `vendas-estoque:visualizar`.
- `pedidos.vendedor_id`, `vendedor_nome`, `origem` and `chave_idempotencia` are stamped by `save_order` and immutable (`order_guard`); the app can never choose the seller, the date or the origin.
- Phone orders arrive as `rascunho` for the office to confirm (user decision); the app only relabels real statuses (`sellerStatus`), it does not add states.
- The cart lives in `localStorage` per user and company (`cart.ts`), keeps one send key until the server confirms, and is cleared on sign-out; nothing is shown as sent before the server answers.
- Installation is manifest-only (`public/manifest.webmanifest`); no service worker, so no customer, price or order data is cached offline.
