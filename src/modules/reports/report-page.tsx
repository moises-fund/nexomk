import { useState } from "react";
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LoaderCircle,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AccessDenied } from "@/components/shared/states";
import { foundationOptions } from "@/modules/foundation/queries";
import { defaultPeriod } from "@/modules/settings/config";
import { logoDataUrl, useLogoUrl, useSettings } from "@/modules/settings/appearance";
import { can } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { dateText, todayIso } from "@/modules/orders/money";
import {
  reportGroups,
  reportsOf,
  sortableKeys,
  visaoOptions,
  type FilterKey,
  type Report,
  type ReportGroup,
} from "./config";
import { buildPdf, buildXlsx, deliverFile, type ExportData } from "./export";
import { cellText, numeric } from "./format";
import { reportOptionsFor } from "./queries";
import { BalancePage } from "./balance-page";
import { ReportPicker, type PickerSource } from "./report-picker";
import { ReportSelect, reportReset } from "./report-select";
import { runReport } from "./reports.functions";
import type { ReportSearch, RunInput } from "./validation";
type Props = {
  group: ReportGroup;
  search: ReportSearch;
  onSearch: (next: ReportSearch) => void;
};
const pickers: {
  key: FilterKey;
  field: "cliente" | "fornecedor" | "produto" | "categoria" | "conta";
  label: string;
  source: PickerSource;
}[] = [
  { key: "cliente", field: "cliente", label: "Cliente", source: "clientes" },
  { key: "fornecedor", field: "fornecedor", label: "Fornecedor", source: "fornecedores" },
  { key: "produto", field: "produto", label: "Produto", source: "produtos" },
  { key: "categoria", field: "categoria", label: "Categoria", source: "categorias" },
  {
    key: "categoriaFin",
    field: "categoria",
    label: "Categoria financeira",
    source: "categorias-financeiras",
  },
  { key: "conta", field: "conta", label: "Conta bancária", source: "contas" },
];
export function ReportGroupPage(props: Props) {
  const { data } = useSuspenseQuery(foundationOptions());
  const module = reportGroups[props.group].module;
  if (!data.company) return <CompanyPage />;
  if (!can(data.permissions, module)) return <AccessDenied />;
  const list = reportsOf(props.group);
  const scope = {
    companyId: data.company.id,
    companyName: data.company.nome_fantasia || data.company.razao_social,
    canExport: can(data.permissions, module, "exportar"),
  };
  if (list.find((item) => item.id === props.search.r)?.view === "balanco")
    return <BalancePage {...props} {...scope} list={list} permissions={data.permissions} />;
  return (
    <ReportView
      {...props}
      companyId={data.company.id}
      companyName={data.company.nome_fantasia || data.company.razao_social}
      canExport={can(data.permissions, module, "exportar")}
    />
  );
}
function ReportView({
  group,
  search,
  onSearch,
  companyId,
  companyName,
  canExport,
}: Props & { companyId: string; companyName: string; canExport: boolean }) {
  const list = reportsOf(group);
  const report: Report = list.find((item) => item.id === search.r) ?? list[0]!;
  const has = (key: FilterKey) => report.filters.includes(key);
  const today = todayIso();
  // Company defaults: period, page size, totals, export format, header and footer.
  const settings = useSettings();
  const cfg = settings.empresa;
  const range = defaultPeriod(cfg.rel_periodo, today);
  const de = search.de || range.de;
  const ate = search.ate || range.ate;
  const size = search.tamanho || cfg.rel_linhas;
  const logo = useLogoUrl(cfg.rel_logo ? cfg.logo_path : "");
  const visao = report.fixed?.visao ?? search.visao;
  const sortable = sortableKeys(report);
  const ordem = sortable.includes(search.ordem) ? search.ordem : "";
  const filters = {
    de,
    ate,
    visao,
    cliente: has("cliente") ? search.cliente : "",
    fornecedor: has("fornecedor") ? search.fornecedor : "",
    produto: has("produto") ? search.produto : "",
    categoria: has("categoria") || has("categoriaFin") ? search.categoria : "",
    conta: has("conta") ? search.conta : "",
    status: has("status") ? search.status : "",
  };
  const input: RunInput = {
    companyId,
    report: report.id,
    filters,
    ordem,
    desc: search.dir === "desc",
    pagina: search.pagina,
    tamanho: size,
  };
  const missing = report.required === "produto" && !filters.produto;
  const query = useQuery({
    ...reportOptionsFor(input),
    enabled: !missing,
    placeholderData: keepPreviousData,
  });
  const result = missing ? undefined : query.data;
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<"" | "xlsx" | "pdf">("");
  const [file, setFile] = useState<{ blob: Blob; name: string } | null>(null);
  const exporter = useServerFn(runReport);
  const update = (values: Partial<ReportSearch>) => {
    setFile(null);
    onSearch({ ...search, ...values, pagina: values.pagina ?? 1 });
  };
  const activeSort = ordem || report.sort.key;
  const activeDesc = ordem ? search.dir === "desc" : !!report.sort.desc;
  const sortBy = (key: string) =>
    update({ ordem: key, dir: activeSort === key && !activeDesc ? "desc" : "asc" });
  const period = has("periodo") ? `${dateText(de)} a ${dateText(ate)}` : "posição atual";
  const applied = [
    has("visao") ? `Visão: ${visaoOptions.find((o) => o.value === visao)?.label}` : "",
    ...pickers
      .filter((p) => has(p.key) && filters[p.field])
      .map((p) => `${p.label}: ${labels[p.key] || "selecionado"}`),
    filters.status
      ? `${report.statusLabel ?? "Status"}: ${report.statusOptions?.find((o) => o.value === filters.status)?.label ?? filters.status}`
      : "",
  ].filter(Boolean);
  const generatedAt = () =>
    new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  async function build(kind: "xlsx" | "pdf") {
    setWorking(kind);
    setFile(null);
    try {
      // The export reads every row of the report (the database refuses above 20.000 rows).
      const all = await exporter({ data: { ...input, pagina: 1, exportar: true } });
      const data: ExportData = {
        company: companyName,
        title: report.title,
        period,
        filters: applied,
        notes: report.notes ?? [],
        columns: report.columns,
        rows: all.rows,
        totals: cfg.rel_totais ? all.totals : {},
        system: cfg.nome_sistema,
        headerNote: cfg.rel_cabecalho,
        footerNote: cfg.rel_rodape,
        logo: kind === "pdf" && cfg.rel_logo ? await logoDataUrl(cfg.logo_path) : "",
        total: all.total,
        visao,
        generatedAt: generatedAt(),
      };
      const blob = kind === "xlsx" ? await buildXlsx(data) : await buildPdf(data);
      setFile({ blob, name: `${report.id}_${de}_${ate}.${kind}` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível exportar.");
    } finally {
      setWorking("");
    }
  }
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / size));
  const totals = result?.totals ?? {};
  const showTotals = cfg.rel_totais && !!result?.rows.length && report.columns.some((c) => totals[c.key] != null);
  return (
    <div className="report-page">
      <div className="report-print-head">
        {logo && <img src={logo} alt="" className="report-print-logo" />}
        <strong>
          {cfg.nome_sistema} · {companyName}
        </strong>
        {cfg.rel_cabecalho && <p>{cfg.rel_cabecalho}</p>}
        <h1>{report.title}</h1>
        <p>
          Período: {period} · Gerado em: {generatedAt()}
        </p>
        <p>Filtros: {applied.length ? applied.join(" · ") : "nenhum"}</p>
        {result && (
          <p>
            {result.total} registros · página {search.pagina} de {pages}
          </p>
        )}
      </div>
      {cfg.rel_rodape && <p className="report-print-foot">{cfg.rel_rodape}</p>}
      <div className="page-heading report-noprint">
        <div>
          <div className="catalog-eyebrow">Relatórios</div>
          <h1>{reportGroups[group].title}</h1>
          <p>{report.description}</p>
        </div>
        <div className="report-actions">
          {canExport && (
            <>
              <Button
                variant={cfg.rel_formato === "xlsx" ? "default" : "outline"}
                disabled={!!working || missing}
                onClick={() => build("xlsx")}
              >
                {working === "xlsx" ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <FileSpreadsheet />
                )}
                Excel
              </Button>
              <Button
                variant={cfg.rel_formato === "pdf" ? "default" : "outline"}
                disabled={!!working || missing}
                onClick={() => build("pdf")}
              >
                {working === "pdf" ? <LoaderCircle className="animate-spin" /> : <FileText />}
                PDF
              </Button>
            </>
          )}
          <Button variant="outline" disabled={missing} onClick={() => window.print()}>
            <Printer />
            Imprimir
          </Button>
        </div>
      </div>
      {file && (
        <div className="report-file report-noprint" role="status">
          <span>Arquivo pronto: {file.name}</span>
          <Button size="sm" onClick={() => void deliverFile(file.blob, file.name)}>
            <Download />
            Baixar arquivo
          </Button>
        </div>
      )}
      <div className="catalog-toolbar report-noprint">
        <ReportSelect
          list={list}
          value={report.id}
          onChange={(r) => update({ r, ...reportReset })}
        />
        {has("periodo") && (
          <>
            <div className="field catalog-filter">
              <label htmlFor="report-from">{report.periodLabel ?? "Período"} de</label>
              <input
                id="report-from"
                type="date"
                value={de}
                max={ate}
                onChange={(e) => e.target.value && update({ de: e.target.value })}
              />
            </div>
            <div className="field catalog-filter">
              <label htmlFor="report-to">até</label>
              <input
                id="report-to"
                type="date"
                value={ate}
                min={de}
                onChange={(e) => e.target.value && update({ ate: e.target.value })}
              />
            </div>
          </>
        )}
        {has("visao") && (
          <div className="field catalog-filter">
            <label htmlFor="report-view">Visão</label>
            <select
              id="report-view"
              value={visao}
              onChange={(e) => update({ visao: e.target.value as ReportSearch["visao"] })}
            >
              {visaoOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {pickers
          .filter((picker) => has(picker.key))
          .map((picker) => (
            <div className="field catalog-filter order-partner-filter" key={picker.key}>
              <label htmlFor={`report-${picker.key}`}>
                {picker.label}
                {report.required === picker.key ? " *" : ""}
              </label>
              <ReportPicker
                id={`report-${picker.key}`}
                companyId={companyId}
                source={picker.source}
                value={search[picker.field]}
                label={picker.label}
                onChange={(value) => update({ [picker.field]: value })}
                onLabel={(label) =>
                  setLabels((prev) =>
                    prev[picker.key] === label ? prev : { ...prev, [picker.key]: label },
                  )
                }
              />
            </div>
          ))}
        {has("status") && (
          <div className="field catalog-filter">
            <label htmlFor="report-status">{report.statusLabel ?? "Status"}</label>
            <select
              id="report-status"
              value={filters.status}
              onChange={(e) => update({ status: e.target.value })}
            >
              <option value="">Todos</option>
              {report.statusOptions?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {query.isError && !missing && (
        <p className="error-message" role="alert">
          {query.error.message}
        </p>
      )}
      {missing && (
        <p className="order-hint dash-state">Selecione um produto para gerar este relatório.</p>
      )}
      {result && !!report.cards?.length && (
        <section className="metrics-grid report-cards" aria-label="Indicadores do relatório">
          {report.cards.map((card) => (
            <div className="metric" key={card.key}>
              <div className="metric-top">
                <span>{card.label}</span>
              </div>
              <div className="metric-value">
                {cellText(
                  { key: card.key, label: card.label, type: card.type },
                  totals[card.key] ?? "0",
                  visao,
                )}
              </div>
            </div>
          ))}
        </section>
      )}
      {!missing && (
        <div className="data-table-wrap catalog-table-wrap" aria-busy={query.isFetching}>
          <table className="data-table catalog-table report-table">
            <thead>
              <tr>
                {report.columns.map((column) => (
                  <th
                    key={column.key}
                    className={numeric(column) ? "order-num" : undefined}
                    aria-sort={
                      activeSort === column.key
                        ? activeDesc
                          ? "descending"
                          : "ascending"
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      className="report-sort"
                      onClick={() => sortBy(column.key)}
                    >
                      {column.label}
                      {activeSort === column.key &&
                        (activeDesc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result?.rows.map((row, index) => (
                <tr key={row["id"] ?? row["periodo"] ?? row["status"] ?? index}>
                  {report.columns.map((column) => {
                    const text = cellText(column, row[column.key], visao);
                    const id = row["id"];
                    return (
                      <td key={column.key} className={numeric(column) ? "order-num" : undefined}>
                        {column.order && id ? (
                          <Link
                            to={
                              column.order === "saida"
                                ? "/pedidos/saida/$id"
                                : "/pedidos/entrada/$id"
                            }
                            params={{ id }}
                            className="order-number-link"
                            title="Abrir pedido"
                          >
                            {text}
                          </Link>
                        ) : (
                          text
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            {showTotals && (
              <tfoot>
                <tr>
                  {report.columns.map((column, index) => (
                    <td key={column.key} className={numeric(column) ? "order-num" : undefined}>
                      {totals[column.key] != null
                        ? cellText(column, totals[column.key], visao)
                        : index === 0
                          ? "Totais"
                          : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
          {query.isPending && (
            <div className="catalog-empty" role="status">
              <LoaderCircle className="animate-spin" size={24} />
            </div>
          )}
          {result && !result.rows.length && (
            <div className="catalog-empty">
              <FolderOpen size={34} />
              <h2>Nenhum registro para os filtros informados</h2>
            </div>
          )}
        </div>
      )}
      {result && (
        <div className="catalog-pagination report-noprint">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {result.total ? (search.pagina - 1) * size + 1 : 0}–
              {Math.min(search.pagina * size, result.total)} de {result.total}
            </span>
            <label className="catalog-page-size">
              Por página
              <select
                aria-label="Registros por página"
                value={size}
                onChange={(e) =>
                  update({ tamanho: Number(e.target.value) as ReportSearch["tamanho"] })
                }
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
            {query.isFetching && (
              <LoaderCircle size={14} className="animate-spin" aria-label="Atualizando" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Página anterior"
              title="Página anterior"
              disabled={search.pagina <= 1}
              onClick={() => update({ pagina: search.pagina - 1 })}
            >
              <ChevronLeft />
            </Button>
            <span>
              Página {Math.min(search.pagina, pages)} de {pages}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Próxima página"
              title="Próxima página"
              disabled={search.pagina >= pages}
              onClick={() => update({ pagina: search.pagina + 1 })}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
      {!!report.notes?.length && (
        <section className="report-notes" aria-label="Regras de cálculo">
          <h2>Regras de cálculo</h2>
          <ul>
            {report.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
