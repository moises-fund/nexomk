import { defaultPeriod } from "@/modules/settings/config";
import { useSettings } from "@/modules/settings/appearance";
import { useSuspenseQuery, useQuery, keepPreviousData } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { LoaderCircle } from "lucide-react";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { AccessDenied } from "@/components/shared/states";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { addDays, addMonths, todayIso } from "@/modules/orders/money";
import { reportGroups, type ReportGroup } from "./config";
import { autoVisao, moneyValue, periodText, type Row } from "./format";
import { reportBatchOptions } from "./queries";
import type { ReportResult } from "./reports.functions";
import type { HomeSearch } from "./validation";
const empty = {
  de: "",
  ate: "",
  visao: "month" as const,
  cliente: "",
  fornecedor: "",
  produto: "",
  categoria: "",
  conta: "",
  status: "",
};
// Open installments are counted whatever their due date.
const always = { de: "2000-01-01", ate: "2999-12-31" };
const number = (value: string | null | undefined) => Number(value ?? 0);
const moneyTick = (value: number) => value.toLocaleString("pt-BR", { notation: "compact" });
const moneyTip = (value: unknown) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Target = { group: ReportGroup; r: string };
function ReportLink({
  target,
  de,
  ate,
  children,
  className,
}: {
  target: Target;
  de: string;
  ate: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      to={reportGroups[target.group].path}
      search={{ r: target.r, de, ate }}
      className={className}
    >
      {children}
    </Link>
  );
}
function Panel({
  title,
  target,
  de,
  ate,
  has,
  children,
}: {
  title: string;
  target: Target;
  de: string;
  ate: string;
  has: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="report-panel">
      <div className="section-heading">
        <h2>{title}</h2>
        <ReportLink target={target} de={de} ate={ate} className="order-number-link">
          Abrir relatório
        </ReportLink>
      </div>
      {has ? children : <p className="order-hint dash-state">Sem dados neste período.</p>}
    </section>
  );
}
function Series({
  rows,
  visao,
  series,
}: {
  rows: Row[];
  visao: "day" | "week" | "month";
  series: { key: string; label: string; color: string }[];
}) {
  const config = Object.fromEntries(
    series.map((s) => [s.key, { label: s.label, color: s.color }]),
  ) satisfies ChartConfig;
  const data = rows.map((row) => ({
    label: periodText(row["periodo"] ?? "", visao),
    ...Object.fromEntries(series.map((s) => [s.key, number(row[s.key])])),
  }));
  const Chart = series.length > 1 ? BarChart : LineChart;
  return (
    <ChartContainer config={config} className="dash-chart">
      <Chart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis width={56} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
        <Tooltip
          formatter={(value, name) => [moneyTip(value), config[name as string]?.label ?? name]}
        />
        {series.map((s) =>
          series.length > 1 ? (
            <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={2} />
          ) : (
            <Line
              key={s.key}
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              dot={false}
            />
          ),
        )}
      </Chart>
    </ChartContainer>
  );
}
function Ranking({
  rows,
  name,
  value,
  color,
}: {
  rows: Row[];
  name: string;
  value: string;
  color: string;
}) {
  const config = { [value]: { label: "Valor", color } } satisfies ChartConfig;
  const data = rows.map((row) => ({ label: row[name] ?? "—", [value]: number(row[value]) }));
  return (
    <ChartContainer config={config} className="dash-chart">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={moneyTick} />
        <YAxis type="category" dataKey="label" width={130} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v) => [moneyTip(v), "Valor"]} />
        <Bar dataKey={value} fill={`var(--color-${value})`} radius={2} />
      </BarChart>
    </ChartContainer>
  );
}
export function ReportsHome({
  search,
  onSearch,
}: {
  search: HomeSearch;
  onSearch: (next: HomeSearch) => void;
}) {
  const { data: account } = useSuspenseQuery(foundationOptions());
  const today = todayIso();
  const range = defaultPeriod(useSettings().empresa.rel_periodo, today);
  const de = search.de || range.de;
  const ate = search.ate || range.ate;
  const visao = autoVisao(de, ate);
  const period = { ...empty, de, ate, visao };
  const companyId = account.company?.id ?? "";
  const items = [
    { source: "vendas-periodo", filters: period, ordem: "periodo", tamanho: 200 },
    { source: "compras-periodo", filters: period, ordem: "periodo", tamanho: 200 },
    { source: "ger-resultado", filters: period, ordem: "periodo", tamanho: 200 },
    { source: "pagar-parcelas", filters: { ...empty, ...always, status: "vencido" } },
    { source: "receber-parcelas", filters: { ...empty, ...always, status: "vencido" } },
    { source: "pagar-parcelas", filters: { ...empty, ...always, status: "a_vencer" } },
    { source: "receber-parcelas", filters: { ...empty, ...always, status: "a_vencer" } },
    { source: "estoque-posicao", filters: empty },
    { source: "estoque-posicao", filters: { ...empty, status: "estoque_baixo" } },
    { source: "fluxo-conta", filters: period },
    { source: "pagar-categoria", filters: period, ordem: "total", desc: true, tamanho: 6 },
    { source: "receber-categoria", filters: period, ordem: "total", desc: true, tamanho: 6 },
    { source: "vendas-produto", filters: period, ordem: "posicao", tamanho: 6 },
    { source: "estoque-evolucao", filters: period, ordem: "periodo", tamanho: 200 },
  ];
  const query = useQuery({
    ...reportBatchOptions({ companyId, items }),
    enabled: !!companyId,
    placeholderData: keepPreviousData,
  });
  if (!account.company) return <CompanyPage />;
  if (!can(account.permissions, "relatorios")) return <AccessDenied />;
  const at = (index: number): ReportResult | null => query.data?.[index] ?? null;
  const [
    vendas,
    compras,
    resultado,
    pagarVenc,
    receberVenc,
    pagarAbrir,
    receberAbrir,
    estoque,
    baixo,
    contas,
    despesas,
    receitas,
    produtos,
    evolucao,
  ] = items.map((_, index) => at(index));
  type Card = { title: string; value: string; note: string; target: Target; alert?: boolean };
  const cards: Card[] = [];
  if (vendas)
    cards.push({
      title: "Total vendido",
      value: moneyValue(vendas.totals["valor"] ?? "0"),
      note: `${vendas.totals["pedidos"] ?? 0} pedidos concluídos`,
      target: { group: "vendas", r: "vendas-periodo" },
    });
  if (compras)
    cards.push({
      title: "Total comprado",
      value: moneyValue(compras.totals["valor"] ?? "0"),
      note: `${compras.totals["pedidos"] ?? 0} pedidos concluídos`,
      target: { group: "compras", r: "compras-periodo" },
    });
  if (resultado) {
    cards.push({
      title: "Receitas recebidas",
      value: moneyValue(resultado.totals["receitas"] ?? "0"),
      note: "Realizado no período",
      target: { group: "gerenciais", r: "ger-resultado" },
    });
    cards.push({
      title: "Despesas pagas",
      value: moneyValue(resultado.totals["despesas"] ?? "0"),
      note: "Realizado no período",
      target: { group: "gerenciais", r: "ger-resultado" },
    });
  }
  if (receberVenc && pagarVenc) {
    const late = receberVenc.total + pagarVenc.total;
    cards.push({
      title: "Contas vencidas",
      value: `${late}`,
      note: `A receber ${moneyValue(receberVenc.totals["saldo"] ?? "0")} · a pagar ${moneyValue(pagarVenc.totals["saldo"] ?? "0")}`,
      target: { group: "financeiro", r: "receber-vencidas" },
      alert: late > 0,
    });
  }
  if (receberAbrir && pagarAbrir)
    cards.push({
      title: "Contas a vencer",
      value: `${receberAbrir.total + pagarAbrir.total}`,
      note: `A receber ${moneyValue(receberAbrir.totals["saldo"] ?? "0")} · a pagar ${moneyValue(pagarAbrir.totals["saldo"] ?? "0")}`,
      target: { group: "financeiro", r: "receber-a-vencer" },
    });
  if (estoque)
    cards.push({
      title: "Valor total do estoque",
      value: moneyValue(estoque.totals["valor"] ?? "0"),
      note: `${estoque.total} produtos ativos, a custo médio`,
      target: { group: "estoque", r: "estoque-valorizacao" },
    });
  if (baixo)
    cards.push({
      title: "Produtos com estoque baixo",
      value: `${baixo.total}`,
      note: "Abaixo do estoque mínimo",
      target: { group: "estoque", r: "estoque-baixo" },
      alert: baixo.total > 0,
    });
  if (contas)
    cards.push({
      title: "Saldo financeiro consolidado",
      value: moneyValue(contas.totals["saldo_final"] ?? "0"),
      note: "Soma das contas ao fim do período",
      target: { group: "fluxo-caixa", r: "fluxo-conta" },
    });
  const some = (result: ReportResult | null, key: string) =>
    !!result?.rows.some((row) => number(row[key]) !== 0);
  const month = `${today.slice(0, 8)}01`;
  const presets = [
    { label: "Este mês", de: month, ate: today },
    { label: "Últimos 30 dias", de: addDays(today, -29), ate: today },
    { label: "Últimos 3 meses", de: addMonths(month, -2), ate: today },
    { label: "Este ano", de: `${today.slice(0, 4)}-01-01`, ate: today },
  ];
  const links = { de, ate };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Relatórios</div>
          <h1>Painel de relatórios</h1>
          <p>Indicadores e gráficos do período, calculados a partir dos lançamentos reais.</p>
        </div>
        {query.isFetching && (
          <LoaderCircle className="animate-spin" size={18} aria-label="Atualizando" />
        )}
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter">
          <label htmlFor="home-from">Período de</label>
          <input
            id="home-from"
            type="date"
            value={de}
            max={ate}
            onChange={(e) => e.target.value && onSearch({ de: e.target.value, ate })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="home-to">até</label>
          <input
            id="home-to"
            type="date"
            value={ate}
            min={de}
            onChange={(e) => e.target.value && onSearch({ de, ate: e.target.value })}
          />
        </div>
        <div className="report-presets" role="group" aria-label="Períodos">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={`report-preset${preset.de === de && preset.ate === ate ? " active" : ""}`}
              onClick={() => onSearch({ de: preset.de, ate: preset.ate })}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
      {query.isError && (
        <p className="error-message" role="alert">
          {query.error.message}
        </p>
      )}
      {query.data && !cards.length && (
        <p className="order-hint dash-state">
          Seu perfil não tem acesso aos relatórios que alimentam este painel.
        </p>
      )}
      {cards.length > 0 && (
        <section className="metrics-grid dash-metrics" aria-label="Indicadores">
          {cards.map((card) => (
            <ReportLink key={card.title} target={card.target} {...links} className="metric">
              <div className="metric-top">
                <span>{card.title}</span>
              </div>
              <div className={`metric-value${card.alert ? " dash-alert" : ""}`}>{card.value}</div>
              <div className="metric-note">{card.note}</div>
            </ReportLink>
          ))}
        </section>
      )}
      <div className="report-panels">
        {resultado && (
          <Panel
            title="Receitas × despesas"
            target={{ group: "gerenciais", r: "ger-resultado" }}
            {...links}
            has={some(resultado, "receitas") || some(resultado, "despesas")}
          >
            <Series
              rows={resultado.rows}
              visao={visao}
              series={[
                { key: "receitas", label: "Receitas recebidas", color: "var(--success)" },
                { key: "despesas", label: "Despesas pagas", color: "var(--destructive)" },
              ]}
            />
          </Panel>
        )}
        {vendas && (
          <Panel
            title="Vendas ao longo do tempo"
            target={{ group: "vendas", r: "vendas-periodo" }}
            {...links}
            has={some(vendas, "valor")}
          >
            <Series
              rows={vendas.rows}
              visao={visao}
              series={[{ key: "valor", label: "Vendas", color: "var(--primary)" }]}
            />
          </Panel>
        )}
        {compras && (
          <Panel
            title="Compras ao longo do tempo"
            target={{ group: "compras", r: "compras-periodo" }}
            {...links}
            has={some(compras, "valor")}
          >
            <Series
              rows={compras.rows}
              visao={visao}
              series={[{ key: "valor", label: "Compras", color: "var(--primary)" }]}
            />
          </Panel>
        )}
        {despesas && (
          <Panel
            title="Despesas por categoria"
            target={{ group: "financeiro", r: "pagar-categoria" }}
            {...links}
            has={despesas.rows.length > 0}
          >
            <Ranking
              rows={despesas.rows}
              name="categoria"
              value="total"
              color="var(--destructive)"
            />
          </Panel>
        )}
        {receitas && (
          <Panel
            title="Receitas por categoria"
            target={{ group: "financeiro", r: "receber-categoria" }}
            {...links}
            has={receitas.rows.length > 0}
          >
            <Ranking rows={receitas.rows} name="categoria" value="total" color="var(--success)" />
          </Panel>
        )}
        {produtos && (
          <Panel
            title="Produtos mais vendidos"
            target={{ group: "vendas", r: "vendas-mais" }}
            {...links}
            has={produtos.rows.length > 0}
          >
            <Ranking rows={produtos.rows} name="produto" value="valor" color="var(--primary)" />
          </Panel>
        )}
        {evolucao && (
          <Panel
            title="Evolução do estoque"
            target={{ group: "estoque", r: "estoque-evolucao" }}
            {...links}
            has={some(evolucao, "valor")}
          >
            <Series
              rows={evolucao.rows}
              visao={visao}
              series={[{ key: "valor", label: "Valor em estoque", color: "var(--primary)" }]}
            />
          </Panel>
        )}
      </div>
    </>
  );
}
