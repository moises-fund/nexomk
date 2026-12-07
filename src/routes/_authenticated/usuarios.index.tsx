import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { z } from "zod";
import { UsersPage, type UsersSearch } from "@/modules/access/users-page";
import { AccessRouteError } from "@/modules/access/access-ui";
import { loadUsers } from "@/modules/access/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
const searchSchema = z.object({
  q: z.string().max(80).default(""),
  perfil: z.string().max(40).default(""),
  status: z.string().max(10).default("todos"),
});
export const Route = createFileRoute("/_authenticated/usuarios/")({
  validateSearch: (search: Partial<UsersSearch> & SearchSchemaInput) => searchSchema.parse(search),
  loader: ({ context }) => loadUsers(context.queryClient),
  head: () => pageHead("Usuários", "Usuários, perfis de acesso e situação no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: AccessRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <UsersPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
