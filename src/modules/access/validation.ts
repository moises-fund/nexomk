import { z } from "zod";
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,29}$/,
    "Use de 3 a 30 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.",
  );
export const strongPasswordSchema = z
  .string()
  .min(8, "Use pelo menos 8 caracteres.")
  .max(72, "Use no máximo 72 caracteres.")
  .regex(/[A-Za-z]/, "A senha precisa ter pelo menos uma letra.")
  .regex(/[0-9]/, "A senha precisa ter pelo menos um número.");
const person = {
  companyId: z.uuid(),
  nome: z.string().trim().min(2, "Informe o nome completo.").max(120, "Nome muito longo."),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  perfil_id: z.uuid("Escolha o perfil de acesso."),
  status: z.enum(["ativo", "inativo"]),
  observacoes: z.string().trim().max(500, "Use no máximo 500 caracteres."),
};
const matching = (value: { password: string; confirmation: string }) =>
  value.password === value.confirmation;
const mismatch = { message: "As senhas não coincidem.", path: ["confirmation"] };
export const userCreateSchema = z
  .object({
    ...person,
    password: strongPasswordSchema,
    confirmation: z.string(),
    trocar_senha: z.boolean(),
  })
  .refine(matching, mismatch);
export const userUpdateSchema = z.object({ ...person, roleId: z.uuid() });
export const passwordResetSchema = z
  .object({
    companyId: z.uuid(),
    roleId: z.uuid(),
    password: strongPasswordSchema,
    confirmation: z.string(),
    trocar_senha: z.boolean(),
  })
  .refine(matching, mismatch);
export const profileSchema = z.object({
  companyId: z.uuid(),
  id: z.uuid().nullable(),
  nome: z.string().trim().min(2, "Informe o nome do perfil.").max(60, "Use no máximo 60 caracteres."),
  descricao: z.string().trim().max(300, "Use no máximo 300 caracteres."),
  status: z.enum(["ativo", "inativo"]),
  permissoes: z.array(z.uuid()).max(400),
});
export const userPermissionsSchema = z.object({
  companyId: z.uuid(),
  roleId: z.uuid(),
  itens: z
    .array(z.object({ permissao_id: z.uuid(), efeito: z.enum(["conceder", "negar"]) }))
    .max(400),
});
export const companyScopeSchema = z.object({ companyId: z.uuid() });
export const userDetailSchema = z.object({ companyId: z.uuid(), roleId: z.uuid() });
const optionalDate = z.union([z.literal(""), z.iso.date()]);
export const auditSchema = z.object({
  companyId: z.uuid(),
  usuario: z.union([z.literal(""), z.uuid()]),
  modulo: z.string().max(40),
  de: optionalDate,
  ate: optionalDate,
  page: z.number().int().min(1).max(10000),
});
export type AuditInput = z.infer<typeof auditSchema>;
export function issueMap(issues: readonly { path: PropertyKey[]; message: string }[]) {
  const result: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}
