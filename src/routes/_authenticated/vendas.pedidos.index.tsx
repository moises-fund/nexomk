import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesOrdersPage } from "@/modules/sales/orders-page";
import { ordersSearch } from "@/modules/sales/validation";
export const Route = createFileRoute("/_authenticated/vendas/pedidos/")({
  validateSearch: ordersSearch,
  head: () => pageHead("Pedidos | Vendas", "Histórico de pedidos do vendedor no Nexo MK Vendas."),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SalesOrdersPage
      search={search}
      onChange={(next) => {
        // Empty filters stay out of the address.
        const clean = Object.fromEntries(
          Object.entries(next).filter(([, value]) => value !== undefined && value !== ""),
        );
        void navigate({ search: clean, replace: true });
      }}
    />
  );
}
