import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { accessAudit, accessProfiles, accessUserDetail, accessUsers } from "./access.functions";
import type { AuditInput } from "./validation";
// Every access query lives under ["access", companyId] so one invalidation refreshes all screens.
export const accessKey = (companyId: string) => ["access", companyId] as const;
export const usersOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...accessKey(companyId), "usuarios"],
    queryFn: () => accessUsers({ data: { companyId } }),
  });
export const profilesOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...accessKey(companyId), "perfis"],
    queryFn: () => accessProfiles({ data: { companyId } }),
  });
export const userDetailOptions = (companyId: string, roleId: string) =>
  queryOptions({
    queryKey: [...accessKey(companyId), "usuario", roleId],
    queryFn: () => accessUserDetail({ data: { companyId, roleId } }),
  });
export const auditOptions = (input: AuditInput) =>
  queryOptions({
    queryKey: [...accessKey(input.companyId), "auditoria", input],
    queryFn: () => accessAudit({ data: input }),
  });
async function scope(queryClient: QueryClient, module: string) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  return foundation.company && can(foundation.permissions, module) ? foundation.company.id : null;
}
export async function loadUsers(queryClient: QueryClient) {
  const companyId = await scope(queryClient, "usuarios");
  if (companyId)
    await Promise.all([
      queryClient.ensureQueryData(usersOptions(companyId)),
      queryClient.ensureQueryData(profilesOptions(companyId)),
    ]);
}
export async function loadUser(queryClient: QueryClient, roleId: string) {
  const companyId = await scope(queryClient, "usuarios");
  if (companyId)
    await Promise.all([
      queryClient.ensureQueryData(userDetailOptions(companyId, roleId)),
      queryClient.ensureQueryData(profilesOptions(companyId)),
    ]);
}
export async function loadProfiles(queryClient: QueryClient, module: "perfis" | "permissoes") {
  const companyId = await scope(queryClient, module);
  if (companyId) await queryClient.ensureQueryData(profilesOptions(companyId));
}
export const blankAudit = (companyId: string): AuditInput => ({
  companyId,
  usuario: "",
  modulo: "",
  de: "",
  ate: "",
  page: 1,
});
export async function loadAudit(queryClient: QueryClient) {
  const companyId = await scope(queryClient, "auditoria");
  if (companyId) await queryClient.ensureQueryData(auditOptions(blankAudit(companyId)));
}
