import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/vendas")({
  head: () => pageHead("Vendas", "Vendas no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Vendas" module="relatorios-vendas" />,
});
