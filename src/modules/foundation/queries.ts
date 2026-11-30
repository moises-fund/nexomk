import { queryOptions } from "@tanstack/react-query";
import { getFoundation, getAdminData } from "./foundation.functions";
export const foundationOptions = () =>
  queryOptions({ queryKey: ["foundation"], queryFn: () => getFoundation(), staleTime: 30_000 });
export const adminOptions = (
  companyId: string,
  kind: "usuarios" | "perfis" | "permissoes" | "auditoria",
) =>
  queryOptions({
    queryKey: ["admin", companyId, kind],
    queryFn: () => getAdminData({ data: { companyId, kind } }),
  });
