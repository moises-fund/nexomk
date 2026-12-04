import { createFileRoute } from "@tanstack/react-router";
import { FinanceCategoriesPage } from "@/modules/finance/categories-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadCategories } from "@/modules/finance/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/categorias")({
  loader: ({ context }) => loadCategories(context.queryClient),
  head: () => pageHead("Categorias financeiras", "Receitas, despesas e transferências no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: FinanceCategoriesPage,
});
