import { queryOptions } from "@tanstack/react-query";
import { getNotifications, getSettingsAdmin, getSettingsHistory } from "./settings.functions";
export const settingsAdminOptions = (companyId: string) =>
  queryOptions({
    queryKey: ["settings", companyId, "admin"],
    queryFn: () => getSettingsAdmin({ data: { companyId } }),
  });
export const settingsHistoryOptions = (companyId: string, page: number) =>
  queryOptions({
    queryKey: ["settings", companyId, "history", page],
    queryFn: () => getSettingsHistory({ data: { companyId, page } }),
  });
export const notificationsOptions = (companyId: string) =>
  queryOptions({
    queryKey: ["notifications", companyId],
    queryFn: () => getNotifications({ data: { companyId } }),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
