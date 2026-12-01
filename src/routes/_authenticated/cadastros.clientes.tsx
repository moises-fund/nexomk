import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage, CatalogRouteError } from "@/modules/catalogs/catalog-page";
import { listSearchSchema, loadCatalog } from "@/modules/catalogs/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/clientes")({
  validateSearch: (search) => listSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadCatalog(context.queryClient, "clientes", deps),
  head: () => pageHead("Clientes", "Cadastro de clientes por empresa no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: CatalogRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CatalogPage
      kind="clientes"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
