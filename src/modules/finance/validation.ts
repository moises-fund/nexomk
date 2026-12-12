import { z } from "zod";
import { parseAmount, toCanonical } from "@/modules/orders/money";
import { searchText } from "@/modules/catalogs/validation";
import { categoryTypes, flowTypes, flowViews, situationFilters, titleKinds } from "./config";
const companyId = z.uuid();
const optionalId = z.union([z.literal(""), z.uuid()]);
const page = z.number().int().min(1).max(100000).default(1);
const dateFilter = z.union([z.literal(""), z.iso.date()]).default("");
const money = (message: string) =>
  z
    .string()
    .refine((value) => parseAmount(value, 2) !== null, message)
    .transform((value) => toCanonical(parseAmount(value, 2) ?? 0n, 2));
const optionalMoney = z
  .string()
  .refine(
    (value) => value.trim() === "" || parseAmount(value, 2) !== null,
    "Informe valores com até 2 casas decimais.",
  )
  .transform((value) => toCanonical(parseAmount(value.trim() || "0", 2) ?? 0n, 2));
const positive = (value: string) => (parseAmount(value, 2) ?? 0n) > 0n;
const reason = (what: string) =>
  z
    .string()
    .trim()
    .min(5, `Informe o motivo do ${what} (mínimo de 5 caracteres).`)
    .max(500, "Use no máximo 500 caracteres.");
export const titlesSearchSchema = z.object({
  situacao: z.enum(situationFilters).default("pendente"),
  q: searchText.default(""),
  categoria: optionalId.default(""),
  de: dateFilter,
  ate: dateFilter,
  page,
});
export type TitlesSearch = z.infer<typeof titlesSearchSchema>;
export const titlesSchema = titlesSearchSchema.extend({
  companyId,
  kind: z.enum(["todos", ...titleKinds]),
});
export type TitlesInput = z.infer<typeof titlesSchema>;
export const detailSchema = z.object({ companyId, id: z.uuid() });
const installment = z.object({
  vencimento: z.iso.date("Informe o vencimento de cada parcela."),
  valor: money("Informe o valor de cada parcela com até 2 casas decimais.").refine(
    positive,
    "O valor de cada parcela deve ser maior que zero.",
  ),
  forma_pagamento_id: optionalId.default(""),
});
export const titleSaveSchema = z.object({
  companyId,
  kind: z.enum(titleKinds),
  id: z.uuid().nullable(),
  values: z.object({
    parceiro_id: optionalId.default(""),
    // Registry the partner was picked from; the database defaults it by account type.
    parceiro_origem: z.enum(["clientes", "fornecedores"]).optional(),
    descricao: z
      .string()
      .trim()
      .min(2, "Informe a descrição.")
      .max(200, "Use no máximo 200 caracteres na descrição."),
    documento: z.string().trim().max(60, "Use no máximo 60 caracteres no documento."),
    categoria_id: optionalId.default(""),
    data_emissao: z.iso.date("Informe a data de emissão."),
    observacoes: z.string().trim().max(2000, "Use no máximo 2000 caracteres nas observações."),
    parcelas: z
      .array(installment)
      .min(1, "Inclua ao menos uma parcela.")
      .max(120, "Use no máximo 120 parcelas.")
      .optional(),
  }),
});
export const cancelSchema = z.object({ companyId, id: z.uuid(), motivo: reason("cancelamento") });
export const reverseSchema = z.object({ companyId, id: z.uuid(), motivo: reason("estorno") });
export const settleSchema = z.object({
  companyId,
  parcelaId: z.uuid(),
  values: z.object({
    chave: z.uuid(),
    data_baixa: z.iso.date("Informe a data da baixa."),
    conta_bancaria_id: z.uuid("Selecione a conta bancária ou o caixa."),
    forma_pagamento_id: optionalId.default(""),
    valor: money("Informe o valor baixado com até 2 casas decimais.").refine(
      positive,
      "O valor baixado deve ser maior que zero.",
    ),
    juros: optionalMoney,
    multa: optionalMoney,
    desconto: optionalMoney,
    observacao: z.string().trim().max(1000, "Use no máximo 1000 caracteres na observação."),
  }),
});
export const settlementsSearchSchema = z.object({
  aba: z.enum(["pendentes", "realizadas"]).default("pendentes"),
  tipo: z.enum(["todos", ...titleKinds]).default("todos"),
  q: searchText.default(""),
  de: dateFilter,
  ate: dateFilter,
  page,
});
export type SettlementsSearch = z.infer<typeof settlementsSearchSchema>;
export const settlementsSchema = settlementsSearchSchema.omit({ aba: true }).extend({ companyId });
export const statementSearchSchema = z.object({
  conta: optionalId.default(""),
  de: dateFilter,
  ate: dateFilter,
  page,
});
export type StatementSearch = z.infer<typeof statementSearchSchema>;
export const statementSchema = statementSearchSchema.extend({ companyId, conta: z.uuid() });
export const pageSearchSchema = z.object({ page });
export type PageSearch = z.infer<typeof pageSearchSchema>;
export const listSchema = z.object({ companyId, page });
export const companySchema = z.object({ companyId });
export const transferSchema = z
  .object({
    companyId,
    chave: z.uuid(),
    conta_origem_id: z.uuid("Selecione a conta de origem."),
    conta_destino_id: z.uuid("Selecione a conta de destino."),
    valor: money("Informe o valor com até 2 casas decimais.").refine(
      positive,
      "O valor da transferência deve ser maior que zero.",
    ),
    data_transferencia: z.iso.date("Informe a data da transferência."),
    categoria_id: optionalId.default(""),
    descricao: z.string().trim().max(200, "Use no máximo 200 caracteres na descrição."),
  })
  .refine((value) => value.conta_origem_id !== value.conta_destino_id, {
    path: ["conta_destino_id"],
    message: "A conta de destino deve ser diferente da conta de origem.",
  });
export const cashFlowSearchSchema = z.object({
  de: dateFilter,
  ate: dateFilter,
  conta: optionalId.default(""),
  categoria: optionalId.default(""),
  tipo: z.enum(flowTypes).default("todos"),
  visao: z.enum(flowViews).default("diaria"),
});
export type CashFlowSearch = z.infer<typeof cashFlowSearchSchema>;
export const cashFlowSchema = cashFlowSearchSchema.extend({
  companyId,
  de: z.iso.date(),
  ate: z.iso.date(),
});
export type CashFlowInput = z.infer<typeof cashFlowSchema>;
export const categorySchema = z.object({
  companyId,
  id: z.uuid().nullable(),
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome da categoria.")
    .max(100, "Use no máximo 100 caracteres no nome."),
  tipo: z.enum(categoryTypes, "Selecione o tipo da categoria."),
  categoria_pai_id: optionalId.default(""),
  descricao: z.string().trim().max(500, "Use no máximo 500 caracteres na descrição."),
  status: z.enum(["ativo", "inativo"]),
  /** Expense category reported apart from ordinary expenses in the balance report. */
  investimento: z.boolean().default(false),
});
export const reconciliationFilters = ["pendente", "conciliado", "ignorado", "todos"] as const;
export const reconciliationSearchSchema = z.object({
  conta: optionalId.default(""),
  situacao: z.enum(reconciliationFilters).default("pendente"),
  de: dateFilter,
  ate: dateFilter,
  page,
});
export type ReconciliationSearch = z.infer<typeof reconciliationSearchSchema>;
export const reconciliationSchema = reconciliationSearchSchema.extend({ companyId });
export type ReconciliationInput = z.infer<typeof reconciliationSchema>;
const signedMoney = z
  .string()
  .regex(/^-?\d{1,12}\.\d{2}$/, "O arquivo tem um valor inválido.")
  .refine((value) => !/^-?0+\.00$/.test(value), "O arquivo tem um lançamento com valor zero.");
export const statementImportSchema = z.object({
  companyId,
  chave: z.uuid(),
  conta_bancaria_id: z.uuid("Selecione a conta bancária do extrato."),
  arquivo: z.string().trim().max(200),
  linhas: z
    .array(
      z.object({
        data: z.iso.date("O arquivo tem uma data inválida."),
        descricao: z.string().trim().max(300),
        documento: z.string().trim().max(60),
        valor: signedMoney,
      }),
    )
    .min(1, "Nenhum lançamento para importar. Confira o arquivo e as colunas.")
    .max(2000, "Importe no máximo 2000 lançamentos por arquivo."),
});
export const reconcileSchema = z.object({
  companyId,
  id: z.uuid(),
  movimentos: z
    .array(z.uuid())
    .min(1, "Selecione ao menos um movimento do financeiro.")
    .max(50, "Selecione no máximo 50 movimentos."),
});
export const ignoreEntrySchema = z.object({ companyId, id: z.uuid(), ignorar: z.boolean() });
export const accountActionSchema = z.object({ companyId, conta: z.uuid() });
