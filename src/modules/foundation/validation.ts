import { z } from "zod";
export const passwordSchema = z.string().min(8, "Use pelo menos 8 caracteres.");
export const companySchema = z.object({
  razao_social: z.string().trim().min(2, "Informe a razão social."),
  nome_fantasia: z.string().trim(),
  cnpj: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || v.length === 14, "O CNPJ deve ter 14 dígitos."),
  inscricao_estadual: z.string(),
  endereco: z.string(),
  cidade: z.string(),
  uf: z
    .string()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "Informe a UF com 2 letras."),
  cep: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || v.length === 8, "O CEP deve ter 8 dígitos."),
  telefone: z.string(),
  email: z.string().refine((v) => v === "" || z.email().safeParse(v).success, "E-mail inválido."),
  status: z.enum(["ativa", "inativa"]),
});
export const blankCompany = {
  razao_social: "",
  nome_fantasia: "",
  cnpj: "",
  inscricao_estadual: "",
  endereco: "",
  cidade: "",
  uf: "",
  cep: "",
  telefone: "",
  email: "",
  status: "ativa" as const,
};
export const dashboardPeriods = ["mes", "anterior", "ano"] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];
export const dashboardSearchSchema = z.object({ periodo: z.enum(dashboardPeriods).default("mes") });
export type DashboardSearch = z.infer<typeof dashboardSearchSchema>;
export const dashboardSchema = z.object({ companyId: z.uuid(), de: z.iso.date(), ate: z.iso.date() });
