# Orders module rules

- Order item stock preview reads `order_stock_available` (default location, order-view permission); it is informative only and must not become a second stock rule or write path.
- Sales line prices come from `src/modules/pricing` (see its `AGENTS.md`): the screen only shows `order_prices`, and `save_order` freezes the conditions per line through `price_item_check`; a saved, untouched line is never repriced without the user asking.
- The customer payment term is one normalized day-list string on `clientes` (`src/modules/catalogs/terms.ts`), not a separate registry; orders only use it to prefill installments.
- Order print and WhatsApp copy are client-side views of the saved order (`order-mirror.tsx`, `share.ts`); WhatsApp is a user-sent `wa.me` link, with no messaging integration.
- A partner of any order or finance document is exactly one customer or one supplier (`parceiro_origem` in the save payload, defaulting by document type); never copy a record between the two registries to satisfy a document.
