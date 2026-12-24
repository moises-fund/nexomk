import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesClientsPage } from "@/modules/sales/clients-page";
import { clientsSearch } from "@/modules/sales/validation";
export const Route = createFileRoute("/_authenticated/vendas/clientes/")({
  validateSearch: clientsSearch,
  head: () => pageHead("Clientes | Vendas", "Carteira de clientes do vendedor no Nexo MK Vendas."),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SalesClientsPage
      q={search.q ?? ""}
      page={Math.max(search.p ?? 1, 1)}
      onChange={(next) => {
        const result: { q?: string; p?: number } = {};
        if (next.q) result.q = next.q;
        if (next.page > 1) result.p = next.page;
        void navigate({ search: result, replace: true });
      }}
    />
  );
}
