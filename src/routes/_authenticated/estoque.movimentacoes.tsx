import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { MovementsPage } from "@/modules/stock/movements-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadMovements } from "@/modules/stock/queries";
import { movementsSearchSchema, type MovementsSearch } from "@/modules/stock/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/movimentacoes")({
  validateSearch: (search: Partial<MovementsSearch> & SearchSchemaInput) =>
    movementsSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadMovements(context.queryClient, deps),
  head: () =>
    pageHead("Movimentações", "Entradas, saídas, ajustes e estornos de estoque no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MovementsPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
