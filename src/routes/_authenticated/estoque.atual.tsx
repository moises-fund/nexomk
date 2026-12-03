import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { PositionPage } from "@/modules/stock/position-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadPosition } from "@/modules/stock/queries";
import { positionSearchSchema, type PositionSearch } from "@/modules/stock/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/atual")({
  validateSearch: (search: Partial<PositionSearch> & SearchSchemaInput) =>
    positionSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadPosition(context.queryClient, deps),
  head: () =>
    pageHead("Estoque atual", "Saldo, mínimo, máximo e status de cada produto no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PositionPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
