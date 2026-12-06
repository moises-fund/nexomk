import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { LoaderCircle, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { OrderKind } from "@/modules/orders/config";
import { signedMoney } from "./calc";
import { kindMeta, situationLabel, type TitleKind } from "./config";
import { postOrderFinance } from "./finance.functions";
import { useFinanceRefresh } from "./finance-ui";
export type OrderFinanceState = {
  numero: string;
  tipo: TitleKind;
  status: string;
  parcelas: number;
  valor_original: string;
  valor_baixado: string;
  saldo: string;
} | null;
/** Finance section of an order: the order is not the account, it only points to it. */
export function OrderFinance({
  companyId,
  kind,
  orderId,
  status,
  finance,
  canGenerate,
  canView,
}: {
  companyId: string;
  kind: OrderKind;
  orderId: string;
  status: string;
  finance: OrderFinanceState;
  canGenerate: boolean;
  canView: boolean;
}) {
  const refresh = useFinanceRefresh(companyId);
  const titleKind: TitleKind = kind === "entrada" ? "pagar" : "receber";
  const meta = kindMeta[titleKind];
  const post = useServerFn(postOrderFinance);
  const posting = useMutation({
    mutationFn: post,
    onSuccess: async (result) => {
      await refresh();
      if (result.id) toast.success(`A ${meta.singular} foi gerada.`);
      else toast.info("Este pedido não tem valor a gerar.");
    },
    onError: (error) => toast.error(error.message),
  });
  const active = finance && finance.status !== "cancelado";
  // Same rule as the database: the account is generated when the order is concluded.
  const canPost = status === "concluido";
  return (
    <section className="order-section">
      <h2>Financeiro</h2>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">
          {active
            ? `${meta.title}: conta nº ${finance.numero}, ${finance.parcelas} ${finance.parcelas === 1 ? "parcela" : "parcelas"}, ${situationLabel(titleKind, finance.status).toLowerCase()} · valor ${signedMoney(finance.valor_original)} · baixado ${signedMoney(finance.valor_baixado)} · saldo ${signedMoney(finance.saldo)}.`
            : finance
              ? `A conta nº ${finance.numero} gerada por este pedido foi cancelada.`
              : status === "cancelado"
                ? "Este pedido não gerou contas financeiras."
                : status === "concluido"
                  ? `Este pedido ainda não gerou a ${meta.singular}.`
                  : `A ${meta.singular} será gerada quando o pedido for concluído.`}
        </p>
        {active && canView && (
          <Button variant="outline" size="sm" asChild>
            <Link to={meta.path} search={{ q: finance.numero, situacao: "todos" }}>
              Ver em {meta.title.toLowerCase()}
            </Link>
          </Button>
        )}
        {!active && canPost && canGenerate && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={posting.isPending}
            onClick={() => posting.mutate({ data: { companyId, id: orderId } })}
          >
            {posting.isPending ? <LoaderCircle className="animate-spin" /> : <ReceiptText />}
            Gerar {meta.singular}
          </Button>
        )}
      </div>
    </section>
  );
}
