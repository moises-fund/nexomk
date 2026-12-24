import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/modules/pricing/pricing-ui";
import { authorizeOrderPrice, type Quote } from "@/modules/pricing/pricing.functions";
import { orderTablesOptions, quoteOptions } from "@/modules/pricing/queries";
import type { PriceOrigin } from "@/modules/pricing/config";
import { inputText, moneyText, parseAmount, quantityText, toCanonical } from "./money";
/** Commercial conditions a line was saved with. */
export type SavedPrice = {
  produto_id: string;
  quantidade: string;
  preco_unitario: string;
  preco_origem: "" | PriceOrigin;
  preco_tabela: string | null;
  tabela_preco_nome: string;
  faixa_quantidade: string | null;
  preco_justificativa: string;
  preco_alterado_por_nome: string;
};
export type PricedLine = {
  produto_id: string;
  quantidade: string;
  preco_unitario: string;
  preco_manual: boolean;
  preco_justificativa: string;
  recalcular: boolean;
  salvo: SavedPrice | null;
};
export type QuoteScope = {
  companyId: string;
  orderId: string | null;
  parceiro_id: string;
  parceiro_origem: "" | "clientes" | "fornecedores";
  data_pedido: string;
  tabela_preco_id: string;
};
const same = (a: string, b: string, scale: number) => {
  const left = parseAmount(a, scale);
  return left !== null && left === parseAmount(b, scale);
};
/** An untouched saved line keeps its conditions even when the table changed since. */
export const isIntact = (line: PricedLine) =>
  !!line.salvo &&
  !line.recalcular &&
  line.salvo.produto_id === line.produto_id &&
  same(line.salvo.quantidade, line.quantidade, 3) &&
  same(line.salvo.preco_unitario, line.preco_unitario, 2);
const quoteKey = (line: { produto_id: string; quantidade: string }) => {
  const units = parseAmount(line.quantidade, 3);
  return line.produto_id && units !== null && units > 0n
    ? `${line.produto_id}|${toCanonical(units, 3)}`
    : "";
};
export const quoteInput = (scope: QuoteScope, lines: readonly PricedLine[]) => ({
  ...scope,
  parceiro_origem: scope.parceiro_origem || ("clientes" as const),
  itens: [...new Set(lines.map(quoteKey).filter(Boolean))].map((key) => {
    const [produto_id = "", quantidade = ""] = key.split("|");
    return { produto_id, quantidade };
  }),
});
export const quoteMap = (quotes: readonly Quote[]) =>
  new Map(quotes.map((quote) => [`${quote.produto_id}|${quote.quantidade ?? ""}`, quote]));
export const quoteFor = (quotes: ReadonlyMap<string, Quote>, line: PricedLine) =>
  quotes.get(quoteKey(line));
/** A typed price different from the table's, which must say why. */
export const needsReason = (line: PricedLine, quote: Quote | undefined) =>
  line.preco_manual &&
  !isIntact(line) &&
  !!quote?.preco &&
  quote.origem !== "cadastro" &&
  !same(quote.preco, line.preco_unitario, 2);
/** Lines whose price changes when the order moves to other quotes (customer or table changed). */
export const repricedLines = <T extends PricedLine>(
  lines: readonly T[],
  before: ReadonlyMap<string, Quote>,
  after: ReadonlyMap<string, Quote>,
) =>
  lines.filter((line) => {
    const next = quoteFor(after, line)?.preco;
    if (!next) return false;
    const reference = line.preco_manual
      ? isIntact(line)
        ? line.salvo?.preco_tabela
        : quoteFor(before, line)?.preco
      : line.preco_unitario;
    return !!reference && !same(reference, next, 2);
  });
/** Current prices of the lines being typed, always calculated by the database. */
export function useOrderQuotes(scope: QuoteScope, lines: readonly PricedLine[], enabled: boolean) {
  const wanted = quoteInput(scope, lines);
  const text = JSON.stringify(wanted);
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const input = JSON.parse(settled) as typeof wanted;
  const query = useQuery({
    ...quoteOptions(input),
    enabled: enabled && (input.itens.length > 0 || !!input.parceiro_id),
  });
  const current = settled === text;
  const quotes = useMemo(() => quoteMap(query.data?.itens ?? []), [query.data]);
  return {
    quotes,
    /** False while the answer on screen belongs to an earlier version of the order. */
    ready: current && !!query.data,
    loading: enabled && wanted.itens.length > 0 && (!current || query.isFetching),
    table: current ? query.data?.tabela : undefined,
    error: query.error,
  };
}
export function PriceHint({
  line,
  quote,
  editable,
  canEdit,
  number,
  onChange,
}: {
  line: PricedLine;
  quote: Quote | undefined;
  editable: boolean;
  canEdit: boolean;
  number: number;
  onChange: (values: Partial<PricedLine>) => void;
}) {
  if (!line.produto_id) return null;
  const saved = line.salvo;
  if (saved && (!editable || isIntact(line))) {
    if (!saved.preco_origem) return null;
    const changed = saved.preco_alterado_por_nome && saved.preco_tabela;
    return (
      <span className="order-hint order-stock-hint">
        {saved.tabela_preco_nome ? `Tabela: ${saved.tabela_preco_nome}` : "Preço do cadastro"}
        {saved.faixa_quantidade ? ` · faixa a partir de ${quantityText(saved.faixa_quantidade)}` : ""}
        {changed
          ? ` · preço original ${moneyText(saved.preco_tabela ?? "0")}, alterado por ${saved.preco_alterado_por_nome}`
          : ""}
        {saved.preco_justificativa ? `: ${saved.preco_justificativa}` : ""}
      </span>
    );
  }
  if (!editable || !quote) return null;
  if (quote.situacao !== "ok")
    return (
      <span className="order-hint order-stock-hint order-bad" role="alert">
        {quote.mensagem}
      </span>
    );
  const price = quote.preco ?? "0";
  const manual = line.preco_manual && !same(price, line.preco_unitario, 2);
  return (
    <>
      <span className="order-hint order-stock-hint" title={quote.motivo}>
        {quote.tabela_nome ? `Tabela: ${quote.tabela_nome}` : "Preço do cadastro"}
        {quote.faixa_de ? ` · faixa a partir de ${quantityText(quote.faixa_de)}` : ""}
        {manual && (
          <>
            {" "}
            · {moneyText(price)}{" "}
            <button
              type="button"
              className="order-number-link"
              onClick={() =>
                onChange({
                  preco_unitario: inputText(price),
                  preco_manual: false,
                  preco_justificativa: "",
                })
              }
            >
              Usar este preço
            </button>
          </>
        )}
      </span>
      {manual && canEdit && quote.origem !== "cadastro" && (
        <input
          className="order-input price-reason"
          aria-label={`Justificativa do preço do item ${number}`}
          placeholder="Justificativa do preço alterado *"
          maxLength={300}
          value={line.preco_justificativa}
          onChange={(event) => onChange({ preco_justificativa: event.target.value })}
        />
      )}
    </>
  );
}
/** Lets an authorised user price the whole order by a chosen table. */
export function OrderTableSelect({
  companyId,
  date,
  value,
  fallback,
  disabled,
  onChange,
}: {
  companyId: string;
  date: string;
  value: string;
  fallback: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const tables = useQuery(orderTablesOptions(companyId, date));
  return (
    <div className="field order-span-2">
      <label htmlFor="order-price-table">Tabela de preços</label>
      <select
        id="order-price-table"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Automática (cliente, vendedor ou geral)</option>
        {value && !tables.data?.some((table) => table.id === value) && (
          <option value={value}>{fallback || "Tabela atual"}</option>
        )}
        {tables.data?.map((table) => (
          <option key={table.id} value={table.id}>
            {table.codigo} — {table.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
/** Discount above the profile limit: waits for whoever may authorise it before confirmation. */
export function OrderAuthorization({
  companyId,
  orderId,
  authorization,
  canAuthorize,
}: {
  companyId: string;
  orderId: string;
  authorization: { status: "" | "pendente" | "autorizada"; percentual: string; por: string };
  canAuthorize: boolean;
}) {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const authorizing = useMutation({
    mutationFn: useServerFn(authorizeOrderPrice),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["orders", companyId] });
      setAsking(false);
      toast.success("Desconto autorizado. O pedido já pode ser confirmado.");
    },
    onError: (error) => toast.error(error.message),
  });
  if (!authorization.status) return null;
  const percent = inputText(authorization.percentual).replace(/,?0+$/, "");
  if (authorization.status === "autorizada")
    return (
      <p className="order-hint">
        Desconto de {percent}% autorizado por {authorization.por || "usuário"}.
      </p>
    );
  return (
    <div className="order-notice" role="status">
      <strong>Aguardando autorização do desconto</strong>
      <p>
        O desconto de {percent}% está acima do limite de quem lançou o pedido. O pedido só pode ser
        confirmado depois de autorizado.
      </p>
      {canAuthorize && (
        <Button type="button" size="sm" onClick={() => setAsking(true)}>
          {authorizing.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
          Autorizar desconto
        </Button>
      )}
      {asking && (
        <ReasonDialog
          title={`Autorizar desconto de ${percent}%?`}
          description="Seu nome e a data ficam registrados no histórico do pedido."
          label="Autorizar"
          busy={authorizing.isPending}
          onClose={() => setAsking(false)}
          onConfirm={(motivo) => authorizing.mutate({ data: { companyId, id: orderId, motivo } })}
        />
      )}
    </div>
  );
}
