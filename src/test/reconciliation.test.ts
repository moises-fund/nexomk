import { describe, expect, it } from "vitest";
import {
  guessColumns,
  parseCsv,
  parseStatementAmount,
  parseStatementDate,
  readStatement,
} from "@/modules/finance/statement-csv";
import { reconcileSchema, statementImportSchema } from "@/modules/finance/validation";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
describe("extrato CSV: valores", () => {
  it("lê valores no formato brasileiro e no formato com ponto decimal", () => {
    expect(parseStatementAmount("1.234,56")).toBe(123456n);
    expect(parseStatementAmount("1234.56")).toBe(123456n);
    expect(parseStatementAmount("1,234.56")).toBe(123456n);
    expect(parseStatementAmount("R$ 10,5")).toBe(1050n);
    expect(parseStatementAmount("1.234")).toBe(123400n);
    expect(parseStatementAmount("250")).toBe(25000n);
  });
  it("saídas são negativas: sinal, parênteses, sinal no fim ou D de débito", () => {
    expect(parseStatementAmount("-350,00")).toBe(-35000n);
    expect(parseStatementAmount("(350,00)")).toBe(-35000n);
    expect(parseStatementAmount("350,00-")).toBe(-35000n);
    expect(parseStatementAmount("350,00 D")).toBe(-35000n);
    expect(parseStatementAmount("350,00 C")).toBe(35000n);
  });
  it("recusa texto que não é valor ou tem mais de 2 casas", () => {
    expect(parseStatementAmount("PIX RECEBIDO")).toBeNull();
    expect(parseStatementAmount("10,123456")).toBeNull();
    expect(parseStatementAmount("")).toBeNull();
  });
});
describe("extrato CSV: datas", () => {
  it("lê dia/mês/ano e ano-mês-dia", () => {
    expect(parseStatementDate("05/12/2026")).toBe("2026-12-05");
    expect(parseStatementDate("5/12/26")).toBe("2026-12-05");
    expect(parseStatementDate("2026-12-05 10:30:00")).toBe("2026-12-05");
  });
  it("recusa datas impossíveis", () => {
    expect(parseStatementDate("31/02/2026")).toBeNull();
    expect(parseStatementDate("Data")).toBeNull();
  });
});
describe("extrato CSV: leitura do arquivo", () => {
  const file = [
    "Extrato de conta corrente;;;",
    "Data;Histórico;Documento;Valor;Saldo",
    "01/12/2026;SALDO ANTERIOR;;0,00;1.000,00",
    '02/12/2026;"PIX RECEBIDO; CLIENTE A";123;1.500,00;2.500,00',
    "03/12/2026;PAGAMENTO FORNECEDOR B;456;-350,25;2.149,75",
    "03/12/2026;Saldo do dia;;2.149,75;2.149,75",
    ";Total;;1.149,75;",
  ].join("\r\n");
  it("separa por ponto e vírgula respeitando aspas e encontra as colunas pelo cabeçalho", () => {
    const rows = parseCsv(file);
    expect(rows[3]?.[1]).toBe("PIX RECEBIDO; CLIENTE A");
    expect(guessColumns(rows)).toMatchObject({ data: 0, descricao: 1, documento: 2, valor: 3 });
  });
  it("importa só os lançamentos: ignora cabeçalho, linhas de saldo e totais", () => {
    const rows = parseCsv(file);
    const read = readStatement(rows, guessColumns(rows));
    expect(read.errors).toEqual([]);
    expect(read.lines).toEqual([
      { data: "2026-12-02", descricao: "PIX RECEBIDO; CLIENTE A", documento: "123", valor: "1500.00" },
      { data: "2026-12-03", descricao: "PAGAMENTO FORNECEDOR B", documento: "456", valor: "-350.25" },
    ]);
  });
  it("colunas de crédito e débito separadas viram entrada e saída", () => {
    const rows = parseCsv(
      ["Data,Descrição,Crédito,Débito", "02/12/2026,Depósito,200.00,", "03/12/2026,Tarifa,,15.90"].join(
        "\n",
      ),
    );
    const map = guessColumns(rows);
    expect(map).toMatchObject({ credito: 2, debito: 3, valor: -1 });
    expect(readStatement(rows, map).lines.map((line) => line.valor)).toEqual(["200.00", "-15.90"]);
  });
  it("coluna de tipo D/C define o sentido do valor", () => {
    const rows = parseCsv(
      ["Data;Histórico;Valor;Tipo", "02/12/2026;Compra;80,00;D", "02/12/2026;Venda;90,00;C"].join(
        "\n",
      ),
    );
    expect(readStatement(rows, guessColumns(rows)).lines.map((line) => line.valor)).toEqual([
      "-80.00",
      "90.00",
    ]);
  });
  it("linha com data e valor ilegível é erro, não é ignorada em silêncio", () => {
    const rows = parseCsv(["Data;Histórico;Valor", "02/12/2026;Compra;abc"].join("\n"));
    const read = readStatement(rows, guessColumns(rows));
    expect(read.lines).toEqual([]);
    expect(read.errors).toHaveLength(1);
  });
});
describe("conciliação: validação", () => {
  const base = { companyId: id(1), chave: id(2), conta_bancaria_id: id(3), arquivo: "extrato.csv" };
  it("recusa importação sem lançamentos ou com valor zero", () => {
    expect(statementImportSchema.safeParse({ ...base, linhas: [] }).success).toBe(false);
    expect(
      statementImportSchema.safeParse({
        ...base,
        linhas: [{ data: "2026-12-02", descricao: "x", documento: "", valor: "0.00" }],
      }).success,
    ).toBe(false);
  });
  it("aceita entradas e saídas com 2 casas", () => {
    expect(
      statementImportSchema.safeParse({
        ...base,
        linhas: [
          { data: "2026-12-02", descricao: "PIX", documento: "1", valor: "1500.00" },
          { data: "2026-12-03", descricao: "Pagamento", documento: "", valor: "-350.25" },
        ],
      }).success,
    ).toBe(true);
  });
  it("conciliar exige ao menos um movimento", () => {
    expect(reconcileSchema.safeParse({ companyId: id(1), id: id(2), movimentos: [] }).success).toBe(
      false,
    );
  });
});
