// Text copy of an order for WhatsApp. Sending is always done by the user in WhatsApp itself.
import { dateText, moneyText, quantityText } from "./money";
/** Digits WhatsApp accepts: Brazilian numbers get the 55 country code; "" when unusable. */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return "";
}
export const whatsappUrl = (phone: string, message: string) =>
  `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(message)}`;
export type ShareOrder = {
  numero: string;
  data_pedido: string;
  previsao_entrega: string | null;
  parceiro_nome: string;
  condicao_pagamento: string;
  observacoes: string;
  desconto: string;
  acrescimo: string;
  valor_liquido: string;
  itens: {
    produto_descricao: string;
    unidade: string;
    quantidade: string;
    preco_unitario: string;
    subtotal: string;
  }[];
  parcelas: { numero: number; vencimento: string; valor: string; forma_pagamento_nome: string }[];
};
const zero = (value: string) => /^0*(\.0*)?$/.test(value);
export function orderMessage(companyName: string, order: ShareOrder) {
  const lines = [
    `*${companyName}*`,
    `Pedido nº ${order.numero} — ${dateText(order.data_pedido)}`,
    `Cliente: ${order.parceiro_nome}`,
    "",
    "*Itens*",
    ...order.itens.map(
      (item) =>
        `• ${quantityText(item.quantidade)}${item.unidade ? ` ${item.unidade}` : ""} ${item.produto_descricao} × ${moneyText(item.preco_unitario)} = ${moneyText(item.subtotal)}`,
    ),
    "",
  ];
  if (!zero(order.desconto)) lines.push(`Desconto: ${moneyText(order.desconto)}`);
  if (!zero(order.acrescimo)) lines.push(`Acréscimo: ${moneyText(order.acrescimo)}`);
  lines.push(`*Total: ${moneyText(order.valor_liquido)}*`);
  if (order.condicao_pagamento || order.parcelas.length) {
    lines.push("", `*Pagamento*${order.condicao_pagamento ? `: ${order.condicao_pagamento}` : ""}`);
    for (const parcel of order.parcelas)
      lines.push(
        `• ${parcel.numero}/${order.parcelas.length} — ${dateText(parcel.vencimento)} — ${moneyText(parcel.valor)}${parcel.forma_pagamento_nome ? ` (${parcel.forma_pagamento_nome})` : ""}`,
      );
  }
  if (order.previsao_entrega)
    lines.push("", `Previsão de entrega: ${dateText(order.previsao_entrega)}`);
  if (order.observacoes) lines.push("", `Obs.: ${order.observacoes}`);
  return lines.join("\n");
}
