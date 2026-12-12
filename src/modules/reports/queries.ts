import { queryOptions } from "@tanstack/react-query";
import { balanceMoves, balanceSummary, runReport, runReports } from "./reports.functions";
import type { z } from "zod";
import type { BalanceInput, BalanceMovesInput, batchSchema, RunInput } from "./validation";
// Reports read orders, stock and finance: they are refetched when stale instead of cached for long.
export const reportOptionsFor = (input: RunInput) =>
  queryOptions({
    queryKey: ["reports", input.companyId, "run", input],
    queryFn: () => runReport({ data: input }),
    staleTime: 15_000,
  });
export const reportBatchOptions = (input: z.input<typeof batchSchema>) =>
  queryOptions({
    queryKey: ["reports", input.companyId, "batch", input],
    queryFn: () => runReports({ data: input }),
    staleTime: 15_000,
  });
export const balanceOptions = (input: BalanceInput) =>
  queryOptions({
    queryKey: ["reports", input.companyId, "balance", input],
    queryFn: () => balanceSummary({ data: input }),
    staleTime: 15_000,
  });
export const balanceMovesOptions = (input: BalanceMovesInput) =>
  queryOptions({
    queryKey: ["reports", input.companyId, "balance-moves", input],
    queryFn: () => balanceMoves({ data: input }),
    staleTime: 15_000,
  });
