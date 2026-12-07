import { queryOptions } from "@tanstack/react-query";
import { getDashboard, getFoundation } from "./foundation.functions";
export const foundationOptions = () =>
  queryOptions({ queryKey: ["foundation"], queryFn: () => getFoundation(), staleTime: 30_000 });
export const dashboardOptions = (companyId: string, de: string, ate: string) =>
  queryOptions({
    queryKey: ["dashboard", companyId, de, ate],
    queryFn: () => getDashboard({ data: { companyId, de, ate } }),
  });
