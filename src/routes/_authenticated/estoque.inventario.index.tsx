import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { InventoriesPage } from "@/modules/stock/inventories-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadInventories } from "@/modules/stock/queries";
import { pageSearchSchema, type PageSearch } from "@/modules/stock/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/inventario/")({
  validateSearch: (search: Partial<PageSearch> & SearchSchemaInput) =>
    pageSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadInventories(context.queryClient, deps.page),
  head: () => pageHead("Inventário", "Inventários físicos de estoque no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <InventoriesPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
