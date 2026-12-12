import { Fragment, useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LoaderCircle,
  Minus,
  Percent,
  Printer,
  RefreshCw,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { categoryTree } from "@/modules/finance/calc";
import { SettleDialog, type SettleTarget } from "@/modules/finance/settle-dialog";
import { TitleDialog } from "@/modules/finance/titles-page";
import { can, type Permission } from "@/modules/foundation/navigation";
import { dateText, todayIso } from "@/modules/orders/money";
import { logoDataUrl, useLogoUrl, useSettings } from "@/modules/settings/appearance";
import { defaultPeriod } from "@/modules/settings/config";
import {
  groupLabels,
  groupTotals,
  periodShortcuts,
  shortcutOf,
  statusLabels,
  variationTone,
  type BalanceGroup,
  type BalanceSummary,
} from "./balance";
import { chartImages, CompareChart, EvolutionChart, ShareChart } from "./balance-charts";
import { buildBalancePdf, buildBalanceXlsx, type BalanceExport } from "./balance-export";
import { findReport, visaoOptions, type Report, type ReportGroup } from "./config";
import { deliverFile } from "./export";
import { moneyValue, percentText } from "./format";
import { balanceMovesOptions, balanceOptions } from "./queries";
import { ReportPicker } from "./report-picker";
import { ReportSelect, reportReset } from "./report-select";
import { balanceMoves } from "./reports.functions";
import {
  balanceGroups,
  balanceStatuses,
  type BalanceMovesInput,
  type ReportSearch,
} from "./validation";
type Props = {
  group: ReportGroup;
  search: ReportSearch;
  onSearch: (next: ReportSearch) => void;
  companyId: string;
  companyName: string;
  canExport: boolean;
  list: readonly Report[];
  permissions: readonly Permission[];
};
const oneOf = <T extends string>(list: readonly T[], value: string): T | "" =>
  (list as readonly string[]).includes(value) ? (value as T) : "";
const sections: { group: BalanceGroup; title: string; tone: string; note: string }[] = [
  { group: "receita", title: "Receitas", tone: "tone-success", note: "Recebimentos efetivamente realizados." },
  { group: "despesa", title: "Despesas", tone: "tone-danger", note: "Pagamentos efetivamente realizados." },
  {
    group: "investimento",
    title: "Investimentos",
    tone: "tone-amber",
    note: "Pagamentos em categorias marcadas como investimento, fora das despesas.",
  },
];
const moveColumns = [
  { key: "data", label: "Data" },
  { key: "descricao", label: "Descrição" },
  { key: "grupo", label: "Tipo" },
  { key: "categoria", label: "Categoria" },
  { key: "subcategoria", label: "Subcategoria" },
  { key: "conta", label: "Conta financeira" },
  { key: "parceiro", label: "Cliente ou fornecedor" },
  { key: "documento", label: "Documento de origem" },
  { key: "valor", label: "Valor realizado" },
] as const;
type MoveKey = (typeof moveColumns)[number]["key"];
const stamp = (time: number) =>
  new Date(time).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
function Variation({
  value,
  higherIsBetter,
  unit = "%",
  label,
}: {
  value: string | null;
  higherIsBetter: boolean;
  unit?: "%" | "p.p.";
  label: string;
}) {
  const tone = variationTone(value, higherIsBetter);
  if (tone === "none" || value == null)
    return <span className="balance-var">Comparativo indisponível</span>;
  const text = percentText(value.replace("-", "")).replace("%", unit === "%" ? "%" : " p.p.");
  const Icon = tone === "flat" ? Minus : value.startsWith("-") ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={`balance-var ${tone}`}>
      <Icon size={13} aria-hidden />
      <b>
        {value.startsWith("-") ? "−" : tone === "flat" ? "" : "+"}
        {text}
      </b>
      {label}
    </span>
  );
}
export function BalancePage({
  search,
  onSearch,
  companyId,
  companyName,
  canExport,
  list,
  permissions,
}: Props) {
  const report = findReport("ger-balanco");
  const notes = report?.notes ?? [];
  const today = todayIso();
  const settings = useSettings();
  const cfg = settings.empresa;
  const range = defaultPeriod(cfg.rel_periodo, today);
  const de = search.de || range.de;
  const ate = search.ate || range.ate;
  const size = search.tamanho || cfg.rel_linhas;
  const logo = useLogoUrl(cfg.rel_logo ? cfg.logo_path : "");
  const tipo = oneOf(balanceGroups, search.tipo);
  const status = oneOf(balanceStatuses, search.status);
  const comp = search.comp === "ano" ? "ano" : "anterior";
  const dg = oneOf(balanceGroups, search.dg);
  const filters = {
    de,
    ate,
    conta: search.conta,
    categoria: search.categoria,
    sub: search.sub,
    tipo,
    status,
  };
  const summary = useQuery({
    ...balanceOptions({ companyId, filters: { ...filters, visao: search.visao, comp } }),
    placeholderData: keepPreviousData,
  });
  const ordem = oneOf(
    moveColumns.map((column) => column.key),
    search.ordem,
  );
  const movesInput: BalanceMovesInput = {
    companyId,
    filters: { ...filters, dg, dr: dg ? search.dr : "", ds: dg ? search.ds : "", q: search.q },
    ordem,
    desc: ordem ? search.dir === "desc" : true,
    pagina: search.pagina,
    tamanho: size,
  };
  const moves = useQuery({ ...balanceMovesOptions(movesInput), placeholderData: keepPreviousData });
  const data = summary.data;
  const [text, setText] = useState(search.q);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [accountLabel, setAccountLabel] = useState("");
  const [working, setWorking] = useState<"" | "xlsx" | "pdf">("");
  const [file, setFile] = useState<{ blob: Blob; name: string } | null>(null);
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const [settling, setSettling] = useState<SettleTarget | null>(null);
  const charts = useRef<HTMLDivElement>(null);
  const movesRef = useRef<HTMLElement>(null);
  const exporter = useServerFn(balanceMoves);
  const update = (values: Partial<ReportSearch>) => {
    setFile(null);
    onSearch({ ...search, ...values, pagina: values.pagina ?? 1 });
  };
  useEffect(() => {
    if (text.trim() === search.q) return;
    const timer = setTimeout(() => update({ q: text.trim() }), 350);
    return () => clearTimeout(timer);
    // Only the typed text starts the search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  // Category filters come from the categories really registered for the company.
  const tree = categoryTree((data?.opcoes ?? []).map((item) => ({ ...item, status: "ativo" })));
  const rootIndex = tree.findIndex((item) => item.id === search.categoria);
  const root = tree[rootIndex];
  const subs: typeof tree = [];
  if (root)
    for (const item of tree.slice(rootIndex + 1)) {
      if (item.depth <= root.depth) break;
      subs.push(item);
    }
  const shortcut = shortcutOf(today, de, ate);
  const drill = (group: BalanceGroup, dr: string, ds: string) => {
    update({ dg: group, dr, ds, ordem: "", dir: "asc" });
    movesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const drillRoot = data?.categorias.find((item) => item.grupo === dg && item.raiz === search.dr);
  const drillSub = data?.subcategorias.find(
    (item) => item.grupo === dg && item.raiz === search.dr && item.sub === search.ds,
  );
  const drillLabel = dg
    ? [
        sections.find((item) => item.group === dg)?.title ?? "Transferências",
        search.dr ? (drillRoot?.categoria ?? "categoria") : "",
        search.ds ? (drillSub?.subcategoria ?? "sem subcategoria") : "",
      ]
        .filter(Boolean)
        .join(" › ")
    : "";
  const activeSort: MoveKey = ordem || "data";
  const activeDesc = ordem ? search.dir === "desc" : true;
  const sortBy = (key: MoveKey) =>
    update({ ordem: key, dir: activeSort === key && !activeDesc ? "desc" : "asc" });
  const period = `${dateText(de)} a ${dateText(ate)}`;
  const comparison = data
    ? `${dateText(data.anterior.de)} a ${dateText(data.anterior.ate)}`
    : "";
  const compared = comp === "ano" ? "vs. ano anterior" : "vs. período anterior";
  const applied = [
    search.conta ? `Conta financeira: ${accountLabel || "selecionada"}` : "",
    root ? `Categoria: ${root.nome}` : "",
    search.sub ? `Subcategoria: ${subs.find((item) => item.id === search.sub)?.nome ?? "selecionada"}` : "",
    tipo ? `Tipo: ${groupLabels[tipo]}` : "",
    status ? `Situação do documento: ${statusLabels[status]}` : "",
  ].filter(Boolean);
  async function build(kind: "xlsx" | "pdf") {
    if (!data) return;
    setWorking(kind);
    setFile(null);
    try {
      // Every movement of the filters, read with the export permission (the database refuses above 20.000 rows).
      const all =
        kind === "xlsx"
          ? await exporter({
              data: {
                companyId,
                filters: { ...filters, dg: "", dr: "", ds: "", q: "" },
                ordem: "data",
                desc: false,
                pagina: 1,
                tamanho: 200,
                exportar: true,
              },
            })
          : null;
      const payload: BalanceExport = {
        company: companyName,
        system: cfg.nome_sistema || "Nexo MK",
        title: "Balanço Financeiro",
        period,
        comparison: `${comparison} (${comp === "ano" ? "mesmo período do ano anterior" : "período imediatamente anterior"})`,
        generatedAt: stamp(Date.now()),
        filters: applied,
        notes,
        headerNote: cfg.rel_cabecalho,
        footerNote: cfg.rel_rodape,
        logo: kind === "pdf" && cfg.rel_logo ? await logoDataUrl(cfg.logo_path) : "",
        summary: data,
        moves: all?.rows ?? [],
        charts: kind === "pdf" ? await chartImages(charts.current) : [],
      };
      const blob = kind === "xlsx" ? await buildBalanceXlsx(payload) : await buildBalancePdf(payload);
      setFile({ blob, name: `balanco-financeiro_${de}_${ate}.${kind}` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível exportar.");
    } finally {
      setWorking("");
    }
  }
  const refresh = () => {
    void summary.refetch();
    void moves.refetch();
  };
  const result = moves.data;
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / size));
  const t = data?.totais;
  const a = data?.anterior;
  return (
    <div className="report-page balance-page">
      <div className="report-print-head">
        {logo && <img src={logo} alt="" className="report-print-logo" />}
        <strong>
          {cfg.nome_sistema} · {companyName}
        </strong>
        {cfg.rel_cabecalho && <p>{cfg.rel_cabecalho}</p>}
        <h1>Balanço Financeiro</h1>
        <p>
          Período: {period} · Gerado em: {stamp(Date.now())}
        </p>
        <p>Filtros: {applied.length ? applied.join(" · ") : "nenhum"}</p>
      </div>
      {cfg.rel_rodape && <p className="report-print-foot">{cfg.rel_rodape}</p>}
      <div className="page-heading report-noprint">
        <div>
          <div className="catalog-eyebrow">Relatórios gerenciais</div>
          <h1>Balanço Financeiro</h1>
          <p>Análise gerencial de receitas, despesas e movimentações financeiras.</p>
          <p className="balance-meta">
            <span>{companyName}</span>
            <span>Período: {period}</span>
            <span role="status">
              {summary.dataUpdatedAt
                ? `Atualizado em ${stamp(summary.dataUpdatedAt)}`
                : "Carregando dados..."}
            </span>
          </p>
        </div>
        <div className="report-actions">
          <Button variant="outline" disabled={summary.isFetching} onClick={refresh}>
            <RefreshCw className={summary.isFetching ? "animate-spin" : undefined} />
            Atualizar
          </Button>
          {canExport && (
            <>
              <Button
                variant={cfg.rel_formato === "xlsx" ? "default" : "outline"}
                disabled={!!working || !data}
                onClick={() => build("xlsx")}
              >
                {working === "xlsx" ? <LoaderCircle className="animate-spin" /> : <FileSpreadsheet />}
                Excel
              </Button>
              <Button
                variant={cfg.rel_formato === "pdf" ? "default" : "outline"}
                disabled={!!working || !data}
                onClick={() => build("pdf")}
              >
                {working === "pdf" ? <LoaderCircle className="animate-spin" /> : <FileText />}
                PDF
              </Button>
            </>
          )}
          <Button variant="outline" disabled={!data} onClick={() => window.print()}>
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
          value="ger-balanco"
          onChange={(r) => update({ r, ...reportReset, comp: "" })}
        />
        <div className="field catalog-filter">
          <label htmlFor="balance-shortcut">Atalho de período</label>
          <select
            id="balance-shortcut"
            value={shortcut}
            onChange={(e) => {
              const picked = periodShortcuts(today).find((item) => item.id === e.target.value);
              if (picked) update({ de: picked.de, ate: picked.ate });
            }}
          >
            {periodShortcuts(today).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
            <option value="personalizado">Personalizado</option>
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-from">Período inicial</label>
          <input
            id="balance-from"
            type="date"
            value={de}
            max={ate}
            onChange={(e) => e.target.value && update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-to">Período final</label>
          <input
            id="balance-to"
            type="date"
            value={ate}
            min={de}
            onChange={(e) => e.target.value && update({ ate: e.target.value })}
          />
        </div>
        <div className="field catalog-filter order-partner-filter">
          <label htmlFor="balance-account">Conta financeira</label>
          <ReportPicker
            id="balance-account"
            companyId={companyId}
            source="contas"
            value={search.conta}
            label="Conta financeira"
            onChange={(conta) => update({ conta })}
            onLabel={setAccountLabel}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-category">Categoria financeira</label>
          <select
            id="balance-category"
            value={root ? search.categoria : ""}
            onChange={(e) => update({ categoria: e.target.value, sub: "", dg: "", dr: "", ds: "" })}
          >
            <option value="">Todas</option>
            {(["receita", "despesa", "transferencia"] as const).map((type) => (
              <optgroup
                key={type}
                label={type === "receita" ? "Receitas" : type === "despesa" ? "Despesas" : "Transferências"}
              >
                {tree
                  .filter((item) => item.depth === 0 && item.tipo === type)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                      {item.investimento ? " (investimento)" : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-sub">Subcategoria</label>
          <select
            id="balance-sub"
            value={subs.some((item) => item.id === search.sub) ? search.sub : ""}
            disabled={!subs.length}
            onChange={(e) => update({ sub: e.target.value, dg: "", dr: "", ds: "" })}
          >
            <option value="">{root ? "Todas" : "Escolha uma categoria"}</option>
            {subs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.path.slice((root?.path.length ?? 0) + 3)}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-type">Tipo de movimentação</label>
          <select
            id="balance-type"
            value={tipo}
            onChange={(e) => update({ tipo: e.target.value, dg: "", dr: "", ds: "" })}
          >
            <option value="">Todos</option>
            {balanceGroups.map((group) => (
              <option key={group} value={group}>
                {groupLabels[group]}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-status">Situação do documento</label>
          <select id="balance-status" value={status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">Todas</option>
            {balanceStatuses.map((item) => (
              <option key={item} value={item}>
                {statusLabels[item]}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="balance-compare">Comparar com</label>
          <select id="balance-compare" value={comp} onChange={(e) => update({ comp: e.target.value })}>
            <option value="anterior">Período anterior</option>
            <option value="ano">Mesmo período do ano anterior</option>
          </select>
        </div>
      </div>
      {status && (
        <p className="order-hint dash-state report-noprint">
          Com a situação do documento escolhida, as transferências ficam fora, pois não têm documento.
        </p>
      )}
      {summary.isError && (
        <p className="error-message" role="alert">
          {summary.error.message}
        </p>
      )}
      {summary.isPending && (
        <div className="catalog-empty" role="status">
          <LoaderCircle className="animate-spin" size={24} />
        </div>
      )}
      {data && t && a && (
        <div aria-busy={summary.isFetching}>
          <section className="metrics-grid balance-kpis" aria-label="Indicadores principais">
            <div className="metric tone-success">
              <div className="metric-top">
                <span>Total de Receitas</span>
                <TrendingUp className="metric-icon" size={32} aria-hidden />
              </div>
              <div className="metric-value">{moneyValue(t.receitas)}</div>
              <Variation value={a.var_receitas} higherIsBetter label={compared} />
            </div>
            <div className="metric tone-danger">
              <div className="metric-top">
                <span>Total de Despesas</span>
                <TrendingDown className="metric-icon" size={32} aria-hidden />
              </div>
              <div className="metric-value">{moneyValue(t.despesas)}</div>
              <Variation value={a.var_despesas} higherIsBetter={false} label={compared} />
            </div>
            <div className="metric tone-blue">
              <div className="metric-top">
                <span>Resultado Financeiro</span>
                <Scale className="metric-icon" size={32} aria-hidden />
              </div>
              <div className={`metric-value${t.resultado.startsWith("-") ? " balance-negative" : ""}`}>
                {moneyValue(t.resultado)}
              </div>
              <Variation value={a.var_resultado} higherIsBetter label={compared} />
            </div>
            <div className="metric tone-violet">
              <div className="metric-top">
                <span>Margem Financeira</span>
                <Percent className="metric-icon" size={32} aria-hidden />
              </div>
              <div className={`metric-value${t.margem?.startsWith("-") ? " balance-negative" : ""}`}>
                {t.margem == null ? "Não aplicável" : percentText(t.margem)}
              </div>
              {t.margem == null ? (
                <span className="balance-var">Sem receitas no período</span>
              ) : (
                <Variation value={a.dif_margem} higherIsBetter unit="p.p." label={compared} />
              )}
            </div>
          </section>
          <p className="balance-result-note">
            O resultado é a diferença entre receitas e despesas realizadas, antes da análise separada
            dos investimentos ({moneyValue(t.investimentos)} no período
            {t.investimentos_pct != null && `, ${percentText(t.investimentos_pct)} das receitas`}).
            {a.disponivel
              ? ` Comparado com ${comparison}.`
              : ` Não há movimentações em ${comparison} para comparar.`}
          </p>
          <div className="balance-charts" ref={charts}>
            <CompareChart data={data} />
            <EvolutionChart
              data={data}
              action={
                <select
                  className="balance-inline-select report-noprint"
                  aria-label="Agrupar evolução por"
                  value={data.visao}
                  onChange={(e) => update({ visao: e.target.value as ReportSearch["visao"] })}
                >
                  {visaoOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.value === "day" ? "Dia" : option.value === "week" ? "Semana" : "Mês"}
                    </option>
                  ))}
                </select>
              }
            />
            <ShareChart title="Distribuição das Receitas" data={data} group="receita" />
            <ShareChart title="Distribuição das Despesas" data={data} group="despesa" />
          </div>
          {sections.map((section) => {
            const roots = data.categorias.filter((item) => item.grupo === section.group);
            const total = t[groupTotals[section.group]];
            const count =
              section.group === "receita"
                ? t.qtd_receitas
                : section.group === "despesa"
                  ? t.qtd_despesas
                  : t.qtd_investimentos;
            return (
              <section
                key={section.group}
                className={`balance-card balance-group ${section.tone}`}
                aria-label={section.title}
              >
                <div className="section-heading">
                  <div>
                    <h2>{section.title}</h2>
                    <p>{section.note}</p>
                  </div>
                  <div className="balance-group-total">
                    <strong>{moneyValue(total)}</strong>
                    <span>
                      {count} {count === 1 ? "movimentação" : "movimentações"}
                      {section.group === "investimento" &&
                        t.investimentos_pct != null &&
                        ` · ${percentText(t.investimentos_pct)} das receitas`}
                    </span>
                  </div>
                </div>
                {roots.length ? (
                  <div className="data-table-wrap">
                    <table className="data-table balance-table">
                      <thead>
                        <tr>
                          <th>Categoria / subcategoria</th>
                          <th className="order-num">Movimentações</th>
                          <th className="order-num">Valor realizado</th>
                          <th className="order-num">
                            % {section.group === "investimento" ? "dos investimentos" : `das ${section.title.toLowerCase()}`}
                          </th>
                          <th className="order-num">Período comparado</th>
                          <th className="order-num">Variação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {roots.map((item) => {
                          const key = `${section.group}:${item.raiz}`;
                          const children = data.subcategorias.filter(
                            (sub) =>
                              sub.grupo === section.group && sub.raiz === item.raiz && sub.sub !== "-",
                          );
                          const direct = data.subcategorias.find(
                            (sub) =>
                              sub.grupo === section.group && sub.raiz === item.raiz && sub.sub === "-",
                          );
                          const open = !collapsed[key];
                          return (
                            <Fragment key={key}>
                              <tr className="balance-root">
                                <td>
                                  <span className="balance-name">
                                    {children.length ? (
                                      <button
                                        type="button"
                                        className="balance-toggle report-noprint"
                                        aria-expanded={open}
                                        aria-label={`${open ? "Recolher" : "Expandir"} ${item.categoria}`}
                                        onClick={() => setCollapsed((prev) => ({ ...prev, [key]: open }))}
                                      >
                                        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                      </button>
                                    ) : (
                                      <span className="balance-toggle" />
                                    )}
                                    <button
                                      type="button"
                                      className="balance-link"
                                      title="Ver as movimentações desta categoria"
                                      onClick={() => drill(section.group, item.raiz, "")}
                                    >
                                      {item.categoria}
                                    </button>
                                  </span>
                                  <span
                                    className="balance-bar"
                                    style={{ width: `${Math.max(0, Math.min(100, Number(item.pct ?? 0)))}%` }}
                                  />
                                </td>
                                <td className="order-num">{item.qtd}</td>
                                <td className="order-num">{moneyValue(item.valor)}</td>
                                <td className="order-num">{item.pct ? percentText(item.pct) : "—"}</td>
                                <td className="order-num">
                                  {item.anterior == null ? "Indisponível" : moneyValue(item.anterior)}
                                </td>
                                <td className="order-num">
                                  <Variation
                                    value={item.var}
                                    higherIsBetter={section.group === "receita"}
                                    label=""
                                  />
                                </td>
                              </tr>
                              {open &&
                                [...children, ...(children.length && direct ? [direct] : [])].map((sub) => (
                                  <tr key={sub.sub} className="balance-sub">
                                    <td>
                                      <button
                                        type="button"
                                        className="balance-link"
                                        title="Ver as movimentações desta subcategoria"
                                        onClick={() => drill(section.group, item.raiz, sub.sub)}
                                      >
                                        {sub.subcategoria ?? "Lançado direto na categoria"}
                                      </button>
                                    </td>
                                    <td className="order-num">{sub.qtd}</td>
                                    <td className="order-num">{moneyValue(sub.valor)}</td>
                                    <td className="order-num">{sub.pct ? percentText(sub.pct) : "—"}</td>
                                    <td />
                                    <td />
                                  </tr>
                                ))}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="balance-empty">Nenhuma movimentação realizada neste grupo.</p>
                )}
              </section>
            );
          })}
          <section className="balance-card balance-group balance-transfers" aria-label="Transferências">
            <div className="section-heading">
              <div>
                <h2>Transferências entre contas próprias</h2>
                <p>Não são receita nem despesa e não alteram o resultado financeiro.</p>
              </div>
              <div className="balance-group-total">
                <strong>{moneyValue(t.transferencias)}</strong>
                <span>
                  {t.qtd_transferencias}{" "}
                  {t.qtd_transferencias === 1 ? "transferência" : "transferências"}
                </span>
              </div>
            </div>
            {data.transferencias.length ? (
              <div className="data-table-wrap">
                <table className="data-table balance-table">
                  <thead>
                    <tr>
                      <th>Conta de origem</th>
                      <th>Conta de destino</th>
                      <th className="order-num">Transferências</th>
                      <th className="order-num">Valor transferido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transferencias.map((item) => (
                      <tr key={`${item.origem}>${item.destino}`}>
                        <td>{item.origem}</td>
                        <td>{item.destino}</td>
                        <td className="order-num">{item.qtd}</td>
                        <td className="order-num">{moneyValue(item.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="balance-empty">Nenhuma transferência no período.</p>
            )}
            {!!data.transferencias.length && (
              <button
                type="button"
                className="balance-link report-noprint"
                onClick={() => drill("transferencia", "", "")}
              >
                Ver as transferências do período
              </button>
            )}
          </section>
        </div>
      )}
      <section className="balance-card balance-moves" aria-label="Movimentações" ref={movesRef}>
        <div className="section-heading">
          <div>
            <h2>Movimentações{drillLabel ? ` — ${drillLabel}` : ""}</h2>
            <p>
              {drillLabel
                ? "Lançamentos que compõem o valor selecionado."
                : "Clique em uma categoria ou subcategoria para ver só os lançamentos dela."}
            </p>
          </div>
          {dg && (
            <Button
              variant="outline"
              size="sm"
              className="report-noprint"
              onClick={() => update({ dg: "", dr: "", ds: "" })}
            >
              <X />
              Ver todas
            </Button>
          )}
        </div>
        <label className="catalog-search balance-search report-noprint">
          <Search size={15} />
          <input
            aria-label="Pesquisar movimentações"
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
            placeholder="Pesquisar por descrição, cliente, fornecedor, documento, categoria ou conta"
          />
        </label>
        {moves.isError && (
          <p className="error-message" role="alert">
            {moves.error.message}
          </p>
        )}
        <div className="data-table-wrap catalog-table-wrap" aria-busy={moves.isFetching}>
          <table className="data-table catalog-table report-table">
            <thead>
              <tr>
                {moveColumns.map((column) => (
                  <th
                    key={column.key}
                    className={column.key === "valor" ? "order-num" : undefined}
                    aria-sort={
                      activeSort === column.key ? (activeDesc ? "descending" : "ascending") : undefined
                    }
                  >
                    <button type="button" className="report-sort" onClick={() => sortBy(column.key)}>
                      {column.label}
                      {activeSort === column.key &&
                        (activeDesc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result?.rows.map((row) => (
                <tr key={row.id}>
                  <td>{dateText(row.data)}</td>
                  <td className="balance-wrap">{row.descricao}</td>
                  <td>
                    <span className={`balance-tag ${row.grupo}`}>
                      {groupLabels[row.grupo]}
                      {row.estorno ? " (estorno)" : ""}
                    </span>
                  </td>
                  <td>{row.categoria}</td>
                  <td>{row.subcategoria || "—"}</td>
                  <td>{row.conta}</td>
                  <td>{row.parceiro || "—"}</td>
                  <td>
                    {row.titulo_id && row.titulo_tipo && can(permissions, `contas-${row.titulo_tipo}`) ? (
                      <button
                        type="button"
                        className="order-number-link"
                        title="Abrir o documento financeiro"
                        onClick={() => setOpenTitle(row.titulo_id)}
                      >
                        {row.documento}
                      </button>
                    ) : (
                      row.documento
                    )}
                  </td>
                  <td className={`order-num${row.valor.startsWith("-") ? " balance-negative" : ""}`}>
                    {moneyValue(row.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
            {cfg.rel_totais && !!result?.rows.length && (
              <tfoot>
                {balanceGroups
                  .filter((group) => (dg ? group === dg : Number(result.totals[groupTotals[group]]) !== 0))
                  .map((group) => (
                    <tr key={group}>
                      <td colSpan={8}>
                        Total de {groupLabels[group].toLowerCase()}s nos {result.total} registros
                      </td>
                      <td className="order-num">{moneyValue(result.totals[groupTotals[group]])}</td>
                    </tr>
                  ))}
              </tfoot>
            )}
          </table>
          {moves.isPending && (
            <div className="catalog-empty" role="status">
              <LoaderCircle className="animate-spin" size={24} />
            </div>
          )}
          {result && !result.rows.length && (
            <div className="catalog-empty">
              <FolderOpen size={34} />
              <h2>Nenhuma movimentação para os filtros informados</h2>
            </div>
          )}
        </div>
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
                  onChange={(e) => update({ tamanho: Number(e.target.value) as ReportSearch["tamanho"] })}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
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
      </section>
      <section className="report-notes" aria-label="Regras de cálculo">
        <h2>Regras de cálculo</h2>
        <ul>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>
      {openTitle && (
        <TitleDialog
          companyId={companyId}
          id={openTitle}
          permissions={permissions}
          onSettle={setSettling}
          onClose={() => {
            setOpenTitle(null);
            refresh();
          }}
        />
      )}
      {settling && (
        <SettleDialog
          companyId={companyId}
          target={settling}
          onClose={() => {
            setSettling(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}
