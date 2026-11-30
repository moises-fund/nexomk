import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/atual")({
  head: () => pageHead("Estoque atual", "Estoque atual no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Estoque atual" module="estoque-atual" />,
});
