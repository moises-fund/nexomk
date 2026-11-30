import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/contas-bancarias")({
  head: () =>
    pageHead("Contas bancárias", "Contas bancárias no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Contas bancárias" module="contas-bancarias" />,
});
