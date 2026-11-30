import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/fluxo-caixa")({
  head: () =>
    pageHead("Fluxo de caixa", "Fluxo de caixa no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Fluxo de caixa" module="relatorios-fluxo-caixa" />,
});
