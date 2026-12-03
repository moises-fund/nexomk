import { useMemo, useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Ban, Check, LoaderCircle, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { can } from "@/modules/foundation/navigation";
import { inventoryStatusLabels, statusClass } from "./config";
import { countDifference, dateTimeText, parseSigned, qtyText, signedQty } from "./amounts";
import { inventoryOptions, stockKey } from "./queries";
import { closeInventory, countInventory } from "./stock.functions";
import { countSchema } from "./validation";
import { StockGate, type StockScope } from "./stock-ui";
export function InventoryPage({ id }: { id: string }) {
  return (
    <StockGate module="inventario">
      {(scope) => <Inventory key={`${scope.companyId}:${id}`} id={id} {...scope} />}
    </StockGate>
  );
}
function Inventory({ id, companyId, permissions }: { id: string } & StockScope) {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(inventoryOptions(companyId, id));
  const open = data.status === "em_contagem";
  const canCount = open && can(permissions, "inventario", "editar");
  const saved = useMemo(
    () =>
      Object.fromEntries(
        data.itens.map((item) => [
          item.id,
          item.quantidade_contada == null ? "" : qtyText(item.quantidade_contada),
        ]),
      ),
    [data.itens],
  );
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState<"aprovar" | "cancelar" | null>(null);
  // Keeps the dialog text stable while it animates out after the action is cleared.
  const [shown, setShown] = useState<"aprovar" | "cancelar">("aprovar");
  const ask = (action: "aprovar" | "cancelar") => {
    setShown(action);
    setPending(action);
  };
  const value = (itemId: string) => counts[itemId] ?? saved[itemId] ?? "";
  const changed = data.itens.filter((item) => value(item.id).trim() !== (saved[item.id] ?? ""));
  const refresh = () => queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
  const count = useServerFn(countInventory);
  const counting = useMutation({
    mutationFn: count,
    onSuccess: async () => {
      await refresh();
      setCounts({});
      toast.success("Contagem salva.");
    },
    onError: (error) => toast.error(error.message),
  });
  const close = useServerFn(closeInventory);
  const closing = useMutation({
    mutationFn: close,
    onSuccess: async (result) => {
      await refresh();
      setPending(null);
      toast.success(
        result.status === "aprovado"
          ? "Inventário aprovado e ajustes aplicados ao estoque."
          : "Inventário cancelado; nenhum ajuste foi aplicado.",
      );
    },
    onError: (error) => toast.error(error.message),
  });
  function saveCounts() {
    const parsed = countSchema.safeParse({
      companyId,
      id,
      contagens: changed.map((item) => ({ item_id: item.id, quantidade: value(item.id) })),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Confira as contagens.");
      return;
    }
    counting.mutate({ data: parsed.data });
  }
  const busy = counting.isPending || closing.isPending;
  const term = filter.trim().toLowerCase();
  const visible = term
    ? data.itens.filter((item) =>
        `${item.produto_codigo} ${item.produto_descricao}`.toLowerCase().includes(term),
      )
    : data.itens;
  const difference = (item: (typeof data.itens)[number]) =>
    open
      ? countDifference(value(item.id), item.quantidade_sistema)
      : item.diferenca == null
        ? null
        : parseSigned(item.diferenca, 3);
  const counted = data.itens.filter((item) => (saved[item.id] ?? "") !== "").length;
  const divergent = data.itens.filter((item) => {
    const diff = countDifference(saved[item.id] ?? "", item.quantidade_sistema);
    return diff !== null && diff !== 0n;
  }).length;
  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/estoque/inventario" className="order-back">
            <ArrowLeft size={14} />
            Inventário
          </Link>
          <h1>Inventário nº {data.numero}</h1>
          <p>
            {data.local_nome} · iniciado por {data.iniciado_por_nome || "usuário"} em{" "}
            {dateTimeText(data.iniciado_em)}
          </p>
        </div>
        <span className={`status-tag order-status ${statusClass[data.status] ?? ""}`}>
          <span className="catalog-status-dot" />
          {inventoryStatusLabels[data.status]}
        </span>
      </div>
      {data.status === "aprovado" && (
        <p className="order-hint" role="status">
          Aprovado por {data.aprovado_por_nome || "usuário"} em {dateTimeText(data.aprovado_em)}. As
          diferenças foram lançadas no estoque como movimentação de inventário.
        </p>
      )}
      {data.status === "cancelado" && (
        <div className="order-notice" role="status">
          <strong>Inventário cancelado</strong>
          <span>
            {data.cancelado_por_nome || "Usuário"} · {dateTimeText(data.cancelado_em)}
          </span>
          <p>Nenhum ajuste foi aplicado ao estoque.</p>
        </div>
      )}
      {data.observacao && <p className="order-hint">Observação: {data.observacao}</p>}
      <div className="catalog-toolbar">
        <div className="catalog-search-block">
          <label className="catalog-search">
            <Search size={17} />
            <input
              aria-label="Filtrar produtos do inventário"
              placeholder="Filtrar produto ou código..."
              value={filter}
              maxLength={100}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
        </div>
        <span className="order-hint">
          {counted} de {data.itens.length} contados
          {open ? ` · ${divergent} com diferença` : ""}
        </span>
      </div>
      <div className="data-table-wrap catalog-table-wrap">
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Produto</th>
              <th>Unidade</th>
              <th className="order-num">Sistema</th>
              <th className="order-num">Contagem física</th>
              <th className="order-num">Diferença</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => {
              const diff = difference(item);
              return (
                <tr key={item.id}>
                  <td>{item.produto_codigo}</td>
                  <td className="catalog-primary-cell">{item.produto_descricao}</td>
                  <td>{item.unidade || "—"}</td>
                  <td className="order-num">{qtyText(item.quantidade_sistema)}</td>
                  <td className="order-num stock-count-cell">
                    {canCount ? (
                      <input
                        className="order-input order-num"
                        inputMode="decimal"
                        aria-label={`Contagem de ${item.produto_descricao}`}
                        placeholder="Não contado"
                        value={value(item.id)}
                        disabled={busy}
                        onChange={(e) => setCounts({ ...counts, [item.id]: e.target.value })}
                      />
                    ) : (
                      value(item.id) || "—"
                    )}
                  </td>
                  <td
                    className={`order-num order-strong ${
                      diff == null || diff === 0n ? "" : diff > 0n ? "order-ok" : "order-bad"
                    }`}
                  >
                    {diff == null ? "—" : signedQty(diff)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && (
        <div className="order-actions">
          {changed.length > 0 && (
            <span className="order-hint">Salve a contagem antes de aprovar.</span>
          )}
          {can(permissions, "inventario", "cancelar") && (
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              disabled={busy}
              onClick={() => ask("cancelar")}
            >
              <Ban />
              Cancelar inventário
            </Button>
          )}
          {canCount && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !changed.length}
              onClick={saveCounts}
            >
              {counting.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Salvar contagem
            </Button>
          )}
          {can(permissions, "inventario", "aprovar") && (
            <Button
              type="button"
              disabled={busy || changed.length > 0 || counted === 0}
              onClick={() => ask("aprovar")}
            >
              <Check />
              Aprovar ajuste
            </Button>
          )}
        </div>
      )}
      <AlertDialog
        open={!!pending}
        onOpenChange={(next) => {
          if (!next && !closing.isPending) setPending(null);
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-32px)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {shown === "aprovar" ? "Aprovar ajuste do inventário?" : "Cancelar inventário?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {shown === "aprovar"
                ? `${counted} produto(s) contado(s), ${divergent} com diferença. O estoque será ajustado para a contagem física e a aprovação ficará registrada em seu nome. Produtos não contados não são alterados.`
                : "As contagens serão descartadas e nenhum ajuste será aplicado ao estoque."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closing.isPending}>Voltar</AlertDialogCancel>
            <Button
              variant={shown === "cancelar" ? "destructive" : "default"}
              disabled={closing.isPending}
              onClick={() => pending && closing.mutate({ data: { companyId, id, acao: pending } })}
            >
              {closing.isPending && <LoaderCircle className="animate-spin" />}
              {shown === "aprovar" ? "Aprovar e ajustar estoque" : "Cancelar inventário"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
