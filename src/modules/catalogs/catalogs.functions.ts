import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { catalogs, type CatalogRow } from "./config";
import { listSchema, saveSchema, identitySchema, searchText } from "./validation";
function rowDto(row: Record<string, unknown>): CatalogRow {
  const result: CatalogRow = { id: String(row["id"]), empresa_id: String(row["empresa_id"]) };
  for (const [key, value] of Object.entries(row))
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    )
      result[key] = value;
  return result;
}
function databaseMessage(code: string | undefined) {
  if (code === "23503")
    return "Este registro está em uso ou o vínculo não pertence à empresa. Inative registros utilizados em vez de excluí-los.";
  if (code === "23505")
    return "Já existe um registro com este documento, código ou nome nesta empresa.";
  if (code === "23514" || code === "22003" || code === "22007")
    return "Confira os valores, o documento e a hierarquia de categorias.";
  return "Não foi possível concluir. Confira os dados e sua permissão.";
}
export const listCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data, context }) => {
    const config = catalogs[data.kind];
    const permission = await context.supabase.rpc("allowed_companies", {
      _modulo: data.kind,
      _acao: "visualizar",
    });
    if (permission.error || !permission.data?.includes(data.companyId))
      throw new Error("Você não tem permissão para visualizar este cadastro.");
    const allowedSorts = [
      config.primary,
      "created_at",
      ...config.columns
        .map((c) => c.key)
        .filter((key) => config.fields.some((f) => f.key === key && f.type !== "relation")),
    ];
    const sort = data.sort || config.primary;
    if (!allowedSorts.includes(sort)) throw new Error("Ordenação inválida.");
    const fields = [
      "id",
      "empresa_id",
      "created_at",
      "updated_at",
      ...config.fields.map((f) => f.key),
    ].join(",");
    let query = context.supabase
      .from(config.table)
      .select(fields, { count: "exact" })
      .eq("empresa_id", data.companyId);
    if (data.status !== "todos") query = query.eq("status", data.status);
    if (data.q) {
      const digits = data.q.replace(/\D/g, "");
      query = query.or(
        config.search
          .map((key) => `${key}.ilike.%${key === "cpf_cnpj" && digits ? digits : data.q}%`)
          .join(","),
      );
    }
    if (data.filter) {
      const filter = config.filter;
      if (!filter) throw new Error("Filtro inválido.");
      if (filter.relation) z.uuid().parse(data.filter);
      else if (!filter.options?.some((o) => o.value === data.filter))
        throw new Error("Filtro inválido.");
      query = query.eq(filter.key, data.filter);
    }
    const from = (data.page - 1) * data.pageSize;
    const result = await query
      .order(sort, { ascending: data.direction === "asc" })
      .order("id", { ascending: true })
      .range(from, from + data.pageSize - 1);
    if (result.error) throw new Error("Não foi possível carregar os registros.");
    const rows = (result.data ?? []).map((r) => rowDto(r as unknown as Record<string, unknown>));
    const references =
      data.kind === "produtos"
        ? ["categoria_id", "unidade_medida_id"]
        : data.kind === "categorias"
          ? ["categoria_pai_id"]
          : [];
    await Promise.all(
      references.map(async (key) => {
        const ids = [
          ...new Set(
            rows.map((r) => r[key]).filter((id): id is string => typeof id === "string" && !!id),
          ),
        ];
        if (!ids.length) return;
        const units = key === "unidade_medida_id";
        const related = await context.supabase
          .from(units ? "unidades_medida" : "categorias")
          .select(units ? "id,unidade" : "id,nome")
          .eq("empresa_id", data.companyId)
          .in("id", ids);
        if (related.error) throw new Error("Não foi possível carregar os vínculos.");
        const names = new Map(
          (related.data ?? []).map((r) => {
            const value = r as unknown as Record<string, unknown>;
            return [String(value["id"]), String(value[units ? "unidade" : "nome"])] as const;
          }),
        );
        for (const row of rows)
          row[
            units
              ? "unidade_nome"
              : key === "categoria_pai_id"
                ? "categoria_pai_nome"
                : "categoria_nome"
          ] = names.get(String(row[key])) ?? (row[key] ? "Sem permissão para visualizar" : null);
      }),
    );
    return { rows, total: result.count ?? 0 };
  });
export const saveCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data, context }) => {
    const action = data.id ? "editar" : "criar";
    const [read, write] = await Promise.all([
      context.supabase.rpc("allowed_companies", { _modulo: data.kind, _acao: "visualizar" }),
      context.supabase.rpc("allowed_companies", { _modulo: data.kind, _acao: action }),
    ]);
    if (
      read.error ||
      write.error ||
      !read.data?.includes(data.companyId) ||
      !write.data?.includes(data.companyId)
    )
      throw new Error("Você não tem permissão para salvar este cadastro.");
    const db = context.supabase;
    const id = data.id;
    const companyId = data.companyId;
    const result = await (async () => {
      switch (data.kind) {
        case "clientes":
          return id
            ? db
                .from("clientes")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("clientes")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "fornecedores":
          return id
            ? db
                .from("fornecedores")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("fornecedores")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "produtos":
          return id
            ? db
                .from("produtos")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("produtos")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "categorias":
          return id
            ? db
                .from("categorias")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("categorias")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "unidades":
          return id
            ? db
                .from("unidades_medida")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("unidades_medida")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "formas-pagamento":
          return id
            ? db
                .from("formas_pagamento")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("formas_pagamento")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
        case "contas-bancarias":
          return id
            ? db
                .from("contas_bancarias")
                .update(data.values)
                .eq("empresa_id", companyId)
                .eq("id", id)
                .select("id")
                .single()
            : db
                .from("contas_bancarias")
                .insert({ ...data.values, empresa_id: companyId })
                .select("id")
                .single();
      }
    })();
    if (result.error || !result.data) throw new Error(databaseMessage(result.error?.code));
    return { id: result.data.id };
  });
export const deleteCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => identitySchema.parse(input))
  .handler(async ({ data, context }) => {
    const permission = await context.supabase.rpc("allowed_companies", {
      _modulo: data.kind,
      _acao: "excluir",
    });
    if (permission.error || !permission.data?.includes(data.companyId))
      throw new Error("Você não tem permissão para excluir este cadastro.");
    const result = await context.supabase
      .from(catalogs[data.kind].table)
      .delete()
      .eq("empresa_id", data.companyId)
      .eq("id", data.id)
      .select("id")
      .single();
    if (result.error || !result.data) throw new Error(databaseMessage(result.error?.code));
    return { id: result.data.id };
  });
export const catalogOptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.uuid(),
        kind: z.enum(["categorias", "unidades"]),
        q: searchText,
        page: z.number().int().min(1).max(100000),
        selected: z.uuid().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const config = catalogs[data.kind];
    const permission = await context.supabase.rpc("allowed_companies", {
      _modulo: data.kind,
      _acao: "visualizar",
    });
    if (permission.error || !permission.data?.includes(data.companyId))
      throw new Error("Sem permissão para consultar este vínculo.");
    const columns = data.kind === "unidades" ? "id,unidade,descricao,status" : "id,nome,status";
    let query = context.supabase
      .from(config.table)
      .select(columns, { count: "exact" })
      .eq("empresa_id", data.companyId);
    if (data.q) query = query.ilike(config.primary, `%${data.q}%`);
    const result = await query
      .order(config.primary)
      .order("id")
      .range((data.page - 1) * 20, data.page * 20 - 1);
    if (result.error) throw new Error("Não foi possível carregar as opções.");
    const option = (r: unknown) => {
      const row = r as Record<string, unknown>;
      return {
        value: String(row["id"]),
        label: `${String(row[data.kind === "unidades" ? "unidade" : "nome"])}${row["status"] === "inativo" ? " (inativo)" : ""}`,
      };
    };
    const selected = data.selected
      ? await context.supabase
          .from(config.table)
          .select(columns)
          .eq("empresa_id", data.companyId)
          .eq("id", data.selected)
          .maybeSingle()
      : null;
    if (selected?.error) throw new Error("Não foi possível carregar o vínculo selecionado.");
    return {
      options: (result.data ?? []).map(option),
      total: result.count ?? 0,
      selected: selected?.data ? option(selected.data) : null,
    };
  });
