import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { KardexPage } from "@/modules/stock/kardex-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadKardex } from "@/modules/stock/queries";
import { kardexSearchSchema, type KardexSearch } from "@/modules/stock/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/kardex/$id")({
  validateSearch: (search: Partial<KardexSearch> & SearchSchemaInput) =>
    kardexSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) => loadKardex(context.queryClient, params.id, deps),
  head: () =>
    pageHead("Kardex do produto", "Histórico de movimentações e saldo de um produto no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  notFoundComponent: () => <div className="state-panel">Produto não encontrado.</div>,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <KardexPage
      id={id}
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
