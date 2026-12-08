import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ReportGroupPage } from "@/modules/reports/report-page";
import { reportSearchSchema, type ReportSearch } from "@/modules/reports/validation";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/financeiro")({
  validateSearch: (search: Partial<ReportSearch> & SearchSchemaInput) =>
    reportSearchSchema.parse(search),
  head: () =>
    pageHead(
      "Relatórios financeiros",
      "Relatórios financeiros do Nexo MK, com filtros, totais e exportação.",
    ),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ReportGroupPage
      group="financeiro"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
