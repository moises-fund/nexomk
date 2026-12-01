import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { listCatalog } from "./catalogs.functions";
import { listSchema, type ListInput } from "./validation";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import type { QueryClient } from "@tanstack/react-query";
import type { CatalogKind } from "./config";
export const listSearchSchema = listSchema.omit({ companyId: true, kind: true });
export type CatalogSearch = z.infer<typeof listSearchSchema>;
export const defaultSearch = listSearchSchema.parse({});
export const catalogListOptions = (input: ListInput) =>
  queryOptions({
    queryKey: ["catalogs", input.companyId, input.kind, input],
    queryFn: () => listCatalog({ data: input }),
  });
export async function loadCatalog(
  queryClient: QueryClient,
  kind: CatalogKind,
  search: CatalogSearch,
) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  if (foundation.company && can(foundation.permissions, kind))
    await queryClient.ensureQueryData(
      catalogListOptions({ ...search, kind, companyId: foundation.company.id }),
    );
}
