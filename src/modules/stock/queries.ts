import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import {
  getInventory,
  listInventories,
  listMovements,
  listTransfers,
  stockCategories,
  stockKardex,
  stockLocations,
  stockPosition,
} from "./stock.functions";
import type { KardexSearch, MovementsSearch, PositionSearch } from "./validation";
// Every stock query lives under ["stock", companyId] so one invalidation refreshes all screens.
export const stockKey = (companyId: string) => ["stock", companyId] as const;
export const locationsOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "locais"],
    queryFn: () => stockLocations({ data: { companyId } }),
    staleTime: 30_000,
  });
export const categoriesOptions = (companyId: string) =>
  queryOptions({
    queryKey: ["catalog-options", companyId, "categorias-ativas"],
    queryFn: () => stockCategories({ data: { companyId } }),
    staleTime: 30_000,
  });
export const positionOptions = (companyId: string, search: PositionSearch) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "posicao", search],
    queryFn: () => stockPosition({ data: { ...search, companyId } }),
  });
export const kardexOptions = (companyId: string, produtoId: string, search: KardexSearch) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "kardex", produtoId, search],
    queryFn: () => stockKardex({ data: { ...search, companyId, produtoId } }),
  });
export const movementsOptions = (companyId: string, { ver: _ver, ...filter }: MovementsSearch) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "movimentacoes", filter],
    queryFn: () => listMovements({ data: { ...filter, companyId } }),
  });
export const transfersOptions = (companyId: string, page: number) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "transferencias", page],
    queryFn: () => listTransfers({ data: { companyId, page } }),
  });
export const inventoriesOptions = (companyId: string, page: number) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "inventarios", page],
    queryFn: () => listInventories({ data: { companyId, page } }),
  });
export const inventoryOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...stockKey(companyId), "inventario", id],
    queryFn: () => getInventory({ data: { companyId, id } }),
  });
async function scope(queryClient: QueryClient, module: string) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  return foundation.company && can(foundation.permissions, module) ? foundation.company.id : null;
}
export async function loadPosition(queryClient: QueryClient, search: PositionSearch) {
  const companyId = await scope(queryClient, "estoque-atual");
  if (companyId) await queryClient.ensureQueryData(positionOptions(companyId, search));
}
export async function loadKardex(queryClient: QueryClient, id: string, search: KardexSearch) {
  const companyId = await scope(queryClient, "estoque-atual");
  if (companyId) await queryClient.ensureQueryData(kardexOptions(companyId, id, search));
}
export async function loadMovements(queryClient: QueryClient, search: MovementsSearch) {
  const companyId = await scope(queryClient, "movimentacoes");
  if (companyId) await queryClient.ensureQueryData(movementsOptions(companyId, search));
}
export async function loadTransfers(queryClient: QueryClient, page: number) {
  const companyId = await scope(queryClient, "transferencias");
  if (companyId) await queryClient.ensureQueryData(transfersOptions(companyId, page));
}
export async function loadInventories(queryClient: QueryClient, page: number) {
  const companyId = await scope(queryClient, "inventario");
  if (companyId) await queryClient.ensureQueryData(inventoriesOptions(companyId, page));
}
export async function loadInventory(queryClient: QueryClient, id: string) {
  const companyId = await scope(queryClient, "inventario");
  if (companyId) await queryClient.ensureQueryData(inventoryOptions(companyId, id));
}
