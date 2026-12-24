import type { OrderStatus } from "@/modules/orders/config";
export const SALES_MODULE = "vendas-mobile";
export const APP_VERSION = "1.0.0";
/** How the seller sees the ERP's real order statuses; the state machine itself is unchanged. */
export const sellerStatus: Record<OrderStatus, string> = {
  rascunho: "Aguardando aprovação",
  confirmado: "Aprovado",
  em_processamento: "Em processamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
export const sortOptions = [
  { value: "data_desc", label: "Mais recentes" },
  { value: "data_asc", label: "Mais antigos" },
  { value: "valor_desc", label: "Maior valor" },
  { value: "valor_asc", label: "Menor valor" },
] as const;
export type SortKey = (typeof sortOptions)[number]["value"];
export const paymentModes = [
  { value: "avista", label: "À vista" },
  { value: "prazo", label: "Prazo do cliente" },
  { value: "parcelado", label: "Parcelado" },
] as const;
export type PaymentMode = (typeof paymentModes)[number]["value"];
export const steps = ["Cliente", "Produtos", "Conferência", "Pagamento", "Enviar"] as const;
