import { createFileRoute } from "@tanstack/react-router";
import { UserPage } from "@/modules/access/user-page";
import { AccessRouteError } from "@/modules/access/access-ui";
import { loadUser } from "@/modules/access/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/usuarios/$id")({
  loader: ({ context, params }) => loadUser(context.queryClient, params.id),
  head: () => pageHead("Usuário", "Dados, perfil, permissões e histórico do usuário no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: AccessRouteError,
  notFoundComponent: () => <div className="state-panel">Usuário não encontrado.</div>,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  return <UserPage id={id} />;
}
