import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  LoaderCircle,
  PackageMinus,
  ShoppingCart,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { cents, periodLabel, signedMoney } from "@/modules/finance/calc";
import { dateText, formatMoney, todayIso } from "@/modules/orders/money";
import { qtyText } from "@/modules/stock/amounts";
import { periodLabels, periodRange } from "./dashboard-calc";
import { dashboardOptions, foundationOptions } from "./queries";
import { dashboardPeriods, type DashboardPeriod } from "./validation";
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const chartConfig = {
  entradas: { label: "Entradas realizadas", color: "var(--success)" },
  previstoEntradas: { label: "Entradas previstas", color: "var(--success)" },
  saidas: { label: "Saídas realizadas", color: "var(--destructive)" },
  previstoSaidas: { label: "Saídas previstas", color: "var(--destructive)" },
} satisfies ChartConfig;
type Card = {
  title: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone: string;
  to:
    | "/pedidos/saida"
    | "/pedidos/entrada"
    | "/financeiro/contas-receber"
    | "/financeiro/contas-pagar"
    | "/estoque/atual"
    | "/financeiro/contas-bancarias"
    | "/financeiro/fluxo-caixa";
  alert?: boolean;
};
/** Indicators derived from orders, stock and finance; each one appears only with access to its module. */
export function DashboardIndicators({
  companyId,
  period,
  onPeriod,
}: {
  companyId: string;
  period: DashboardPeriod;
  onPeriod: (period: DashboardPeriod) => void;
}) {
  const range = periodRange(period, todayIso());
  const {
    data: loaded,
    isPending,
    isError,
    error,
  } = useQuery(dashboardOptions(companyId, range.de, range.ate));
  // Blocks the user chose to hide in their preferences are treated like blocks without access.
  const hidden = useSuspenseQuery(foundationOptions()).data.preferences.dashboard_ocultos;
  const data = loaded
    ? { ...loaded, ...Object.fromEntries(hidden.map((key) => [key, null])) }
    : loaded;
  const cards: Card[] = [];
  if (data?.vendas)
    cards.push({
      title: "Vendas do período",
      value: signedMoney(data.vendas.total),
      note: `${plural(data.vendas.quantidade, "pedido concluído", "pedidos concluídos")} · ${data.vendas.em_andamento} em andamento`,
      icon: Store,
      tone: "success",
      to: "/pedidos/saida",
    });
  if (data?.compras)
    cards.push({
      title: "Compras do período",
      value: signedMoney(data.compras.total),
      note: `${plural(data.compras.quantidade, "pedido concluído", "pedidos concluídos")} · ${data.compras.em_andamento} em andamento`,
      icon: ShoppingCart,
      tone: "violet",
      to: "/pedidos/entrada",
    });
  if (data?.receber)
    cards.push({
      title: "Contas a receber",
      value: signedMoney(data.receber.aberto),
      note: plural(data.receber.parcelas, "parcela em aberto", "parcelas em aberto"),
      icon: ArrowDownLeft,
      tone: "success",
      to: "/financeiro/contas-receber",
    });
  if (data?.pagar)
    cards.push({
      title: "Contas a pagar",
      value: signedMoney(data.pagar.aberto),
      note: plural(data.pagar.parcelas, "parcela em aberto", "parcelas em aberto"),
      icon: ArrowUpRight,
      tone: "blue",
      to: "/financeiro/contas-pagar",
    });
  if (data?.receber || data?.pagar) {
    const count = (data.receber?.vencidas ?? 0) + (data.pagar?.vencidas ?? 0);
    cards.push({
      title: "Contas vencidas",
      value: plural(count, "parcela", "parcelas"),
      note: [
        data.receber ? `a receber ${signedMoney(data.receber.vencido)}` : "",
        data.pagar ? `a pagar ${signedMoney(data.pagar.vencido)}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      icon: AlertTriangle,
      tone: "amber",
      to:
        data.receber && (data.receber.vencidas > 0 || !data.pagar)
          ? "/financeiro/contas-receber"
          : "/financeiro/contas-pagar",
      alert: count > 0,
    });
  }
  if (data?.estoque)
    cards.push({
      title: "Estoque baixo",
      value: plural(data.estoque.baixo, "produto", "produtos"),
      note: `${data.estoque.sem_estoque} sem estoque · ${data.estoque.produtos} ativos`,
      icon: PackageMinus,
      tone: "amber",
      to: "/estoque/atual",
      alert: data.estoque.baixo > 0,
    });
  if (data?.saldo)
    cards.push({
      title: "Saldo financeiro",
      value: signedMoney(data.saldo.total),
      note: plural(data.saldo.contas, "conta ativa", "contas ativas"),
      icon: Wallet,
      tone: "violet",
      to: "/financeiro/contas-bancarias",
      alert: cents(data.saldo.total) < 0n,
    });
  if (data?.receber)
    cards.push({
      title: "Entradas previstas",
      value: signedMoney(data.receber.previsto),
      note: `a receber até ${dateText(range.ate)}`,
      icon: CalendarClock,
      tone: "teal",
      to: "/financeiro/contas-receber",
    });
  if (data?.pagar)
    cards.push({
      title: "Saídas previstas",
      value: signedMoney(data.pagar.previsto),
      note: `a pagar até ${dateText(range.ate)}`,
      icon: CalendarClock,
      tone: "blue",
      to: "/financeiro/contas-pagar",
    });
  const flow = data?.fluxo;
  // Chart geometry only: money stays exact in the totals written under the chart.
  const reais = (value: string) => Number(cents(value)) / 100;
  const series = (flow?.periodos ?? []).map((item) => ({
    label: periodLabel(item.inicio, flow?.visao ?? "diaria").replace(/\/\d{4}$/, ""),
    entradas: reais(item.entradas),
    saidas: reais(item.saidas),
    previstoEntradas: reais(item.previsto_entradas),
    previstoSaidas: reais(item.previsto_saidas),
  }));
  const total = (key: "entradas" | "saidas" | "previsto_entradas" | "previsto_saidas") =>
    (flow?.periodos ?? []).reduce((sum, item) => sum + cents(item[key]), 0n);
  const hasFlow = series.some(
    (item) => item.entradas || item.saidas || item.previstoEntradas || item.previstoSaidas,
  );
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Indicadores</h2>
          <p>
            {dateText(range.de)} a {dateText(range.ate)}
          </p>
        </div>
        <div className="fin-tabs dash-periods" role="group" aria-label="Período dos indicadores">
          {dashboardPeriods.map((item) => (
            <button
              key={item}
              type="button"
              className={item === period ? "active" : undefined}
              aria-pressed={item === period}
              onClick={() => onPeriod(item)}
            >
              {periodLabels[item]}
            </button>
          ))}
        </div>
      </div>
      {isPending && (
        <p role="status" className="order-hint dash-state">
          <LoaderCircle className="inline animate-spin" size={14} /> Calculando indicadores...
        </p>
      )}
      {isError && (
        <p role="alert" className="order-bad dash-state">
          {error.message}
        </p>
      )}
      {data && !cards.length && (
        <p className="order-hint dash-state">
          Seu perfil não tem acesso aos módulos que alimentam os indicadores.
        </p>
      )}
      {cards.length > 0 && (
        <section className="metrics-grid dash-metrics" aria-label="Indicadores">
          {cards.map((card) => (
            <Link to={card.to} className={`metric tone-${card.tone}`} key={card.title}>
              <div className="metric-top">
                <span>{card.title}</span>
                <div className="metric-icon">
                  <card.icon size={17} />
                </div>
              </div>
              <div className={`metric-value${card.alert ? " dash-alert" : ""}`}>{card.value}</div>
              <div className="metric-note">{card.note}</div>
            </Link>
          ))}
        </section>
      )}
      {(flow || (data?.estoque?.itens.length ?? 0) > 0) && (
        <div className="bottom-grid dash-panels">
          {flow && (
            <section aria-label="Fluxo de caixa">
              <div className="section-heading">
                <h2>Fluxo de caixa</h2>
                <Link to="/financeiro/fluxo-caixa" className="order-number-link">
                  Ver detalhes
                </Link>
              </div>
              {hasFlow ? (
                <ChartContainer config={chartConfig} className="dash-chart">
                  <BarChart
                    data={series}
                    barCategoryGap="12%"
                    barGap={1}
                    margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
                    <YAxis
                      width={64}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value: number) => value.toLocaleString("pt-BR")}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--muted)" }}
                      formatter={(value, name) => [
                        formatMoney(BigInt(Math.round(Number(value) * 100))),
                        chartConfig[name as keyof typeof chartConfig]?.label ?? name,
                      ]}
                    />
                    <Bar dataKey="entradas" stackId="in" fill="var(--color-entradas)" />
                    <Bar
                      dataKey="previstoEntradas"
                      stackId="in"
                      fill="var(--color-previstoEntradas)"
                      fillOpacity={0.35}
                    />
                    <Bar dataKey="saidas" stackId="out" fill="var(--color-saidas)" />
                    <Bar
                      dataKey="previstoSaidas"
                      stackId="out"
                      fill="var(--color-previstoSaidas)"
                      fillOpacity={0.35}
                    />
                  </BarChart>
                </ChartContainer>
              ) : (
                <p className="order-hint dash-state">Nenhum movimento ou previsão neste período.</p>
              )}
              <dl className="fin-facts dash-flow">
                <div>
                  <dt>Entradas realizadas</dt>
                  <dd className="fin-in">{formatMoney(total("entradas"))}</dd>
                </div>
                <div>
                  <dt>Saídas realizadas</dt>
                  <dd className="fin-out">{formatMoney(total("saidas"))}</dd>
                </div>
                <div>
                  <dt>Entradas previstas</dt>
                  <dd>{formatMoney(total("previsto_entradas"))}</dd>
                </div>
                <div>
                  <dt>Saídas previstas</dt>
                  <dd>{formatMoney(total("previsto_saidas"))}</dd>
                </div>
              </dl>
            </section>
          )}
          {data?.estoque && data.estoque.itens.length > 0 && (
            <section aria-label="Produtos com estoque baixo">
              <div className="section-heading">
                <h2>Produtos abaixo do mínimo</h2>
                <Link to="/estoque/atual" className="order-number-link">
                  Ver estoque
                </Link>
              </div>
              <div className="activity-list">
                {data.estoque.itens.map((item) => (
                  <Link
                    to="/estoque/kardex/$id"
                    params={{ id: item.id }}
                    className="activity-row"
                    key={item.id}
                  >
                    <div>
                      <p>{item.descricao}</p>
                      <small>
                        {item.codigo} · mínimo {qtyText(item.minimo)}
                      </small>
                    </div>
                    <strong className="dash-alert dash-qty">{qtyText(item.quantidade)}</strong>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
