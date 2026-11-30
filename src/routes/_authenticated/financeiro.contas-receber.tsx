import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/contas-receber")({
  head: () =>
    pageHead("Contas a receber", "Contas a receber no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Contas a receber" module="contas-receber" />,
});
