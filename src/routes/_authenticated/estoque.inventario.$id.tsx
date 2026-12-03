import { createFileRoute } from "@tanstack/react-router";
import { InventoryPage } from "@/modules/stock/inventory-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadInventory } from "@/modules/stock/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/inventario/$id")({
  loader: ({ context, params }) => loadInventory(context.queryClient, params.id),
  head: () =>
    pageHead("Inventário", "Contagem física, diferenças e aprovação do inventário no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  notFoundComponent: () => <div className="state-panel">Inventário não encontrado.</div>,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  return <InventoryPage id={id} />;
}
