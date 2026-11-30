import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/contas-pagar")({
  head: () =>
    pageHead("Contas a pagar", "Contas a pagar no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Contas a pagar" module="contas-pagar" />,
});
