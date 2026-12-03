export const titleKinds = ["pagar", "receber"] as const;
export type TitleKind = (typeof titleKinds)[number];
export const kindMeta = {
  pagar: {
    module: "contas-pagar",
    title: "Contas a pagar",
    singular: "conta a pagar",
    partner: "fornecedores",
    partnerLabel: "Fornecedor",
    categoryType: "despesa",
    settled: "Pago",
    partial: "Parcialmente pago",
    settleVerb: "Pagamento",
    path: "/financeiro/contas-pagar",
  },
  receber: {
    module: "contas-receber",
    title: "Contas a receber",
    singular: "conta a receber",
    partner: "clientes",
    partnerLabel: "Cliente",
    categoryType: "receita",
    settled: "Recebido",
    partial: "Parcialmente recebido",
    settleVerb: "Recebimento",
    path: "/financeiro/contas-receber",
  },
} as const;
export const situations = ["aberto", "parcial", "quitado", "vencido", "cancelado"] as const;
export type Situation = (typeof situations)[number];
export const situationFilters = ["todos", "pendente", ...situations] as const;
export type SituationFilter = (typeof situationFilters)[number];
export function situationLabel(kind: TitleKind, situation: string) {
  if (situation === "aberto") return "Aberto";
  if (situation === "parcial") return kindMeta[kind].partial;
  if (situation === "quitado") return kindMeta[kind].settled;
  if (situation === "vencido") return "Vencido";
  if (situation === "cancelado") return "Cancelado";
  if (situation === "pendente") return "Pendentes";
  return "Todas";
}
/** Mirrors the database rule: an unsettled installment past its due date is overdue. */
export function deriveSituation(status: string, vencimento: string, today: string): Situation {
  if ((status === "aberto" || status === "parcial") && vencimento < today) return "vencido";
  return status as Situation;
}
export const categoryTypes = ["receita", "despesa", "transferencia"] as const;
export type CategoryType = (typeof categoryTypes)[number];
export const categoryTypeLabels: Record<CategoryType, string> = {
  receita: "Receitas",
  despesa: "Despesas",
  transferencia: "Transferências",
};
export const originLabels: Record<string, string> = {
  manual: "Lançamento manual",
  pedido_entrada: "Pedido de entrada",
  pedido_saida: "Pedido de saída",
  baixa_pagar: "Pagamento",
  baixa_receber: "Recebimento",
  transferencia: "Transferência",
};
export const accountTypeLabels: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  caixa: "Caixa",
  carteira: "Carteira",
  outros: "Outros",
};
export const flowViews = ["diaria", "semanal", "mensal"] as const;
export type FlowView = (typeof flowViews)[number];
export const flowViewLabels: Record<FlowView, string> = {
  diaria: "Diária",
  semanal: "Semanal",
  mensal: "Mensal",
};
export const flowTypes = ["todos", "entradas", "saidas"] as const;
