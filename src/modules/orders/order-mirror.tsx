import { useLogoUrl, useSettings } from "@/modules/settings/appearance";
import { orderMeta, statusLabels, type OrderKind, type OrderStatus } from "./config";
import { dateText, moneyText, quantityText } from "./money";
import type { ShareOrder } from "./share";
export type MirrorCompany = {
  razao_social: string;
  nome_fantasia: string;
  cnpj: string | null;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  telefone: string;
  email: string;
};
type MirrorOrder = Omit<ShareOrder, "itens" | "parcelas"> & {
  status: OrderStatus;
  parceiro_documento: string;
  valor_total: string;
  itens: (ShareOrder["itens"][number] & {
    id: string;
    produto_codigo: string;
    desconto: string;
    acrescimo: string;
  })[];
  parcelas: (ShareOrder["parcelas"][number] & { id: string })[];
};
/** Printable copy of a saved order; hidden on screen and the only thing printed. */
export function OrderMirror({
  kind,
  company,
  order,
}: {
  kind: OrderKind;
  company: MirrorCompany;
  order: MirrorOrder;
}) {
  const meta = orderMeta[kind];
  const logo = useLogoUrl(useSettings().empresa.logo_path);
  const place = [company.endereco, [company.cidade, company.uf].filter(Boolean).join(" / ")]
    .filter(Boolean)
    .join(" — ");
  const contact = [company.telefone, company.email].filter(Boolean).join(" · ");
  return (
    <article className="order-mirror" aria-hidden="true">
      <header>
        <div>
          {logo && <img src={logo} alt="" className="order-mirror-logo" />}
          <strong>{company.nome_fantasia || company.razao_social}</strong>
          {company.nome_fantasia && <span>{company.razao_social}</span>}
          {company.cnpj && <span>CNPJ: {company.cnpj}</span>}
          {place && <span>{place}</span>}
          {contact && <span>{contact}</span>}
        </div>
        <div className="order-mirror-id">
          <strong>
            {kind === "entrada" ? "Pedido de entrada" : "Pedido de saída"} nº {order.numero}
          </strong>
          <span>Data: {dateText(order.data_pedido)}</span>
          {order.previsao_entrega && <span>Entrega: {dateText(order.previsao_entrega)}</span>}
          <span>Situação: {statusLabels[order.status]}</span>
        </div>
      </header>
      <section>
        <h2>{meta.partner}</h2>
        <p>
          {order.parceiro_nome}
          {order.parceiro_documento ? ` — CPF / CNPJ: ${order.parceiro_documento}` : ""}
        </p>
      </section>
      <section>
        <h2>Itens</h2>
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Produto</th>
              <th className="num">Qtd.</th>
              <th>Un.</th>
              <th className="num">Preço</th>
              <th className="num">Desconto</th>
              <th className="num">Acréscimo</th>
              <th className="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {order.itens.map((item) => (
              <tr key={item.id}>
                <td>{item.produto_codigo}</td>
                <td>{item.produto_descricao}</td>
                <td className="num">{quantityText(item.quantidade)}</td>
                <td>{item.unidade}</td>
                <td className="num">{moneyText(item.preco_unitario)}</td>
                <td className="num">{moneyText(item.desconto)}</td>
                <td className="num">{moneyText(item.acrescimo)}</td>
                <td className="num">{moneyText(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl>
          <div>
            <dt>Valor total</dt>
            <dd>{moneyText(order.valor_total)}</dd>
          </div>
          <div>
            <dt>Desconto</dt>
            <dd>{moneyText(order.desconto)}</dd>
          </div>
          <div>
            <dt>Acréscimo</dt>
            <dd>{moneyText(order.acrescimo)}</dd>
          </div>
          <div className="total">
            <dt>Valor líquido</dt>
            <dd>{moneyText(order.valor_liquido)}</dd>
          </div>
        </dl>
      </section>
      {(order.condicao_pagamento || order.parcelas.length > 0) && (
        <section>
          <h2>Pagamento</h2>
          {order.condicao_pagamento && <p>Condição: {order.condicao_pagamento}</p>}
          {order.parcelas.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Parcela</th>
                  <th>Vencimento</th>
                  <th className="num">Valor</th>
                  <th>Forma de pagamento</th>
                </tr>
              </thead>
              <tbody>
                {order.parcelas.map((parcel) => (
                  <tr key={parcel.id}>
                    <td>
                      {parcel.numero} / {order.parcelas.length}
                    </td>
                    <td>{dateText(parcel.vencimento)}</td>
                    <td className="num">{moneyText(parcel.valor)}</td>
                    <td>{parcel.forma_pagamento_nome || "Não informada"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      {order.observacoes && (
        <section>
          <h2>Observações</h2>
          <p className="notes">{order.observacoes}</p>
        </section>
      )}
      <footer>Espelho do pedido — documento sem valor fiscal.</footer>
    </article>
  );
}
