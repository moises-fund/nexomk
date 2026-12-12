import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { parseSigned } from "@/modules/stock/amounts";
import { toCanonical } from "@/modules/orders/money";
import { balanceColors, slicePalette, type BalanceGroup, type BalanceSummary } from "./balance";
import { moneyValue, percentText, periodText } from "./format";
// Numbers are used only to size bars, slices and lines; every displayed value is the database string.
const size = (value: string | null | undefined) => Number(value ?? 0);
const tick = (value: number) => value.toLocaleString("pt-BR", { notation: "compact" });
const tip = (value: unknown) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const margin = { top: 8, right: 12, bottom: 0, left: 8 };
function Frame({
  title,
  note,
  empty,
  action,
  children,
}: {
  title: string;
  note?: string;
  empty: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="balance-card balance-chart" aria-label={title} data-balance-chart={title}>
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {action}
      </div>
      {empty ? <p className="balance-empty">Sem movimentações realizadas neste período.</p> : children}
    </section>
  );
}
export function CompareChart({ data }: { data: BalanceSummary }) {
  const prior = data.anterior.disponivel;
  const rows = [
    { label: "Receitas", atual: size(data.totais.receitas), anterior: size(data.anterior.receitas), color: balanceColors.receita },
    { label: "Despesas", atual: size(data.totais.despesas), anterior: size(data.anterior.despesas), color: balanceColors.despesa },
    { label: "Investimentos", atual: size(data.totais.investimentos), anterior: size(data.anterior.investimentos), color: balanceColors.investimento },
  ];
  return (
    <Frame
      title="Receitas x Despesas"
      note={prior ? "Período selecionado e período comparado (em cinza)." : "Valores realizados no período."}
      empty={rows.every((row) => !row.atual && !row.anterior)}
    >
      <ChartContainer config={{}} className="dash-chart">
        <BarChart data={rows} margin={margin}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis width={56} tickLine={false} axisLine={false} tickFormatter={tick} />
          <Tooltip
            cursor={{ fillOpacity: 0.08 }}
            formatter={(value, name) => [tip(value), name === "atual" ? "Período" : "Comparado"]}
          />
          {prior && <Bar dataKey="anterior" fill={balanceColors.anterior} radius={3} maxBarSize={46} />}
          <Bar dataKey="atual" radius={3} maxBarSize={46}>
            {rows.map((row) => (
              <Cell key={row.label} fill={row.color} />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </Frame>
  );
}
/** Up to seven categories; the remaining ones are shown together. */
export function slices(data: BalanceSummary, group: BalanceGroup) {
  const list = data.categorias.filter((item) => item.grupo === group && size(item.valor) > 0);
  if (list.length <= 8) return list.map((item) => ({ name: item.categoria, valor: item.valor, pct: item.pct }));
  const rest = list.slice(7);
  const cents = rest.reduce((sum, item) => sum + parseSigned(item.valor, 2), 0n);
  const share = rest.reduce((sum, item) => sum + parseSigned(item.pct ?? "0", 2), 0n);
  return [
    ...list.slice(0, 7).map((item) => ({ name: item.categoria, valor: item.valor, pct: item.pct })),
    { name: "Outras categorias", valor: toCanonical(cents, 2), pct: toCanonical(share, 2) },
  ];
}
export function ShareChart({
  title,
  data,
  group,
}: {
  title: string;
  data: BalanceSummary;
  group: BalanceGroup;
}) {
  const rows = slices(data, group);
  return (
    <Frame title={title} note="Participação de cada categoria." empty={!rows.length}>
      <div className="balance-donut">
        <ChartContainer config={{}} className="balance-donut-chart">
          <PieChart>
            <Tooltip formatter={(value, name) => [tip(value), name]} />
            <Pie
              data={rows.map((row) => ({ name: row.name, value: size(row.valor) }))}
              dataKey="value"
              nameKey="name"
              innerRadius="58%"
              outerRadius="92%"
              paddingAngle={rows.length > 1 ? 2 : 0}
              strokeWidth={0}
              isAnimationActive={false}
            >
              {rows.map((row, index) => (
                <Cell key={row.name} fill={slicePalette[index % slicePalette.length] ?? "#64748b"} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <ul className="balance-legend">
          {rows.map((row, index) => (
            <li key={row.name}>
              <i style={{ background: slicePalette[index % slicePalette.length] }} />
              <span className="truncate" title={row.name}>
                {row.name}
              </span>
              <b>{row.pct ? percentText(row.pct) : "—"}</b>
              <em>{moneyValue(row.valor)}</em>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}
export function EvolutionChart({
  data,
  action,
}: {
  data: BalanceSummary;
  action: React.ReactNode;
}) {
  const rows = data.serie.map((item) => ({
    label: periodText(item.periodo, data.visao),
    receitas: size(item.receitas),
    despesas: size(item.despesas),
  }));
  const names: Record<string, string> = { receitas: "Receitas", despesas: "Despesas" };
  return (
    <Frame
      title="Evolução Financeira"
      note="Receitas e despesas realizadas ao longo do período."
      empty={rows.every((row) => !row.receitas && !row.despesas)}
      action={action}
    >
      <ChartContainer config={{}} className="dash-chart">
        <LineChart data={rows} margin={margin}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={18} />
          <YAxis width={56} tickLine={false} axisLine={false} tickFormatter={tick} />
          <Tooltip formatter={(value, name) => [tip(value), names[name as string] ?? name]} />
          <Line dataKey="receitas" stroke={balanceColors.receita} strokeWidth={2.2} dot={rows.length <= 31} isAnimationActive={false} />
          <Line dataKey="despesas" stroke={balanceColors.despesa} strokeWidth={2.2} dot={rows.length <= 31} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
      <ul className="balance-keys">
        <li>
          <i style={{ background: balanceColors.receita }} />
          Receitas
        </li>
        <li>
          <i style={{ background: balanceColors.despesa }} />
          Despesas
        </li>
      </ul>
    </Frame>
  );
}
export type ChartImage = { title: string; data: string; width: number; height: number };
/** Copies the charts on screen into images for the PDF; a chart that cannot be copied is left out. */
export async function chartImages(root: HTMLElement | null): Promise<ChartImage[]> {
  const images: ChartImage[] = [];
  for (const card of root?.querySelectorAll<HTMLElement>("[data-balance-chart]") ?? []) {
    const svg = card.querySelector<SVGSVGElement>("svg.recharts-surface");
    if (!svg) continue;
    try {
      const box = svg.getBoundingClientRect();
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copy.setAttribute("width", String(box.width));
      copy.setAttribute("height", String(box.height));
      copy.setAttribute("style", "font-family: Helvetica, Arial, sans-serif; font-size: 11px");
      const image = new Image();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(box.width * 2);
      canvas.height = Math.round(box.height * 2);
      const context = canvas.getContext("2d");
      if (!context) continue;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      images.push({
        title: card.dataset["balanceChart"] ?? "",
        data: canvas.toDataURL("image/jpeg", 0.9),
        width: box.width,
        height: box.height,
      });
    } catch {
      /* the PDF still carries the tables */
    }
  }
  return images;
}
