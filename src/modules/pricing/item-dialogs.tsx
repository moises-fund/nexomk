import { useState, type ChangeEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { decodeCsv, parseCsv } from "@/modules/finance/statement-csv";
import { inputText, moneyText, parseAmount, quantityText } from "@/modules/orders/money";
import { useDebounced } from "@/modules/sales/sales-ui";
import { useSettings } from "@/modules/settings/appearance";
import { readPriceRows, roundingOptions, tierText } from "./config";
import {
  adjustPriceItems,
  copyPriceItems,
  priceProducts,
  savePriceItems,
  type AdjustPreview,
  type TableItem,
} from "./pricing.functions";
import {
  DialogButtons,
  ErrorList,
  errorsOf,
  PriceDialog,
  ReasonField,
  Section,
  usePriceWrite,
} from "./pricing-ui";
import { productsOptions, tablesInput, tablesOptions } from "./queries";
import { adjustSchema, copySchema, itemsSchema } from "./validation";
type Base = { companyId: string; tableId: string; onClose: () => void };
const plural = (count: number) => `${count} ${count === 1 ? "produto" : "produtos"}`;
/** First message of a failed list, naming the product it belongs to. */
function itemErrors(
  issues: readonly { path: PropertyKey[]; message: string }[],
  names: readonly string[],
) {
  return Object.fromEntries(
    issues.slice(0, 5).map((issue, index) => {
      const at = issue.path[0] === "itens" && typeof issue.path[1] === "number" ? names[issue.path[1]] : "";
      return [String(index), at ? `${at}: ${issue.message}` : issue.message];
    }),
  );
}
export function AddProductsDialog({ companyId, tableId, onClose }: Base) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [text, setText] = useDebounced(q, (next) => {
    setQ(next);
    setPage(1);
  });
  const [chosen, setChosen] = useState<Record<string, { nome: string; preco: string }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const query = useQuery(productsOptions(companyId, tableId, q, page));
  const saving = usePriceWrite(
    useServerFn(savePriceItems),
    companyId,
    (result) => `${plural(result.total)} na tabela.`,
    onClose,
  );
  const count = Object.keys(chosen).length;
  function submit() {
    const entries = Object.entries(chosen);
    const parsed = itemsSchema.safeParse({
      companyId,
      id: tableId,
      itens: entries.map(([produto_id, item]) => ({ produto_id, preco: item.preco })),
    });
    if (!parsed.success)
      return setErrors(itemErrors(parsed.error.issues, entries.map(([, item]) => item.nome)));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title="Adicionar produtos"
      description="Marque os produtos e informe o preço de cada um nesta tabela."
      busy={saving.isPending}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <DialogButtons
          busy={saving.isPending}
          label={count ? `Adicionar ${plural(count)}` : "Adicionar"}
          onClose={onClose}
        />
      }
    >
      <section className="catalog-form-section price-targets">
        <input
          className="order-input"
          aria-label="Pesquisar produtos"
          placeholder="Código ou descrição"
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
        {query.error && <p className="error-message">{query.error.message}</p>}
        {query.data?.itens.map((product) => {
          const item = chosen[product.id];
          return (
            <div key={product.id} className="price-pick">
              <label className="price-check">
                <input
                  type="checkbox"
                  checked={!!item}
                  onChange={() =>
                    setChosen((current) => {
                      const { [product.id]: found, ...rest } = current;
                      return found
                        ? rest
                        : {
                            ...current,
                            [product.id]: {
                              nome: product.descricao,
                              preco: parseAmount(product.preco_venda, 2) ? inputText(product.preco_venda) : "",
                            },
                          };
                    })
                  }
                />
                <span>
                  {product.descricao}{" "}
                  <small>
                    {product.codigo}
                    {product.unidade ? ` · ${product.unidade}` : ""} · cadastro {moneyText(product.preco_venda)}
                  </small>
                </span>
              </label>
              {item && (
                <input
                  className="order-input order-num"
                  inputMode="decimal"
                  placeholder="0,00"
                  aria-label={`Preço de ${product.descricao}`}
                  value={item.preco}
                  onChange={(e) =>
                    setChosen({ ...chosen, [product.id]: { ...item, preco: e.target.value } })
                  }
                />
              )}
            </div>
          );
        })}
        {query.data && !query.data.itens.length && (
          <p className="order-hint">Nenhum produto ativo fora desta tabela foi encontrado.</p>
        )}
        {query.data && query.data.total > 20 && (
          <div className="price-more">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Anteriores
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={page * 20 >= query.data.total} onClick={() => setPage(page + 1)}>
              Próximos
            </Button>
          </div>
        )}
      </section>
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
export function EditItemDialog({ companyId, tableId, item, onClose }: Base & { item: TableItem }) {
  const [draft, setDraft] = useState({
    preco: inputText(item.preco),
    minimo: item.quantidade_minima ? quantityText(item.quantidade_minima) : "",
    observacao: item.observacao,
    status: item.status as "ativo" | "inativo",
  });
  const [tiers, setTiers] = useState(
    item.faixas.map((tier, index) => ({
      key: index,
      a_partir: quantityText(tier.a_partir),
      preco: inputText(tier.preco),
    })),
  );
  const [motivo, setMotivo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(useServerFn(savePriceItems), companyId, "Preço salvo.", onClose);
  const busy = saving.isPending;
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values });
  const setTier = (key: number, values: { a_partir?: string; preco?: string }) =>
    setTiers(tiers.map((tier) => (tier.key === key ? { ...tier, ...values } : tier)));
  function submit() {
    const parsed = itemsSchema.safeParse({
      companyId,
      id: tableId,
      itens: [
        {
          produto_id: item.produto_id,
          preco: draft.preco,
          quantidade_minima: draft.minimo,
          observacao: draft.observacao,
          status: draft.status,
          faixas: tiers.map(({ a_partir, preco }) => ({ a_partir, preco })),
        },
      ],
      motivo,
    });
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title={item.descricao}
      description={`Código ${item.codigo}${item.unidade ? ` · ${item.unidade}` : ""} · preço no cadastro ${moneyText(item.preco_venda)}`}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<DialogButtons busy={busy} label="Salvar" onClose={onClose} />}
    >
      <Section title="Preço padrão nesta tabela">
        <div className="field">
          <label htmlFor="item-price">Preço de venda *</label>
          <input id="item-price" inputMode="decimal" value={draft.preco} disabled={busy} onChange={(e) => set({ preco: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="item-minimum">Quantidade mínima (opcional)</label>
          <input id="item-minimum" inputMode="decimal" value={draft.minimo} disabled={busy} onChange={(e) => set({ minimo: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="item-situation">Situação</label>
          <select id="item-situation" value={draft.status} disabled={busy} onChange={(e) => set({ status: e.target.value === "inativo" ? "inativo" : "ativo" })}>
            <option value="ativo">Ativo</option>
            <option value="inativo">Inativo</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="item-note">Observação (opcional)</label>
          <input id="item-note" maxLength={300} value={draft.observacao} disabled={busy} onChange={(e) => set({ observacao: e.target.value })} />
        </div>
      </Section>
      <section className="catalog-form-section">
        <h2>Faixas de quantidade</h2>
        <p className="order-hint">
          Cada faixa vale até a próxima começar. Abaixo da primeira faixa vale o preço padrão.
        </p>
        {tiers.map((tier, index) => (
          <div key={tier.key} className="price-tier">
            <label>
              A partir de
              <input className="order-input" inputMode="decimal" aria-label={`Quantidade inicial da faixa ${index + 1}`} value={tier.a_partir} disabled={busy} onChange={(e) => setTier(tier.key, { a_partir: e.target.value })} />
            </label>
            <label>
              Preço unitário
              <input className="order-input" inputMode="decimal" aria-label={`Preço da faixa ${index + 1}`} value={tier.preco} disabled={busy} onChange={(e) => setTier(tier.key, { preco: e.target.value })} />
            </label>
            <Button type="button" size="icon" variant="ghost" className="text-destructive" aria-label={`Remover faixa ${index + 1}`} disabled={busy} onClick={() => setTiers(tiers.filter((other) => other.key !== tier.key))}>
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || tiers.length >= 20}
          onClick={() =>
            setTiers([...tiers, { key: Math.max(-1, ...tiers.map((tier) => tier.key)) + 1, a_partir: "", preco: "" }])
          }
        >
          <Plus />
          Adicionar faixa
        </Button>
      </section>
      <Section>
        <ReasonField value={motivo} onChange={setMotivo} disabled={busy} />
      </Section>
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
export function CopyDialog({ companyId, tableId, onClose }: Base) {
  const tables = useQuery(tablesOptions({ ...tablesInput(companyId, { ordem: "nome" }), limite: 200 }));
  const [origem, setOrigem] = useState("");
  const [substituir, setSubstituir] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(
    useServerFn(copyPriceItems),
    companyId,
    (result) => (result.total ? `Preços de ${plural(result.total)} copiados.` : "Nenhum produto novo para copiar."),
    onClose,
  );
  function submit() {
    const parsed = copySchema.safeParse({ companyId, id: tableId, origem, substituir });
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title="Copiar preços de outra tabela"
      description="Produtos, preços, quantidades mínimas e faixas vêm para esta tabela. A tabela de origem não muda."
      busy={saving.isPending}
      onClose={onClose}
      onSubmit={submit}
      footer={<DialogButtons busy={saving.isPending} label="Copiar" onClose={onClose} />}
    >
      <Section>
        <div className="field catalog-field-wide">
          <label htmlFor="copy-source">Tabela de origem</label>
          <select id="copy-source" value={origem} disabled={saving.isPending} onChange={(e) => setOrigem(e.target.value)}>
            <option value="">Selecione</option>
            {tables.data?.itens
              .filter((table) => table.id !== tableId)
              .map((table) => (
                <option key={table.id} value={table.id}>
                  {table.codigo} — {table.nome} ({plural(table.produtos)})
                </option>
              ))}
          </select>
        </div>
        <label className="price-check catalog-field-wide">
          <input type="checkbox" checked={substituir} disabled={saving.isPending} onChange={(e) => setSubstituir(e.target.checked)} />
          <span>Substituir os preços dos produtos que já estão nesta tabela</span>
        </label>
      </Section>
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
export function AdjustDialog({
  companyId,
  tableId,
  total,
  selected,
  onClose,
}: Base & { total: number; selected: string[] }) {
  const rounding = useSettings().empresa.preco_arredondamento.toFixed(2);
  const [draft, setDraft] = useState({
    tipo: "aumento",
    percentual: "",
    passo: rounding,
    faixas: true,
    todos: selected.length === 0,
  });
  const [motivo, setMotivo] = useState("");
  const [preview, setPreview] = useState<AdjustPreview | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const adjust = useServerFn(adjustPriceItems);
  const previewing = useMutation({
    mutationFn: adjust,
    onSuccess: setPreview,
    onError: (error) => toast.error(error.message),
  });
  const saving = usePriceWrite(adjust, companyId, (result) => `${plural(result.total)} reajustado(s).`, onClose);
  const busy = previewing.isPending || saving.isPending;
  // Any change to the rule discards the preview, so only what was shown can be confirmed.
  const set = (values: Partial<typeof draft>) => {
    setDraft({ ...draft, ...values });
    setPreview(null);
  };
  function submit() {
    if (preview && motivo.trim().length < 5)
      return setErrors({ motivo: "Informe a justificativa do reajuste (mínimo de 5 caracteres)." });
    const parsed = adjustSchema.safeParse({
      companyId,
      id: tableId,
      tipo: draft.tipo,
      percentual: draft.percentual,
      passo: draft.passo,
      faixas: draft.faixas,
      produtos: draft.todos ? null : selected,
      aplicar: !!preview,
      versao: preview?.versao ?? "",
      motivo,
    });
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setErrors({});
    if (preview) saving.mutate({ data: parsed.data });
    else previewing.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title="Reajustar preços"
      description="Confira a prévia antes de confirmar. Pedidos já registrados não mudam."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <DialogButtons
          busy={busy}
          label={preview ? `Confirmar reajuste de ${plural(preview.total)}` : "Ver prévia"}
          onClose={onClose}
        />
      }
    >
      <Section>
        <div className="field">
          <label htmlFor="adjust-type">Tipo</label>
          <select id="adjust-type" value={draft.tipo} disabled={busy} onChange={(e) => set({ tipo: e.target.value })}>
            <option value="aumento">Reajuste (aumento)</option>
            <option value="reducao">Redução</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="adjust-percent">Percentual (%) *</label>
          <input id="adjust-percent" inputMode="decimal" placeholder="10" value={draft.percentual} disabled={busy} onChange={(e) => set({ percentual: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="adjust-round">Arredondar para</label>
          <select id="adjust-round" value={draft.passo} disabled={busy} onChange={(e) => set({ passo: e.target.value })}>
            {roundingOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="adjust-scope">Produtos</label>
          <select id="adjust-scope" value={draft.todos ? "todos" : "selecionados"} disabled={busy} onChange={(e) => set({ todos: e.target.value === "todos" })}>
            <option value="todos">Todos da tabela ({total})</option>
            {selected.length > 0 && <option value="selecionados">Selecionados ({selected.length})</option>}
          </select>
        </div>
        <label className="price-check catalog-field-wide">
          <input type="checkbox" checked={draft.faixas} disabled={busy} onChange={(e) => set({ faixas: e.target.checked })} />
          <span>Reajustar também as faixas de quantidade</span>
        </label>
      </Section>
      {preview && (
        <section className="catalog-form-section" aria-label="Prévia do reajuste">
          <h2>Prévia</h2>
          <ul className="price-preview">
            {preview.itens.map((item) => (
              <li key={item.produto_id}>
                <span>{item.produto}</span>
                <span>
                  {moneyText(item.atual)} <ArrowRight size={13} aria-label="para" /> <strong>{moneyText(item.novo)}</strong>
                </span>
                {item.faixas.map((tier, index) => (
                  <small key={tier.a_partir}>
                    {tierText(item.faixas, index)}: {moneyText(tier.atual)} para {moneyText(tier.novo)}
                  </small>
                ))}
              </li>
            ))}
          </ul>
          {preview.total > preview.itens.length && (
            <p className="order-hint">
              Mostrando {preview.itens.length} de {preview.total}; o mesmo cálculo vale para todos.
            </p>
          )}
          <ReasonField value={motivo} onChange={setMotivo} required disabled={busy} invalid={!!errors["motivo"]} />
        </section>
      )}
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
type ImportRow = { produto_id: string; nome: string; preco: string; minimo: string; atual: string | null };
/** First worksheet of an .xlsx file as rows of text. */
async function readSheet(file: File) {
  const buffer = await file.arrayBuffer();
  if (!/\.xlsx$/i.test(file.name)) return parseCsv(decodeCsv(buffer));
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  const rows: string[][] = [];
  book.worksheets[0]?.eachRow((row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cells[column - 1] =
        // A numeric price is rounded to the 2 decimal places it is shown with; codes stay as typed.
        typeof cell.value === "number" && column > 1 ? cell.value.toFixed(3).replace(/0$/, "") : cell.text;
    });
    rows.push(Array.from(cells, (cell) => cell ?? ""));
  });
  return rows;
}
export function ImportDialog({ companyId, tableId, onClose }: Base) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const find = useServerFn(priceProducts);
  const saving = usePriceWrite(
    useServerFn(savePriceItems),
    companyId,
    (result) => `Preços de ${plural(result.total)} importados.`,
    onClose,
  );
  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setRows(null);
    setError("");
    if (file.size > 5 * 1024 * 1024) return setError("Use um arquivo de até 5 MB.");
    setReading(true);
    try {
      const { lines, invalid } = readPriceRows(await readSheet(file));
      if (!lines.length)
        throw new Error("Nenhuma linha com código e preço foi encontrada. Confira as colunas do arquivo.");
      if (lines.length > 2000) throw new Error("Importe no máximo 2.000 produtos por arquivo.");
      const found = await find({
        data: { companyId, id: tableId, codigos: lines.map((line) => line.codigo) },
      });
      const products = new Map(found.itens.map((item) => [item.codigo.trim().toLowerCase(), item]));
      const matched: ImportRow[] = [];
      for (const line of lines) {
        const product = products.get(line.codigo.toLowerCase());
        if (product)
          matched.push({
            produto_id: product.id,
            nome: `${product.codigo} — ${product.descricao}`,
            preco: line.preco,
            minimo: line.minimo,
            atual: product.preco_atual,
          });
        else invalid.push(`${line.codigo}: código não cadastrado`);
      }
      setRows(matched);
      setSkipped(invalid);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível ler o arquivo.");
    } finally {
      setReading(false);
    }
  }
  function submit() {
    if (!rows?.length) return setError("Escolha um arquivo com produtos cadastrados.");
    const parsed = itemsSchema.safeParse({
      companyId,
      id: tableId,
      itens: rows.map((row) => ({
        produto_id: row.produto_id,
        preco: row.preco,
        ...(row.minimo ? { quantidade_minima: row.minimo } : {}),
      })),
      motivo: "Importação de planilha",
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Confira o arquivo.");
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title="Importar preços de uma planilha"
      description="Arquivo Excel (.xlsx) ou CSV com as colunas Código e Preço e, se quiser, Quantidade mínima."
      busy={saving.isPending || reading}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <DialogButtons
          busy={saving.isPending || reading}
          label={rows?.length ? `Importar ${plural(rows.length)}` : "Importar"}
          onClose={onClose}
        />
      }
    >
      <section className="catalog-form-section">
        <div className="field">
          <label htmlFor="price-file">Arquivo</label>
          <input id="price-file" type="file" accept=".xlsx,.csv,.txt" disabled={reading || saving.isPending} onChange={(e) => void pick(e)} />
        </div>
        {reading && <LoaderCircle className="animate-spin" size={16} aria-label="Lendo o arquivo" />}
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        {rows && rows.length > 0 && (
          <ul className="price-preview" aria-label="Prévia da importação">
            {rows.slice(0, 300).map((row) => (
              <li key={row.produto_id}>
                <span>{row.nome}</span>
                <span>
                  {row.atual ? moneyText(row.atual) : "Novo"} <ArrowRight size={13} aria-label="para" />{" "}
                  <strong>{moneyText(row.preco)}</strong>
                </span>
              </li>
            ))}
          </ul>
        )}
        {skipped.length > 0 && (
          <div className="order-notice">
            <strong>{skipped.length} linha(s) não serão importadas</strong>
            <span>{skipped.slice(0, 20).join("; ")}</span>
          </div>
        )}
      </section>
    </PriceDialog>
  );
}
