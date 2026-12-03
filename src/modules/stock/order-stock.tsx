import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { OrderKind } from "@/modules/orders/config";
import { orderCanPostStock } from "./config";
import { dateTimeText } from "./amounts";
import { stockKey } from "./queries";
import { postOrderStock } from "./stock.functions";
export type OrderStockState = {
  numero: string;
  lancado_em: string;
  usuario_nome: string;
  estornado: boolean;
  estornado_em: string | null;
} | null;
/** Stock section of an order: shows the single stock posting and lets it be posted early. */
export function OrderStock({
  companyId,
  kind,
  orderId,
  status,
  stock,
  canPost,
}: {
  companyId: string;
  kind: OrderKind;
  orderId: string;
  status: string;
  stock: OrderStockState;
  canPost: boolean;
}) {
  const queryClient = useQueryClient();
  const post = useServerFn(postOrderStock);
  const posting = useMutation({
    mutationFn: post,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders", companyId] }),
        queryClient.invalidateQueries({ queryKey: stockKey(companyId) }),
      ]);
      toast.success(
        kind === "entrada" ? "Entrada lançada no estoque." : "Saída lançada no estoque.",
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const word = kind === "entrada" ? "entrada" : "saída";
  return (
    <section className="order-section">
      <h2>Estoque</h2>
      {stock ? (
        <p className="text-sm">
          {stock.estornado
            ? `A ${word} deste pedido foi estornada em ${dateTimeText(stock.estornado_em)} (movimentação nº ${stock.numero}).`
            : `${kind === "entrada" ? "Entrada lançada" : "Saída lançada"} no estoque em ${dateTimeText(stock.lancado_em)}${stock.usuario_nome ? ` por ${stock.usuario_nome}` : ""} (movimentação nº ${stock.numero}).`}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">
            {status === "cancelado"
              ? "Este pedido não movimentou o estoque."
              : `A ${word} será lançada no estoque automaticamente quando o pedido for concluído.`}
          </p>
          {canPost && orderCanPostStock(status) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={posting.isPending}
              onClick={() => posting.mutate({ data: { companyId, id: orderId } })}
            >
              {posting.isPending ? <LoaderCircle className="animate-spin" /> : <PackageCheck />}
              Lançar {word} no estoque agora
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
