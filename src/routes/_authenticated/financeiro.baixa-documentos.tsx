import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { SettlementsPage } from "@/modules/finance/settlements-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { settlementsSearchSchema, type SettlementsSearch } from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/baixa-documentos")({
  validateSearch: (search: Partial<SettlementsSearch> & SearchSchemaInput) =>
    settlementsSearchSchema.parse(search),
  head: () => pageHead("Baixa de documentos", "Baixas e estornos de contas no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettlementsPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
