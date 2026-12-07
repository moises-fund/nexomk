import { createFileRoute } from "@tanstack/react-router";
import { PermissionsPage } from "@/modules/access/profiles-page";
import { AccessRouteError } from "@/modules/access/access-ui";
import { loadProfiles } from "@/modules/access/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/permissoes")({
  loader: ({ context }) => loadProfiles(context.queryClient, "permissoes"),
  head: () => pageHead("Permissões", "Permissões de cada perfil por módulo no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: AccessRouteError,
  component: PermissionsPage,
});
