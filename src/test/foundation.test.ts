import { describe, it, expect } from "vitest";
import { can, safeRedirect } from "@/modules/foundation/navigation";
import { companySchema, blankCompany, passwordSchema } from "@/modules/foundation/validation";
describe("Company scoped module permissions", () => {
  it("denies all access without an explicit permission", () => {
    expect(can([], "usuarios")).toBe(false);
  });
  it("does not grant edit from visualize", () => {
    expect(can([{ modulo: "usuarios", acao: "visualizar" }], "usuarios", "editar")).toBe(false);
  });
  it("does not grant another module from an explicit permission", () => {
    expect(can([{ modulo: "usuarios", acao: "editar" }], "empresa", "editar")).toBe(false);
  });
  it("allows the explicit module and action", () => {
    expect(can([{ modulo: "usuarios", acao: "editar" }], "usuarios", "editar")).toBe(true);
  });
});
describe("Safe return destination", () => {
  it("rejects external destinations", () => {
    expect(safeRedirect("//evil.example")).toBe("/dashboard");
    expect(safeRedirect("https://evil.example")).toBe("/dashboard");
    expect(safeRedirect("/\\evil.example")).toBe("/dashboard");
  });
  it("keeps internal blocked routes", () => {
    expect(safeRedirect("/usuarios")).toBe("/usuarios");
  });
});
describe("Company identity validation", () => {
  it("requires a company legal name", () => {
    expect(companySchema.safeParse(blankCompany).success).toBe(false);
  });
  it("accepts formatted CNPJ and normalizes it", () => {
    const result = companySchema.parse({
      ...blankCompany,
      razao_social: "Empresa de teste",
      cnpj: "12.345.678/0001-90",
    });
    expect(result.cnpj).toBe("12345678000190");
  });
  it("rejects partial CNPJ", () => {
    expect(
      companySchema.safeParse({ ...blankCompany, razao_social: "Empresa de teste", cnpj: "123" })
        .success,
    ).toBe(false);
  });
  it("requires eight characters for new passwords", () => {
    expect(passwordSchema.safeParse("1234567").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
  });
});
import { periodRange } from "@/modules/foundation/dashboard-calc";
describe("período do dashboard", () => {
  it("este mês vai do primeiro ao último dia do mês", () =>
    expect(periodRange("mes", "2026-12-05")).toEqual({ de: "2026-12-01", ate: "2026-12-31" }));
  it("mês anterior atravessa a virada do ano", () =>
    expect(periodRange("anterior", "2027-01-10")).toEqual({ de: "2026-12-01", ate: "2026-12-31" }));
  it("fevereiro termina no dia 28 fora de ano bissexto", () =>
    expect(periodRange("anterior", "2027-03-15")).toEqual({ de: "2027-02-01", ate: "2027-02-28" }));
  it("este ano cobre janeiro a dezembro", () =>
    expect(periodRange("ano", "2026-12-05")).toEqual({ de: "2026-01-01", ate: "2026-12-31" }));
});
