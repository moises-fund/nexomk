// Bank statement CSV reading. Values become signed BigInt cents and travel as canonical
// decimal strings (negative = money leaving the account); floats never carry money.
import { toCanonical } from "@/modules/orders/money";

export const MAX_STATEMENT_LINES = 2000;

/** Bank files are often Latin-1; fall back to it when the bytes are not valid UTF-8. */
export function decodeCsv(buffer: ArrayBuffer) {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder("windows-1252").decode(buffer);
  }
  return text.replace(/^\uFEFF/, "");
}

function detectDelimiter(text: string) {
  const sample = text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 15);
  let best = ";";
  let bestScore = 0;
  for (const candidate of [";", "\t", ",", "|"]) {
    const counts = sample.map((line) => {
      let quoted = false;
      let count = 0;
      for (const char of line) {
        if (char === '"') quoted = !quoted;
        else if (char === candidate && !quoted) count += 1;
      }
      return count;
    });
    const filled = counts.filter((count) => count > 0).length;
    // A comma also appears inside Brazilian amounts, so the other separators win a tie.
    const score = filled * 1000 + Math.min(...(counts.length ? counts : [0]));
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

/** Splits CSV text into rows of trimmed cells, honouring quoted fields. */
export function parseCsv(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    cell = "";
    if (row.some((value) => value !== "")) rows.push(row);
    row = [];
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") endRow();
    else if (char !== "\r") cell += char;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

const pad = (value: number) => String(value).padStart(2, "0");
function validDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1990 &&
    year <= 2100 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? `${year}-${pad(month)}-${pad(day)}`
    : null;
}
/** Accepts dd/mm/yyyy, dd/mm/yy, dd-mm-yyyy, dd.mm.yyyy and yyyy-mm-dd (a time after it is ignored). */
export function parseStatementDate(input: string): string | null {
  const text = input.trim().split(/[\sT]/)[0] ?? "";
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(text);
  if (!local) return null;
  const year = Number(local[3]);
  return validDate(year < 100 ? 2000 + year : year, Number(local[2]), Number(local[1]));
}

/**
 * Signed cents from a bank amount: "1.234,56", "-1234.56", "R$ 10,00", "(10,00)", "10,00-",
 * "10,00 D" (debit, negative) and "10,00 C" (credit). Null when it is not an amount.
 */
export function parseStatementAmount(input: string): bigint | null {
  let text = input.replace(/R\$|\s|\u00A0/gi, "");
  if (!text) return null;
  let negative = false;
  const suffix = /^(.*\d)([CD])$/i.exec(text);
  if (suffix) {
    negative = (suffix[2] ?? "").toUpperCase() === "D";
    text = suffix[1] ?? "";
  }
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/^[-−]/.test(text) || /[-−]$/.test(text)) {
    negative = true;
    text = text.replace(/^[-−]|[-−]$/g, "");
  }
  text = text.replace(/^\+/, "");
  if (!/^\d[\d.,]*$/.test(text)) return null;
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  let decimal = -1;
  if (comma >= 0 && dot >= 0) decimal = Math.max(comma, dot);
  else if (comma >= 0) {
    // "1,234" alone is a thousands group; "1,2" and "1,23" are decimals.
    if (text.indexOf(",") === comma && text.length - comma - 1 !== 3) decimal = comma;
  } else if (dot >= 0 && text.indexOf(".") === dot && text.length - dot - 1 !== 3) decimal = dot;
  const whole = (decimal >= 0 ? text.slice(0, decimal) : text).replace(/[.,]/g, "");
  const fraction = decimal >= 0 ? text.slice(decimal + 1) : "";
  if (!/^\d{1,12}$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null;
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

/** Column positions in the file; -1 means the file has no such column. */
export type ColumnMap = {
  data: number;
  descricao: number;
  documento: number;
  valor: number;
  credito: number;
  debito: number;
  tipo: number;
};
export const columnLabels: Record<keyof ColumnMap, string> = {
  data: "Data",
  descricao: "Descrição",
  documento: "Documento",
  valor: "Valor",
  credito: "Crédito (entradas)",
  debito: "Débito (saídas)",
  tipo: "Tipo (C/D)",
};
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const headerPatterns: [keyof ColumnMap, RegExp][] = [
  ["credito", /credito|entrada/],
  ["debito", /debito|saida/],
  ["tipo", /^tipo|^d\/c|^c\/d|natureza/],
  ["valor", /valor|amount|quantia|montante/],
  ["data", /^data|^date|^dt\b/],
  ["descricao", /hist|descri|lancamento|memo|detalhe|titulo/],
  ["documento", /doc|numero|^nr|^n\b|ref|identificador/],
];

/** Guesses which column holds what from the header names, or from the first dated row. */
export function guessColumns(rows: readonly (readonly string[])[]): ColumnMap {
  const map: ColumnMap = {
    data: -1,
    descricao: -1,
    documento: -1,
    valor: -1,
    credito: -1,
    debito: -1,
    tipo: -1,
  };
  const firstData = rows.findIndex((row) => row.some((cell) => parseStatementDate(cell)));
  const header = firstData > 0 ? rows[firstData - 1] : undefined;
  header?.forEach((cell, index) => {
    const name = plain(cell);
    if (!name || name.includes("saldo")) return;
    const match = headerPatterns.find(([, pattern]) => pattern.test(name));
    if (match && map[match[0]] === -1) map[match[0]] = index;
  });
  const sample = rows[firstData];
  if (sample) {
    if (map.data === -1) map.data = sample.findIndex((cell) => parseStatementDate(cell));
    if (map.valor === -1 && (map.credito === -1 || map.debito === -1))
      map.valor = sample.findIndex(
        (cell, index) =>
          index !== map.data && !parseStatementDate(cell) && parseStatementAmount(cell) !== null,
      );
    if (map.descricao === -1) {
      let longest = 0;
      sample.forEach((cell, index) => {
        if (index === map.data || index === map.valor || parseStatementAmount(cell) !== null) return;
        if (cell.length > longest) {
          longest = cell.length;
          map.descricao = index;
        }
      });
    }
  }
  return map;
}

export type StatementLine = { data: string; descricao: string; documento: string; valor: string };
export type StatementRead = {
  lines: StatementLine[];
  /** Rows left out on purpose: headers, balance rows and rows without a value. */
  skipped: number;
  errors: { row: number; message: string }[];
};

/**
 * Turns file rows into statement lines. Rows without a valid date (headers, totals) and balance
 * rows ("Saldo anterior", "Saldo do dia") are skipped; a dated row with a bad value is an error.
 */
export function readStatement(rows: readonly (readonly string[])[], map: ColumnMap): StatementRead {
  const result: StatementRead = { lines: [], skipped: 0, errors: [] };
  const split = map.credito >= 0 || map.debito >= 0;
  if (map.data < 0 || (!split && map.valor < 0)) return result;
  rows.forEach((row, index) => {
    const cell = (column: number) => (column >= 0 ? (row[column] ?? "") : "");
    const data = parseStatementDate(cell(map.data));
    const descricao = cell(map.descricao).replace(/\s+/g, " ").slice(0, 300);
    if (!data || /^saldo\b/.test(plain(descricao))) {
      result.skipped += 1;
      return;
    }
    let cents: bigint | null;
    if (split) {
      const credit = cell(map.credito) ? parseStatementAmount(cell(map.credito)) : 0n;
      const debit = cell(map.debito) ? parseStatementAmount(cell(map.debito)) : 0n;
      const abs = (value: bigint) => (value < 0n ? -value : value);
      cents = credit === null || debit === null ? null : abs(credit) - abs(debit);
    } else {
      cents = cell(map.valor) ? parseStatementAmount(cell(map.valor)) : 0n;
      const kind = plain(cell(map.tipo)).trim();
      if (cents !== null && kind) {
        const abs = cents < 0n ? -cents : cents;
        if (/^(d|saida)/.test(kind)) cents = -abs;
        else if (/^(c|entrada)/.test(kind)) cents = abs;
      }
    }
    if (cents === null) {
      result.errors.push({ row: index + 1, message: `Linha ${index + 1}: valor inválido.` });
      return;
    }
    if (cents === 0n) {
      result.skipped += 1;
      return;
    }
    result.lines.push({
      data,
      descricao,
      documento: cell(map.documento).slice(0, 60),
      valor: toCanonical(cents, 2),
    });
  });
  return result;
}
