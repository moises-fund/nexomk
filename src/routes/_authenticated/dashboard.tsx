import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { Dashboard } from "@/modules/foundation/dashboard";
import { pageHead } from "@/modules/foundation/metadata";
import { dashboardSearchSchema, type DashboardSearch } from "@/modules/foundation/validation";
export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (search: Partial<DashboardSearch> & SearchSchemaInput) =>
    dashboardSearchSchema.parse(search),
  head: () => pageHead("Dashboard", "Indicadores de vendas, compras, estoque e financeiro no Nexo MK."),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Dashboard
      period={search.periodo}
      onPeriod={(periodo) => {
        void navigate({ search: { periodo }, replace: true });
      }}
    />
  );
}
