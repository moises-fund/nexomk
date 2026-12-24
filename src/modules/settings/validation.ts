import { z } from "zod";
import { colorOptions, dashboardBlocks, periodOptions } from "./config";
const flag = z.boolean();
const percent = z.number().min(0, "Informe um percentual de 0 a 100.").max(100, "Informe um percentual de 0 a 100.");
const optionalId = z.union([z.literal(""), z.uuid()]);
const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map((item) => item.value) as [T[number]["value"], ...T[number]["value"][]];
const order = z.object({
  prefixo: z.string().regex(/^[A-Za-z0-9./-]{0,8}$/, "Use até 8 letras, números, ponto, barra ou hífen."),
  numero_inicial: z.number().int().min(1, "Informe um número a partir de 1.").max(999_999_999),
  permitir_desconto: flag,
  permitir_acrescimo: flag,
  permitir_reabrir: flag,
  permitir_cancelar_concluido: flag,
});
const documents = z.object({
  digitos: z.number().int().min(0).max(10, "Use no máximo 10 dígitos."),
  observacoes_padrao: z.string().trim().max(1000, "Use no máximo 1000 caracteres."),
});
const finance = z.object({
  categoria_padrao_id: optionalId,
  conta_padrao_id: optionalId,
  permitir_baixa_parcial: flag,
  permitir_alterar_vencimento: flag,
  permitir_juros: flag,
  permitir_multa: flag,
  permitir_desconto: flag,
  juros_padrao: percent,
  multa_padrao: percent,
  tolerancia: z.number().min(0).max(1, "A tolerância vai de R$ 0,00 a R$ 1,00."),
});
export const sectionSchemas = {
  geral: z.object({
    nome_sistema: z.string().trim().min(2, "Informe de 2 a 40 caracteres.").max(40, "Informe de 2 a 40 caracteres."),
    logo_path: z.string().max(200),
  }),
  pedidos: z.object({
    entrada: order,
    saida: order,
    limites: z
      .array(z.object({ perfil_id: z.uuid(), limite_desconto: z.union([z.literal(""), z.string().regex(/^\d{1,3}(\.\d{1,2})?$/)]) }))
      .max(200),
  }),
  precos: z.object({
    preco_item_ausente: z.enum(["proxima", "regra"]),
    preco_sem_tabela: z.enum(["cadastro", "bloquear"]),
    preco_arredondamento: z.union([z.literal(0.01), z.literal(0.05), z.literal(0.1), z.literal(0.5), z.literal(1)]),
    preco_acima_limite: z.enum(["bloquear", "autorizar"]),
  }),
  estoque: z
    .object({
      controle_ativo: flag,
      permitir_estoque_negativo: flag,
      permitir_movimentacao_manual: flag,
      permitir_transferencia: flag,
      estoque_minimo_padrao: z.number().min(0).max(999_999_999),
      estoque_maximo_padrao: z.number().min(0).max(999_999_999),
    })
    .refine((v) => v.estoque_maximo_padrao >= v.estoque_minimo_padrao, {
      message: "O estoque máximo padrão não pode ser menor que o mínimo.",
      path: ["estoque_maximo_padrao"],
    }),
  financeiro: z.object({ pagar: finance, receber: finance }),
  documentos: z.object({ entrada: documents, saida: documents }),
  notificacoes: z.object({
    notif_pedidos_confirmados: flag,
    notif_estoque_minimo: flag,
    notif_sem_estoque: flag,
    notif_pagar_vencendo: flag,
    notif_receber_vencendo: flag,
    notif_vencidas: flag,
    notif_inventarios: flag,
    notif_dias_pagar: z.number().int().min(0).max(60, "Use de 0 a 60 dias."),
    notif_dias_receber: z.number().int().min(0).max(60, "Use de 0 a 60 dias."),
  }),
  seguranca: z.object({
    sessao_inatividade_min: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(60), z.literal(120), z.literal(240), z.literal(480)]),
    sessao_unica: flag,
    senha_minimo: z.number().int().min(8, "O mínimo é de 8 caracteres.").max(64, "Use no máximo 64."),
    senha_maiuscula: flag,
    senha_simbolo: flag,
  }),
  personalizacao: z.object({ cor_principal: z.enum(values(colorOptions)) }),
  relatorios: z.object({
    rel_periodo: z.enum(values(periodOptions)),
    rel_linhas: z.union([z.literal(25), z.literal(50), z.literal(100)]),
    rel_formato: z.enum(["xlsx", "pdf"]),
    rel_totais: flag,
    rel_logo: flag,
    rel_cabecalho: z.string().trim().max(200, "Use no máximo 200 caracteres."),
    rel_rodape: z.string().trim().max(200, "Use no máximo 200 caracteres."),
  }),
} as const;
export type SavableSection = keyof typeof sectionSchemas;
export const saveSchema = z
  .object({
    companyId: z.uuid(),
    section: z.enum(Object.keys(sectionSchemas) as [SavableSection, ...SavableSection[]]),
    values: z.unknown(),
  })
  .transform((input, context) => {
    const parsed = sectionSchemas[input.section].safeParse(input.values);
    if (!parsed.success) {
      context.addIssue({ code: "custom", message: parsed.error.issues[0]?.message ?? "Confira os campos." });
      return z.NEVER;
    }
    return { companyId: input.companyId, section: input.section, values: parsed.data as Record<string, unknown> };
  });
export const preferencesSchema = z.object({
  tema: z.enum(["claro", "escuro", "sistema"]).optional(),
  densidade: z.enum(["confortavel", "compacta"]).optional(),
  dashboard_ocultos: z.array(z.enum(values(dashboardBlocks))).max(7).optional(),
});
export const companySchema = z.object({ companyId: z.uuid() });
export const historySchema = z.object({ companyId: z.uuid(), page: z.number().int().min(1).max(10_000).default(1) });
