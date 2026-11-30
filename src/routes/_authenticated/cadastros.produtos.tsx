import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/produtos")({
  head: () => pageHead("Produtos", "Produtos no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Produtos" module="produtos" />,
});
