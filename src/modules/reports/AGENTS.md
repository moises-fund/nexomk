# Reports module rules

- Every report is an entry in `config.ts` pointing to a source of the database function `report_run`; a new report is a new entry (and, only when needed, a new source in that function), never a query or a calculation in the client.
- `report_run` is executable only by the service role; its server function first checks `allowed_companies(<group>, 'visualizar' | 'exportar')` as the signed-in user, then loads the privileged client inside the handler. Report screens must not read business tables directly.
- Report values travel as decimal strings and are formatted with the BigInt helpers; `Number()` is only used for chart heights and spreadsheet cells.
- Realized (settlements, movements) and predicted (open installments) values stay in separate columns and are never added together; transfers between own accounts are not revenue or expense.
- Sales and purchases count concluded orders by conclusion date, like `dashboard_summary`; keep both in sync when the rule changes.
- Each report documents its calculation rules in `notes`; they are shown on screen and written into the exports.
- Excel and PDF are built in the browser with dynamic imports (`exceljs/dist/exceljs.min.js`, `jspdf`), so the server runtime never loads them.
