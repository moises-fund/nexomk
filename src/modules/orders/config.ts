export const orderKinds = ["entrada", "saida"] as const;
export type OrderKind = (typeof orderKinds)[number];
export const orderStatuses = [
  "rascunho",
  "confirmado",
  "em_processamento",
  "concluido",
  "cancelado",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export const statusLabels: Record<OrderStatus, string> = {
  rascunho: "Rascunho",
  confirmado: "Confirmado",
  em_processamento: "Em processamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
/** Allowed status flow. Cancelled is final; a concluded order can only be cancelled, which reverses its effects. */
export const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  rascunho: ["confirmado", "cancelado"],
  // Back to draft only when the company allows changing confirmed orders (checked in the database).
  confirmado: ["em_processamento", "cancelado", "rascunho"],
  em_processamento: ["concluido", "cancelado"],
  concluido: ["cancelado"],
  cancelado: [],
};
export const canTransition = (from: OrderStatus, to: OrderStatus) => transitions[from].includes(to);
export const isEditable = (status: OrderStatus) => status === "rascunho";
export const transitionPermission = (to: OrderStatus) => {
  if (to === "cancelado") return "cancelar";
  if (to === "rascunho") return "editar";
  if (to === "confirmado") return "confirmar";
  if (to === "em_processamento") return "processar";
  return "concluir";
};
export const transitionLabels: Record<OrderStatus, string> = {
  rascunho: "Reabrir para edição",
  confirmado: "Confirmar pedido",
  em_processamento: "Iniciar processamento",
  concluido: "Concluir pedido",
  cancelado: "Cancelar pedido",
};
export const eventLabels: Record<string, string> = {
  criacao: "Pedido criado",
  edicao: "Pedido editado",
  confirmacao: "Pedido confirmado",
  processamento: "Processamento iniciado",
  conclusao: "Pedido concluído",
  cancelamento: "Pedido cancelado",
  reabertura: "Pedido reaberto para edição",
  autorizacao: "Desconto autorizado",
};
export const orderMeta = {
  entrada: {
    module: "pedidos-entrada",
    title: "Pedidos de entrada",
    singular: "pedido de entrada",
    partner: "Fornecedor",
    source: "fornecedores",
  },
  saida: {
    module: "pedidos-saida",
    title: "Pedidos de saída",
    singular: "pedido de saída",
    partner: "Cliente",
    source: "clientes",
  },
} as const;
export const intervalOptions = [
  { value: "mensal", label: "Mensal" },
  { value: "7", label: "A cada 7 dias" },
  { value: "14", label: "A cada 14 dias" },
  { value: "15", label: "A cada 15 dias" },
  { value: "21", label: "A cada 21 dias" },
  { value: "28", label: "A cada 28 dias" },
  { value: "30", label: "A cada 30 dias" },
] as const;
