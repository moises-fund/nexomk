import { createFileRoute } from "@tanstack/react-router";
import { OrderPage } from "@/modules/orders/order-page";
import { OrderRouteError } from "@/modules/orders/order-links";
import { loadOrder } from "@/modules/orders/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/pedidos/saida/$id")({
  loader: ({ context, params }) => loadOrder(context.queryClient, "saida", params.id),
  head: () =>
    pageHead("Pedido de saída", "Pedido de saída no Nexo MK: itens, totais, parcelas e histórico."),
  pendingComponent: LoadingState,
  errorComponent: OrderRouteError,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  return <OrderPage kind="saida" id={id} />;
}
