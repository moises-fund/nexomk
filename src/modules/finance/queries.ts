import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { todayIso } from "@/modules/orders/money";
import { monthRange } from "./calc";
import { kindMeta, type TitleKind } from "./config";
import {
  accountStatement,
  cashFlow,
  financeAccounts,
  financeCategories,
  getTitle,
  listFinanceTransfers,
  listInstallments,
  listSettlements,
  statementCandidates,
  statementReconciliation,
} from "./finance.functions";
import type {
  CashFlowInput,
  CashFlowSearch,
  ReconciliationInput,
  ReconciliationSearch,
  SettlementsSearch,
  StatementSearch,
  TitlesInput,
  TitlesSearch,
} from "./validation";
// Every finance query lives under ["finance", companyId] so one invalidation refreshes all screens.
export const financeKey = (companyId: string) => ["finance", companyId] as const;
export const installmentsOptions = (input: TitlesInput) =>
  queryOptions({
    queryKey: [...financeKey(input.companyId), "parcelas", input],
    queryFn: () => listInstallments({ data: input }),
  });
export const titleOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "titulo", id],
    queryFn: () => getTitle({ data: { companyId, id } }),
  });
export const settlementsOptions = (companyId: string, search: Omit<SettlementsSearch, "aba">) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "baixas", search],
    queryFn: () => listSettlements({ data: { ...search, companyId } }),
  });
export const accountsOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "contas"],
    queryFn: () => financeAccounts({ data: { companyId } }),
  });
export const statementOptions = (companyId: string, search: StatementSearch) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "extrato", search],
    queryFn: () => accountStatement({ data: { ...search, companyId } }),
  });
export const financeTransfersOptions = (companyId: string, page: number) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "transferencias", page],
    queryFn: () => listFinanceTransfers({ data: { companyId, page } }),
  });
export const categoriesOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "categorias"],
    queryFn: () => financeCategories({ data: { companyId } }),
    staleTime: 30_000,
  });
/** An empty period in the URL means the current month. */
export function flowInput(companyId: string, search: CashFlowSearch): CashFlowInput {
  const month = monthRange(todayIso());
  return { ...search, companyId, de: search.de || month.de, ate: search.ate || month.ate };
}
export const cashFlowOptions = (input: CashFlowInput) =>
  queryOptions({
    queryKey: [...financeKey(input.companyId), "fluxo", input],
    queryFn: () => cashFlow({ data: input }),
  });
export const pendingInput = (companyId: string, search: SettlementsSearch): TitlesInput => ({
  companyId,
  kind: search.tipo,
  situacao: "pendente",
  q: search.q,
  categoria: "",
  de: search.de,
  ate: search.ate,
  page: search.page,
});
async function scope(queryClient: QueryClient, module: string) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  return foundation.company && can(foundation.permissions, module) ? foundation.company.id : null;
}
export async function loadTitles(queryClient: QueryClient, kind: TitleKind, search: TitlesSearch) {
  const companyId = await scope(queryClient, kindMeta[kind].module);
  if (companyId)
    await queryClient.ensureQueryData(installmentsOptions({ ...search, kind, companyId }));
}
export async function loadAccounts(queryClient: QueryClient) {
  const companyId = await scope(queryClient, "contas-bancarias");
  if (companyId) await queryClient.ensureQueryData(accountsOptions(companyId));
}
export async function loadFinanceTransfers(queryClient: QueryClient, page: number) {
  const companyId = await scope(queryClient, "transferencias-financeiras");
  if (companyId) await queryClient.ensureQueryData(financeTransfersOptions(companyId, page));
}
export async function loadCashFlow(queryClient: QueryClient, search: CashFlowSearch) {
  const companyId = await scope(queryClient, "fluxo-caixa");
  if (companyId) await queryClient.ensureQueryData(cashFlowOptions(flowInput(companyId, search)));
}
export async function loadCategories(queryClient: QueryClient) {
  const companyId = await scope(queryClient, "categorias-financeiras");
  if (companyId) await queryClient.ensureQueryData(categoriesOptions(companyId));
}
export const reconciliationOptions = (input: ReconciliationInput) =>
  queryOptions({
    queryKey: [...financeKey(input.companyId), "conciliacao", input],
    queryFn: () => statementReconciliation({ data: input }),
  });
export const candidatesOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...financeKey(companyId), "conciliacao-candidatos", id],
    queryFn: () => statementCandidates({ data: { companyId, id } }),
  });
export async function loadReconciliation(queryClient: QueryClient, search: ReconciliationSearch) {
  const companyId = await scope(queryClient, "conciliacao-bancaria");
  if (companyId) await queryClient.ensureQueryData(reconciliationOptions({ ...search, companyId }));
}
