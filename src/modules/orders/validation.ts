import { z } from "zod";
import { orderKinds } from "./config";
import { itemSubtotal, parseAmount, toCanonical } from "./money";
import { searchText } from "@/modules/catalogs/validation";
const amount = (scale: number, message: string) =>
  z
    .string()
    .transform((value) => (value.trim() === "" ? "0" : value))
    .refine((value) => parseAmount(value, scale) !== null, message)
    .transform((value) => toCanonical(parseAmount(value, scale) ?? 0n, scale));
const money = amount(2, "Informe um valor com até 2 casas decimais.");
const optionalDate = z.preprocess(
  (value) => (value === "" ? null : value),
  z.iso.date().nullable(),
);
const optionalId = z.preprocess((value) => (value === "" ? null : value), z.uuid().nullable());
const itemSchema = z.object({
  produto_id: z.uuid("Selecione o produto."),
  quantidade: amount(3, "Informe a quantidade com até 3 casas decimais."),
  preco_unitario: money,
  desconto: money,
  acrescimo: money,
  // Sales lines: whether the price was typed on purpose (and why) or came from the price table.
  preco_manual: z.boolean().optional(),
  preco_justificativa: z.string().trim().max(300, "Use no máximo 300 caracteres na justificativa.").optional(),
  /** Asks for today's table price instead of keeping the conditions the line was saved with. */
  recalcular: z.boolean().optional(),
});
const parcelSchema = z.object({
  vencimento: z.iso.date("Informe o vencimento."),
  valor: money,
  forma_pagamento_id: optionalId,
});
const cents = (value: string) => parseAmount(value, 2) ?? 0n;
export const orderValuesSchema = z
  .object({
    parceiro_id: z.uuid("Selecione o cliente ou fornecedor."),
    // Registry the partner was picked from; the database defaults it by order type.
    parceiro_origem: z.enum(["clientes", "fornecedores"]).optional(),
    /** Table picked by hand for the whole order; empty means automatic. */
    tabela_preco_id: z.union([z.literal(""), z.uuid()]).optional(),
    data_pedido: z.iso.date("Informe a data do pedido."),
    previsao_entrega: optionalDate,
    condicao_pagamento: z.string().trim().max(200, "Use no máximo 200 caracteres."),
    observacoes: z.string().trim().max(4000, "Use no máximo 4000 caracteres."),
    desconto: money,
    acrescimo: money,
    itens: z
      .array(itemSchema)
      .min(1, "Inclua ao menos um item.")
      .max(200, "Use no máximo 200 itens."),
    parcelas: z.array(parcelSchema).max(120, "Use no máximo 120 parcelas."),
  })
  .superRefine((order, ctx) => {
    let total = 0n;
    order.itens.forEach((item, index) => {
      const quantity = parseAmount(item.quantidade, 3) ?? 0n;
      if (quantity <= 0n)
        ctx.addIssue({
          code: "custom",
          path: ["itens", index, "quantidade"],
          message: `A quantidade do item ${index + 1} deve ser maior que zero.`,
        });
      const subtotal = itemSubtotal(
        quantity,
        cents(item.preco_unitario),
        cents(item.desconto),
        cents(item.acrescimo),
      );
      if (subtotal < 0n)
        ctx.addIssue({
          code: "custom",
          path: ["itens", index, "desconto"],
          message: `O desconto do item ${index + 1} é maior que o valor do item.`,
        });
      total += subtotal;
    });
    if (cents(order.desconto) > total)
      ctx.addIssue({
        code: "custom",
        path: ["desconto"],
        message: "O desconto não pode ser maior que o total dos itens.",
      });
    if (order.previsao_entrega && order.previsao_entrega < order.data_pedido)
      ctx.addIssue({
        code: "custom",
        path: ["previsao_entrega"],
        message: "A previsão de entrega não pode ser anterior à data do pedido.",
      });
    let installments = 0n;
    order.parcelas.forEach((parcel, index) => {
      const value = cents(parcel.valor);
      if (value <= 0n)
        ctx.addIssue({
          code: "custom",
          path: ["parcelas", index, "valor"],
          message: `O valor da parcela ${index + 1} deve ser maior que zero.`,
        });
      if (parcel.vencimento < order.data_pedido)
        ctx.addIssue({
          code: "custom",
          path: ["parcelas", index, "vencimento"],
          message: `O vencimento da parcela ${index + 1} não pode ser anterior à data do pedido.`,
        });
      installments += value;
    });
    const net = total - cents(order.desconto) + cents(order.acrescimo);
    if (order.parcelas.length && installments !== net)
      ctx.addIssue({
        code: "custom",
        path: ["parcelas"],
        message: "A soma das parcelas deve ser exatamente igual ao valor líquido do pedido.",
      });
  });
export type OrderValues = z.infer<typeof orderValuesSchema>;
const scope = { companyId: z.uuid(), kind: z.enum(orderKinds) };
export const saveOrderSchema = z.object({
  ...scope,
  id: z.uuid().nullable(),
  values: orderValuesSchema,
});
export const detailSchema = z.object({ ...scope, id: z.uuid() });
export const statusSchema = z
  .object({
    ...scope,
    id: z.uuid(),
    status: z.enum(["rascunho", "confirmado", "em_processamento", "concluido", "cancelado"]),
    motivo: z.string().trim().max(500, "Use no máximo 500 caracteres.").default(""),
  })
  .refine((value) => value.status !== "cancelado" || value.motivo.length >= 5, {
    path: ["motivo"],
    message: "Informe o motivo do cancelamento (mínimo de 5 caracteres).",
  });
const dateFilter = z.union([z.literal(""), z.iso.date()]);
export const orderListSchema = z.object({
  ...scope,
  numero: z
    .string()
    .trim()
    .regex(/^\d{0,12}$/, "Informe apenas números.")
    .default(""),
  status: z
    .enum(["todos", "rascunho", "confirmado", "em_processamento", "concluido", "cancelado"])
    .default("todos"),
  parceiro: z.union([z.literal(""), z.uuid()]).default(""),
  de: dateFilter.default(""),
  ate: dateFilter.default(""),
  page: z.number().int().min(1).max(100000).default(1),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50)]).default(10),
});
export type OrderListInput = z.infer<typeof orderListSchema>;
export const orderSearchSchema = orderListSchema.omit({ companyId: true, kind: true });
export type OrderSearch = z.infer<typeof orderSearchSchema>;
export const stockAvailableSchema = z.object({
  ...scope,
  produtos: z.array(z.uuid()).max(200),
});
export const pickerSchema = z.object({
  companyId: z.uuid(),
  source: z.enum(["clientes", "fornecedores", "produtos"]),
  q: searchText,
  page: z.number().int().min(1).max(100000),
  selected: z.uuid().nullable(),
});
