import type { Report } from "./config";
/** The single report chooser of a group; every report of the group is opened from here. */
export function ReportSelect({
  list,
  value,
  onChange,
}: {
  list: readonly Report[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="field catalog-filter report-select">
      <label htmlFor="report-select">Relatório</label>
      <select id="report-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {list.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
    </div>
  );
}
/** Search values cleared when another report is chosen. */
export const reportReset = {
  status: "",
  categoria: "",
  ordem: "",
  dir: "asc",
  sub: "",
  tipo: "",
  dg: "",
  dr: "",
  ds: "",
  q: "",
} as const;
