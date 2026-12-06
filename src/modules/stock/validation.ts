import { z } from "zod";
import { parseAmount, toCanonical } from "@/modules/orders/money";
import { searchText } from "@/modules/catalogs/validation";
import { movementTypes, situations } from "./config";
const quantity = z
  .string()
  .refine(
    (value) => parseAmount(value, 3) !== null,
    "Informe a quantidade com até 3 casas decimais.",
  )
  .transform((value) => toCanonical(parseAmount(value, 3) ?? 0n, 3));
const optionalCost = z
  .string()
  .refine(
    (value) => value.trim() === "" || parseAmount(value, 2) !== null,
    "Informe o custo com até 2 casas decimais.",
  )
  .transform((value) => (value.trim() === "" ? "" : toCanonical(parseAmount(value, 2) ?? 0n, 2)));
const optionalId = z.union([z.literal(""), z.uuid()]);
const companyId = z.uuid();
const pageSize = z.union([z.literal(10), z.literal(25), z.literal(50)]).default(25);
const page = z.number().int().min(1).max(100000).default(1);
const dateFilter = z.union([z.literal(""), z.iso.date()]).default("");
const lineSchema = z.object({
  produto_id: z.uuid("Selecione o produto."),
  quantidade: quantity,
  custo_unitario: optionalCost.default(""),
});
type Line = { produto_id: string; quantidade: string };
function checkLines(lines: Line[], ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  lines.forEach((line, index) => {
    if ((parseAmount(line.quantidade, 3) ?? 0n) <= 0n)
      ctx.addIssue({
        code: "custom",
        path: ["itens", index, "quantidade"],
        message: `A quantidade do item ${index + 1} deve ser maior que zero.`,
      });
    if (seen.has(line.produto_id))
      ctx.addIssue({
        code: "custom",
        path: ["itens", index, "produto_id"],
        message: `O produto do item ${index + 1} foi informado mais de uma vez.`,
      });
    seen.add(line.produto_id);
  });
}
const lines = z
  .array(lineSchema)
  .min(1, "Inclua ao menos um produto.")
  .max(200, "Use no máximo 200 produtos.");
export const manualSchema = z
  .object({
    companyId,
    tipo: z.enum(["entrada", "saida", "ajuste"]),
    sentido: z.enum(["entrada", "saida"]),
    local_id: optionalId,
    motivo: z.string().trim().max(200, "Use no máximo 200 caracteres no motivo."),
    observacao: z.string().trim().max(1000, "Use no máximo 1000 caracteres na observação."),
    chave: z.uuid(),
    itens: lines,
  })
  .superRefine((value, ctx) => {
    checkLines(value.itens, ctx);
    if (value.tipo !== "ajuste") return;
    if (value.motivo.length < 3)
      ctx.addIssue({ code: "custom", path: ["motivo"], message: "Informe o motivo do ajuste." });
    if (value.observacao.length < 5)
      ctx.addIssue({
        code: "custom",
        path: ["observacao"],
        message: "Descreva o ajuste na observação (mínimo de 5 caracteres).",
      });
  });
export const reverseSchema = z.object({
  companyId,
  id: z.uuid(),
  motivo: z
    .string()
    .trim()
    .min(5, "Informe o motivo do estorno (mínimo de 5 caracteres).")
    .max(500, "Use no máximo 500 caracteres."),
});
export const positionSchema = z.object({
  companyId,
  q: searchText.default(""),
  categoria: optionalId.default(""),
  situacao: z.enum(["todos", ...situations]).default("todos"),
  local: optionalId.default(""),
  page,
  pageSize,
});
export const positionSearchSchema = positionSchema.omit({ companyId: true });
export type PositionSearch = z.infer<typeof positionSearchSchema>;
export const movementsSchema = z.object({
  companyId,
  tipo: z.enum(["todos", ...movementTypes]).default("todos"),
  de: dateFilter,
  ate: dateFilter,
  page,
  pageSize,
});
// "ver" opens one movement (used by links from orders); it is not a list filter.
export const movementsSearchSchema = movementsSchema
  .omit({ companyId: true })
  .extend({ ver: optionalId.default("") });
export type MovementsFilter = Omit<z.infer<typeof movementsSearchSchema>, "ver">;
export type MovementsSearch = z.infer<typeof movementsSearchSchema>;
export const kardexSchema = z.object({
  companyId,
  produtoId: z.uuid(),
  local: optionalId.default(""),
  de: dateFilter,
  ate: dateFilter,
  ordem: z.enum(["antigas", "recentes"]).default("antigas"),
  page,
});
export const kardexSearchSchema = kardexSchema.omit({ companyId: true, produtoId: true });
export type KardexSearch = z.infer<typeof kardexSearchSchema>;
export const detailSchema = z.object({ companyId, id: z.uuid() });
export const listSchema = z.object({ companyId, page });
export const pageSearchSchema = z.object({ page });
export type PageSearch = z.infer<typeof pageSearchSchema>;
export const transferSchema = z
  .object({
    companyId,
    local_origem_id: z.uuid("Selecione o local de origem."),
    local_destino_id: z.uuid("Selecione o local de destino."),
    data_transferencia: z.iso.date("Informe a data da transferência."),
    observacao: z.string().trim().max(1000, "Use no máximo 1000 caracteres na observação."),
    itens: z
      .array(lineSchema.omit({ custo_unitario: true }))
      .min(1, "Inclua ao menos um produto.")
      .max(200, "Use no máximo 200 produtos."),
  })
  .superRefine((value, ctx) => {
    checkLines(value.itens, ctx);
    if (value.local_origem_id === value.local_destino_id)
      ctx.addIssue({
        code: "custom",
        path: ["local_destino_id"],
        message: "A origem e o destino devem ser locais diferentes.",
      });
  });
export const transferActionSchema = z.object({
  companyId,
  id: z.uuid(),
  acao: z.enum(["efetivar", "cancelar"]),
});
export const inventoryStartSchema = z.object({
  companyId,
  local_id: z.uuid("Selecione o local de estoque."),
  categoria_id: optionalId,
  observacao: z.string().trim().max(1000, "Use no máximo 1000 caracteres na observação."),
});
export const countSchema = z.object({
  companyId,
  id: z.uuid(),
  contagens: z
    .array(
      z.object({
        item_id: z.uuid(),
        quantidade: z
          .string()
          .refine(
            (value) => value.trim() === "" || parseAmount(value, 3) !== null,
            "Informe a contagem com até 3 casas decimais.",
          )
          .transform((value) =>
            value.trim() === "" ? "" : toCanonical(parseAmount(value, 3) ?? 0n, 3),
          ),
      }),
    )
    .min(1, "Nenhuma contagem foi alterada.")
    .max(2000),
});
export const inventoryActionSchema = z.object({
  companyId,
  id: z.uuid(),
  acao: z.enum(["aprovar", "cancelar"]),
});
export const locationSchema = z.object({
  companyId,
  id: z.uuid().nullable(),
  nome: z
    .string()
    .trim()
    .min(1, "Informe o nome do local.")
    .max(100, "Use no máximo 100 caracteres."),
  descricao: z.string().trim().max(500, "Use no máximo 500 caracteres."),
  status: z.enum(["ativo", "inativo"]),
  padrao: z.boolean(),
});
export const orderStockSchema = z.object({ companyId, id: z.uuid() });
