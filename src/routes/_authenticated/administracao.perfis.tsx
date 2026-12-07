import { createFileRoute } from "@tanstack/react-router";
import { ProfilesPage } from "@/modules/access/profiles-page";
import { AccessRouteError } from "@/modules/access/access-ui";
import { loadProfiles } from "@/modules/access/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/perfis")({
  loader: ({ context }) => loadProfiles(context.queryClient, "perfis"),
  head: () => pageHead("Perfis de acesso", "Perfis de acesso e suas permissões no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: AccessRouteError,
  component: ProfilesPage,
});
