import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/fornecedores")({
  head: () => pageHead("Fornecedores", "Fornecedores no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Fornecedores" module="fornecedores" />,
});
