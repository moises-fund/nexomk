export const movementTypes = [
  "entrada",
  "saida",
  "ajuste",
  "transferencia",
  "inventario",
  "estorno",
] as const;
export type MovementType = (typeof movementTypes)[number];
export const typeLabels: Record<MovementType, string> = {
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste",
  transferencia: "Transferência",
  inventario: "Inventário",
  estorno: "Estorno",
};
export const situations = ["normal", "estoque_baixo", "sem_estoque"] as const;
export type Situation = (typeof situations)[number];
export const situationLabels: Record<Situation, string> = {
  normal: "Normal",
  estoque_baixo: "Estoque baixo",
  sem_estoque: "Sem estoque",
};
/** Mirrors the database rule: no stock at zero or below, low stock below a defined minimum. */
export function stockSituation(quantity: bigint, minimum: bigint): Situation {
  if (quantity <= 0n) return "sem_estoque";
  if (minimum > 0n && quantity < minimum) return "estoque_baixo";
  return "normal";
}
export const manualKinds = [
  { value: "entrada", label: "Entrada manual", tipo: "entrada", sentido: "entrada" },
  { value: "saida", label: "Saída manual", tipo: "saida", sentido: "saida" },
  { value: "ajuste-entrada", label: "Ajuste de entrada", tipo: "ajuste", sentido: "entrada" },
  { value: "ajuste-saida", label: "Ajuste de saída", tipo: "ajuste", sentido: "saida" },
] as const;
export type ManualKind = (typeof manualKinds)[number]["value"];
/** Manual entries and exits need "criar"; adjustments need the separate "editar" permission. */
export const manualPermission = (tipo: "entrada" | "saida" | "ajuste") =>
  tipo === "ajuste" ? "editar" : "criar";
export const adjustReasons = [
  "Correção de lançamento",
  "Perda ou quebra",
  "Vencimento",
  "Uso interno",
  "Bonificação",
  "Saldo inicial",
  "Outro",
] as const;
/** Only postings that are still in effect and are not themselves reversals can be reversed. */
export const canReverse = (doc: { tipo: string; origem: string; estornado: boolean }) =>
  doc.tipo !== "estorno" && doc.origem !== "inventario" && !doc.estornado;
export const transferStatuses = ["rascunho", "efetivada", "cancelada", "estornada"] as const;
export type TransferStatus = (typeof transferStatuses)[number];
export const transferStatusLabels: Record<TransferStatus, string> = {
  rascunho: "Rascunho",
  efetivada: "Efetivada",
  cancelada: "Cancelada",
  estornada: "Estornada",
};
export const inventoryStatuses = ["em_contagem", "aprovado", "cancelado"] as const;
export type InventoryStatus = (typeof inventoryStatuses)[number];
export const inventoryStatusLabels: Record<InventoryStatus, string> = {
  em_contagem: "Em contagem",
  aprovado: "Aprovado",
  cancelado: "Cancelado",
};
export const statusClass: Record<string, string> = {
  rascunho: "order-rascunho",
  efetivada: "order-concluido",
  cancelada: "order-cancelado",
  estornada: "order-cancelado",
  em_contagem: "order-em_processamento",
  aprovado: "order-concluido",
  cancelado: "order-cancelado",
};
/** Orders may be posted to stock once they are confirmed, in processing or concluded. */
export const orderCanPostStock = (status: string) =>
  status === "confirmado" || status === "em_processamento" || status === "concluido";
