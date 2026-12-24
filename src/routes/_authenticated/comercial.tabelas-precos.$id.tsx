import { createFileRoute } from "@tanstack/react-router";
import { PriceTablePage } from "@/modules/pricing/table-page";
import { PricingRouteError } from "@/modules/pricing/pricing-ui";
import { loadTable } from "@/modules/pricing/queries";
import { tableSearch } from "@/modules/pricing/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/comercial/tabelas-precos/$id")({
  validateSearch: tableSearch,
  loader: ({ context, params }) => loadTable(context.queryClient, params.id),
  head: () => pageHead("Tabela de preços", "Produtos, preços, faixas e vinculações da tabela no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: PricingRouteError,
  notFoundComponent: () => <div className="state-panel">Tabela de preços não encontrada.</div>,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  const { aba } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PriceTablePage
      id={id}
      tab={aba ?? ""}
      onTab={(next) => {
        void navigate({ search: { aba: next }, replace: true });
      }}
    />
  );
}
