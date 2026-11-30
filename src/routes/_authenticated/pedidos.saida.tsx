import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/pedidos/saida")({
  head: () =>
    pageHead("Pedidos de saída", "Pedidos de saída no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Pedidos de saída" module="pedidos-saida" />,
});
