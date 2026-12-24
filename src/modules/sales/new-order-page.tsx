import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  LoaderCircle,
  Minus,
  Plus,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AccessDenied } from "@/components/shared/states";
import { termDays, termLabel } from "@/modules/catalogs/terms";
import {
  dateText,
  formatMoney,
  inputText,
  moneyText,
  parseAmount,
  quantityText,
  toCanonical,
} from "@/modules/orders/money";
import { tierText } from "@/modules/pricing/config";
import {
  aboveLimit,
  addItem,
  applyQuotes,
  discountPercent,
  draftInstallments,
  draftIssue,
  draftKey,
  draftPayload,
  draftTotals,
  emptyDraft,
  hasContent,
  isManual,
  parseDraft,
  paymentLabel,
  quoteIssue,
  removeItem,
  resetPrice,
  setPrice,
  setQuantity,
  setReason,
  stepQuantity,
  type Draft,
  type LineQuote,
} from "./cart";
import { paymentModes, steps } from "./config";
import { formatDocument } from "./clients-page";
import {
  clientOptions,
  clientsOptions,
  homeOptions,
  optionsOptions,
  pricesOptions,
  productsOptions,
  salesKey,
} from "./queries";
import { salesSubmit } from "./sales.functions";
import { Pager, QueryError, useOnline, useOrderNumber, useSalesCompany } from "./sales-ui";
const newKey = () => crypto.randomUUID();
export function SalesNewOrderPage({ clientId }: { clientId: string }) {
  const { companyId, foundation } = useSalesCompany();
  const { data: home } = useSuspenseQuery(homeOptions(companyId));
  const { data: options } = useSuspenseQuery(optionsOptions(companyId));
  const storage = draftKey(foundation.userId, companyId);
  const queryClient = useQueryClient();
  const online = useOnline();
  const number = useOrderNumber();
  // The route is client-only, so the stored cart can be read on first render.
  const [draft, setDraft] = useState<Draft>(
    () => parseDraft(localStorage.getItem(storage)) ?? emptyDraft(newKey(), options.observacoes_padrao),
  );
  const [restored] = useState(() => hasContent(draft));
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ id: string; numero: number } | null>(null);
  useEffect(() => {
    try {
      if (hasContent(draft)) localStorage.setItem(storage, JSON.stringify(draft));
      else localStorage.removeItem(storage);
    } catch {
      /* storage unavailable: the cart lives only while the screen is open */
    }
  }, [draft, storage]);
  // "Novo pedido para este cliente" arrives with the customer in the address.
  const preset = useQuery({
    ...clientOptions(companyId, clientId),
    enabled: !!clientId && draft.cliente?.id !== clientId,
  });
  // The list has no payment term; it arrives with the picked customer's details.
  const picked = useQuery({
    ...clientOptions(companyId, draft.cliente?.id ?? ""),
    enabled: !!draft.cliente,
  });
  useEffect(() => {
    const term = picked.data?.prazo_pagamento;
    if (picked.data && term !== undefined)
      setDraft((current) =>
        current.cliente?.id === picked.data.id && current.cliente.prazo !== term
          ? { ...current, cliente: { ...current.cliente, prazo: term } }
          : current,
      );
  }, [picked.data]);
  useEffect(() => {
    const client = preset.data;
    if (client && client.status === "ativo" && draft.cliente?.id !== client.id)
      void pickClient({ id: client.id, nome: client.nome, prazo: client.prazo_pagamento });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset.data]);
  const patch = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));
  // Prices come from the server for this customer and these quantities; a change is always announced.
  const wanted = draft.cliente
    ? draft.itens.flatMap((line) => {
        const units = parseAmount(line.quantidade, 3);
        return units && units > 0n
          ? [{ produto_id: line.produto_id, quantidade: toCanonical(units, 3) }]
          : [];
      })
    : [];
  const prices = useQuery({
    ...pricesOptions(companyId, draft.cliente?.id ?? "", wanted),
    enabled: wanted.length > 0,
  });
  const quotes = wanted.length ? prices.data : undefined;
  const pricing = wanted.length > 0 && !prices.data && !prices.error;
  const lastQuantities = useRef("");
  const [notice, setNotice] = useState("");
  const [moving, setMoving] = useState<{ client: Draft["cliente"]; changes: string[] } | null>(null);
  useEffect(() => {
    if (!quotes) return;
    const next = applyQuotes(draft, quotes.itens);
    const quantities = JSON.stringify(wanted);
    // The price of a tier is expected when the quantity changes; anything else is announced.
    const same = lastQuantities.current === quantities || lastQuantities.current === "";
    lastQuantities.current = quantities;
    if (next === draft) return;
    const changes = next.itens.flatMap((line, index) => {
      const before = draft.itens[index];
      return before && before.preco_venda !== line.preco_venda
        ? [`${line.descricao}: ${moneyText(before.preco_venda)} para ${moneyText(line.preco_venda)}`]
        : [];
    });
    if (same && changes.length) setNotice(`Preços atualizados. ${changes.join("; ")}.`);
    setDraft(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, draft]);
  /** Changing the customer with products in the cart asks before repricing them. */
  async function pickClient(client: Draft["cliente"]) {
    if (!client || !draft.itens.length) {
      patch({ cliente: client, etapa: client ? 1 : 0 });
      return;
    }
    const itens = draft.itens.map((line) => ({
      produto_id: line.produto_id,
      quantidade: toCanonical(parseAmount(line.quantidade, 3) || 1000n, 3),
    }));
    try {
      const answer = await queryClient.fetchQuery(pricesOptions(companyId, client.id, itens));
      const next = applyQuotes(draft, answer.itens);
      const changes = next.itens.flatMap((line, index) => {
        const before = draft.itens[index];
        const from = before?.preco_tabela ?? before?.preco_venda;
        const to = line.preco_tabela ?? line.preco_venda;
        return from && from !== to
          ? [`${line.descricao}: ${moneyText(from)} para ${moneyText(to)}`]
          : [];
      });
      if (changes.length) setMoving({ client, changes });
      else patch({ cliente: client, etapa: 1 });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível consultar os preços.");
    }
  }
  const submit = useServerFn(salesSubmit);
  const sending = useMutation({
    mutationFn: submit,
    onSuccess: async (result) => {
      setSent(result);
      setError("");
      // A fresh key: the next order is a different order.
      setDraft(emptyDraft(newKey(), options.observacoes_padrao));
      await queryClient.invalidateQueries({ queryKey: salesKey(companyId) });
    },
    onError: (failure) => {
      // A refused price means a table changed: the new prices are read and shown at once.
      void queryClient.invalidateQueries({ queryKey: [...salesKey(companyId), "precos"] });
      setError(
        navigator.onLine
          ? failure.message
          : "Sem conexão. O pedido ainda NÃO foi enviado; ele continua salvo neste aparelho. Tente de novo quando a internet voltar.",
      );
    },
  });
  if (!home.pode_criar) return <AccessDenied />;
  if (sent)
    return (
      <div className="sv-done">
        <CircleCheck size={54} />
        <h1>Pedido {number(sent.numero)} enviado</h1>
        <p>O escritório já recebeu o pedido. Ele fica aguardando aprovação.</p>
        <Button asChild>
          <Link to="/vendas/pedidos/$id" params={{ id: sent.id }}>
            Ver o pedido
          </Link>
        </Button>
        <Button variant="outline" onClick={() => setSent(null)}>
          <Plus />
          Lançar outro pedido
        </Button>
      </div>
    );
  const totals = draftTotals(draft);
  const issue = draftIssue(draft, options) || (quotes ? quoteIssue(draft, quotes.itens) : "");
  const step = draft.etapa;
  const blocked =
    step === 0
      ? !draft.cliente
      : step === 1
        ? !draft.itens.length
        : step === 2
          ? !!issue && !issue.includes("prazo") && !issue.includes("parcelas")
          : !!issue;
  return (
    <div className="sv-wizard">
      <div className="sv-row">
        <h1 className="sv-title">Novo pedido</h1>
        {hasContent(draft) && (
          <button
            type="button"
            className="sv-link"
            onClick={() => {
              setDraft(emptyDraft(newKey(), options.observacoes_padrao));
              setError("");
            }}
          >
            Descartar
          </button>
        )}
      </div>
      <ol className="sv-steps" aria-label="Etapas do pedido">
        {steps.map((label, index) => (
          <li key={label} aria-current={index === step ? "step" : undefined} data-done={index < step}>
            <span>{index < step ? <Check size={13} /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {restored && step < 4 && (
        <p className="sv-note">
          Este pedido estava em andamento e ainda não foi enviado. Continue de onde parou.
        </p>
      )}
      {notice && (
        <p className="sv-note" role="status">
          {notice}{" "}
          <button type="button" className="sv-link" onClick={() => setNotice("")}>
            Entendi
          </button>
        </p>
      )}
      {step > 0 && prices.error && <QueryError error={prices.error} />}
      {step > 0 && quotes?.tabela.situacao === "ok" && (
        <p className="sv-sub">Tabela de preços: {quotes.tabela.nome}</p>
      )}
      {step === 0 && (
        <ClientStep
          companyId={companyId}
          draft={draft}
          onPick={(client) => void pickClient(client)}
        />
      )}
      {step === 1 && <ProductStep companyId={companyId} draft={draft} setDraft={setDraft} />}
      {step === 2 && (
        <ReviewStep draft={draft} setDraft={setDraft} options={options} issue={blocked ? issue : ""} quotes={quotes?.itens ?? []} />
      )}
      {step === 3 && (
        <PaymentStep draft={draft} patch={patch} options={options} today={home.hoje} issue={issue} />
      )}
      {step === 4 && (
        <Summary draft={draft} today={home.hoje} formas={options.formas} issue={issue} />
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <div className="sv-bar">
        <div className="sv-bar-total">
          <small>
            {draft.itens.length} {draft.itens.length === 1 ? "produto" : "produtos"}
          </small>
          <strong>{formatMoney(totals.net)}</strong>
        </div>
        {step > 0 && (
          <Button variant="outline" onClick={() => patch({ etapa: step - 1 })} disabled={sending.isPending}>
            <ArrowLeft />
            Voltar
          </Button>
        )}
        {step < 4 ? (
          <Button onClick={() => patch({ etapa: step + 1 })} disabled={blocked || pricing}>
            Continuar
            <ArrowRight />
          </Button>
        ) : (
          <Button onClick={() => setConfirm(true)} disabled={!!issue || pricing || !!prices.error || sending.isPending || !online}>
            {sending.isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
            Enviar pedido
          </Button>
        )}
      </div>
      <AlertDialog open={!!moving} onOpenChange={(open) => !open && setMoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recalcular os preços do pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              Para {moving?.client?.nome}, os preços mudam: {moving?.changes.join("; ")}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (moving) {
                  // The change was just confirmed, so it is not announced again.
                  lastQuantities.current = "-";
                  patch({ cliente: moving.client, etapa: 1 });
                }
                setMoving(null);
              }}
            >
              Recalcular
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enviar este pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              {draft.cliente?.nome} · {formatMoney(totals.net)}. Depois de enviado, o pedido só pode
              ser alterado pelo escritório.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Revisar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // A second tap while the first send is running does nothing.
                if (sending.isPending) return;
                sending.mutate({
                  data: { companyId, chave: draft.chave, values: draftPayload(draft, home.hoje) },
                });
              }}
            >
              Enviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
function useSearch() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, setText, q, page, setPage };
}
function ClientStep({
  companyId,
  draft,
  onPick,
}: {
  companyId: string;
  draft: Draft;
  onPick: (client: Draft["cliente"]) => void;
}) {
  const search = useSearch();
  const query = useQuery({
    ...clientsOptions(companyId, search.q, search.page),
    enabled: !draft.cliente,
  });
  const detail = useQuery({
    ...clientOptions(companyId, draft.cliente?.id ?? ""),
    enabled: !!draft.cliente,
  });
  if (draft.cliente)
    return (
      <section className="sv-card sv-facts">
        <div>
          <dt>Cliente</dt>
          <dd>{draft.cliente.nome}</dd>
        </div>
        {detail.data && (
          <>
            <div>
              <dt>CPF / CNPJ</dt>
              <dd>{formatDocument(detail.data.cpf_cnpj) || "—"}</dd>
            </div>
            <div>
              <dt>Cidade</dt>
              <dd>{[detail.data.cidade, detail.data.uf].filter(Boolean).join("/") || "—"}</dd>
            </div>
            <div>
              <dt>Telefone</dt>
              <dd>{detail.data.telefone || "—"}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Prazo de pagamento</dt>
          <dd>{termLabel(draft.cliente.prazo) || "Não definido"}</dd>
        </div>
        <button type="button" className="sv-link" onClick={() => onPick(null)}>
          Trocar cliente
        </button>
      </section>
    );
  return (
    <>
      <label className="sv-search">
        <Search size={17} />
        <input
          type="search"
          value={search.text}
          onChange={(event) => search.setText(event.target.value)}
          placeholder="Pesquisar cliente"
          aria-label="Pesquisar cliente"
        />
        {query.isFetching && <LoaderCircle size={16} className="animate-spin" />}
      </label>
      {query.error ? (
        <QueryError error={query.error} />
      ) : !query.data ? (
        <p className="sv-empty">Carregando clientes...</p>
      ) : query.data.itens.length ? (
        <>
          <ul className="sv-list">
            {query.data.itens.map((client) => (
              <li key={client.id}>
                <button
                  type="button"
                  className="sv-card sv-card-link"
                  onClick={() => onPick({ id: client.id, nome: client.nome, prazo: "" })}
                >
                  <div className="sv-card-body">
                    <strong className="sv-clip">{client.nome}</strong>
                    <small>
                      {[formatDocument(client.cpf_cnpj), client.cidade].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Pager page={search.page} total={query.data.total} onPage={search.setPage} />
        </>
      ) : (
        <p className="sv-empty">Nenhum cliente encontrado na sua carteira.</p>
      )}
    </>
  );
}
function Stepper({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="sv-stepper">
      <button type="button" aria-label={`Diminuir ${label}`} onClick={() => onChange(stepQuantity(value, -1))}>
        <Minus size={16} />
      </button>
      <input
        inputMode="decimal"
        value={value}
        aria-label={`Quantidade de ${label}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="button" aria-label={`Aumentar ${label}`} onClick={() => onChange(stepQuantity(value, 1))}>
        <Plus size={16} />
      </button>
    </div>
  );
}
function ProductStep({
  companyId,
  draft,
  setDraft,
}: {
  companyId: string;
  draft: Draft;
  setDraft: (update: (draft: Draft) => Draft) => void;
}) {
  const search = useSearch();
  const [category, setCategory] = useState("");
  const { data: options } = useSuspenseQuery(optionsOptions(companyId));
  const query = useQuery(
    productsOptions(companyId, draft.cliente?.id ?? "", search.q, category, search.page),
  );
  return (
    <>
      <label className="sv-search">
        <Search size={17} />
        <input
          type="search"
          value={search.text}
          onChange={(event) => search.setText(event.target.value)}
          placeholder="Descrição ou código do produto"
          aria-label="Pesquisar produtos"
        />
        {query.isFetching && <LoaderCircle size={16} className="animate-spin" />}
      </label>
      {options.categorias.length > 0 && (
        <div className="sv-chips" role="group" aria-label="Categoria">
          <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>
            Todas
          </button>
          {options.categorias.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={category === item.id}
              onClick={() => {
                setCategory(item.id);
                search.setPage(1);
              }}
            >
              {item.nome}
            </button>
          ))}
        </div>
      )}
      {query.error ? (
        <QueryError error={query.error} />
      ) : !query.data ? (
        <p className="sv-empty">Carregando produtos...</p>
      ) : query.data.itens.length ? (
        <>
          <ul className="sv-list">
            {query.data.itens.map((product) => {
              const line = draft.itens.find((item) => item.produto_id === product.id);
              return (
                <li key={product.id} className="sv-card sv-product">
                  <div className="sv-card-body">
                    <strong>{product.descricao}</strong>
                    <small>
                      Cód. {product.codigo}
                      {product.unidade ? ` · ${product.unidade}` : ""}
                      {product.categoria ? ` · ${product.categoria}` : ""}
                    </small>
                    <div className="sv-row">
                      <strong className="sv-price">
                        {product.preco.preco === null ? "Sem preço" : moneyText(line?.preco_venda ?? product.preco.preco)}
                      </strong>
                      {product.estoque !== null && (
                        <small>Estoque: {quantityText(product.estoque) || "0"}</small>
                      )}
                    </div>
                    {product.preco.quantidade_minima && (
                      <small>Mínimo: {quantityText(product.preco.quantidade_minima)}</small>
                    )}
                    {product.preco.faixas?.map((tier, index, tiers) => (
                      <small key={tier.a_partir}>
                        {tierText(tiers, index)}: {moneyText(tier.preco)}
                      </small>
                    ))}
                    {product.preco.preco === null && <small>{product.preco.mensagem}</small>}
                  </div>
                  {line ? (
                    <Stepper
                      value={line.quantidade}
                      label={product.descricao}
                      onChange={(value) =>
                        setDraft((current) =>
                          value === "0"
                            ? removeItem(current, product.id)
                            : setQuantity(current, product.id, value),
                        )
                      }
                    />
                  ) : (
                    <Button
                      size="sm"
                      disabled={product.preco.preco === null}
                      onClick={() =>
                        setDraft((current) =>
                          addItem(
                            current,
                            {
                            produto_id: product.id,
                            codigo: product.codigo,
                            descricao: product.descricao,
                            unidade: product.unidade,
                              preco_venda: product.preco_venda,
                            },
                            product.preco.quantidade_minima
                              ? quantityText(product.preco.quantidade_minima)
                              : "1",
                          ),
                        )
                      }
                    >
                      <Plus />
                      Adicionar
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <Pager page={search.page} total={query.data.total} onPage={search.setPage} />
        </>
      ) : (
        <p className="sv-empty">Nenhum produto encontrado.</p>
      )}
    </>
  );
}
type Rules = {
  permitir_desconto: boolean;
  limite_desconto: number | null;
  acima_limite: "bloquear" | "autorizar";
  pode_alterar_preco: boolean;
};
function ReviewStep({
  draft,
  setDraft,
  options,
  issue,
  quotes,
}: {
  draft: Draft;
  setDraft: (update: (draft: Draft) => Draft) => void;
  options: Rules;
  issue: string;
  quotes: readonly LineQuote[];
}) {
  const totals = draftTotals(draft);
  return (
    <>
      <p className="sv-sub">Cliente: {draft.cliente?.nome}</p>
      <ul className="sv-list">
        {draft.itens.map((line, index) => (
          <li key={line.produto_id} className="sv-card sv-product">
            <div className="sv-card-body">
              <strong>{line.descricao}</strong>
              <small>
                {moneyText(line.preco_tabela ?? line.preco_venda)}
                {line.unidade ? ` / ${line.unidade}` : ""}
              </small>
              {options.pode_alterar_preco && (
                <label className="sv-field">
                  Preço unitário
                  <input
                    inputMode="decimal"
                    value={line.preco_tabela === undefined ? inputText(line.preco_venda) : line.preco_venda}
                    onChange={(event) =>
                      setDraft((current) => setPrice(current, line.produto_id, event.target.value))
                    }
                  />
                </label>
              )}
              {isManual(line) && (
                <label className="sv-field">
                  Justificativa do preço
                  <input
                    maxLength={300}
                    placeholder={
                      quotes.find((quote) => quote.produto_id === line.produto_id)?.origem === "cadastro"
                        ? "Opcional"
                        : "Obrigatória"
                    }
                    value={line.preco_justificativa ?? ""}
                    onChange={(event) =>
                      setDraft((current) => setReason(current, line.produto_id, event.target.value))
                    }
                  />
                  <button
                    type="button"
                    className="sv-link"
                    onClick={() => setDraft((current) => resetPrice(current, line.produto_id))}
                  >
                    Voltar ao preço da tabela
                  </button>
                </label>
              )}
              <strong className="sv-price">
                {totals.subtotals[index] == null ? "—" : formatMoney(totals.subtotals[index] ?? 0n)}
              </strong>
            </div>
            <div className="sv-line-actions">
              <Stepper
                value={line.quantidade}
                label={line.descricao}
                onChange={(value) => setDraft((current) => setQuantity(current, line.produto_id, value))}
              />
              <button
                type="button"
                className="sv-link sv-danger"
                onClick={() => setDraft((current) => removeItem(current, line.produto_id))}
              >
                <Trash2 size={14} />
                Remover
              </button>
            </div>
          </li>
        ))}
      </ul>
      <section className="sv-card sv-totals">
        <div className="sv-row">
          <span>Total dos produtos</span>
          <span>{formatMoney(totals.total)}</span>
        </div>
        {options.permitir_desconto && (
          <label className="sv-field">
            Desconto (R$)
            <input
              inputMode="decimal"
              value={draft.desconto}
              placeholder="0,00"
              onChange={(event) =>
                setDraft((current) => ({ ...current, desconto: event.target.value }))
              }
            />
            <small>
              {totals.discount && totals.discount > 0n
                ? `${discountPercent(totals.total, totals.discount)}% do pedido. `
                : ""}
              {options.limite_desconto === null
                ? ""
                : `Seu limite é ${String(options.limite_desconto).replace(".", ",")}%.`}
            </small>
          </label>
        )}
        <div className="sv-row sv-total">
          <span>Valor do pedido</span>
          <span>{formatMoney(totals.net)}</span>
        </div>
      </section>
      {!issue && options.acima_limite === "autorizar" && aboveLimit(draft, options) && (
        <p className="sv-note">
          O desconto passa do seu limite. O pedido pode ser enviado, mas só será aprovado depois que um
          responsável autorizar.
        </p>
      )}
      {issue && (
        <p className="error-message" role="alert">
          {issue}
        </p>
      )}
    </>
  );
}
function PaymentStep({
  draft,
  patch,
  options,
  today,
  issue,
}: {
  draft: Draft;
  patch: (changes: Partial<Draft>) => void;
  options: { formas: { id: string; nome: string }[] };
  today: string;
  issue: string;
}) {
  const term = !!draft.cliente && termDays(draft.cliente.prazo).length > 0;
  const parcels = issue ? [] : draftInstallments(draft, today);
  return (
    <>
      <div className="sv-chips" role="group" aria-label="Condição de pagamento">
        {paymentModes
          .filter((mode) => mode.value !== "prazo" || term)
          .map((mode) => (
            <button
              key={mode.value}
              type="button"
              aria-pressed={draft.pagamento === mode.value}
              onClick={() => patch({ pagamento: mode.value })}
            >
              {mode.value === "prazo" && draft.cliente
                ? `Prazo do cliente (${termLabel(draft.cliente.prazo)})`
                : mode.label}
            </button>
          ))}
      </div>
      <section className="sv-card sv-form">
        {draft.pagamento === "parcelado" && (
          <label>
            Quantidade de parcelas
            <select
              value={draft.parcelas}
              onChange={(event) => patch({ parcelas: Number(event.target.value) })}
            >
              {Array.from({ length: 11 }, (_, index) => index + 2).map((count) => (
                <option key={count} value={count}>
                  {count}x
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Forma de pagamento
          <select value={draft.forma} onChange={(event) => patch({ forma: event.target.value })}>
            <option value="">Não informar</option>
            {options.formas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Observações do pedido
          <textarea
            rows={3}
            maxLength={4000}
            value={draft.observacoes}
            onChange={(event) => patch({ observacoes: event.target.value })}
          />
        </label>
      </section>
      {parcels.length > 0 && (
        <section className="sv-card">
          {parcels.map((parcel, index) => (
            <div className="sv-row" key={parcel.vencimento + index}>
              <small>
                {index + 1}/{parcels.length} · {dateText(parcel.vencimento)}
              </small>
              <span>{moneyText(parcel.valor)}</span>
            </div>
          ))}
        </section>
      )}
      {issue && (
        <p className="error-message" role="alert">
          {issue}
        </p>
      )}
    </>
  );
}
function Summary({
  draft,
  today,
  formas,
  issue,
}: {
  draft: Draft;
  today: string;
  formas: { id: string; nome: string }[];
  issue: string;
}) {
  const totals = draftTotals(draft);
  const parcels = issue ? [] : draftInstallments(draft, today);
  const method = formas.find((item) => item.id === draft.forma)?.nome;
  return (
    <>
      <p className="sv-note">Confira tudo antes de enviar. O pedido ainda não foi enviado.</p>
      <section className="sv-card sv-facts">
        <div>
          <dt>Cliente</dt>
          <dd>{draft.cliente?.nome}</dd>
        </div>
        <div>
          <dt>Pagamento</dt>
          <dd>
            {paymentLabel(draft)}
            {method ? ` · ${method}` : ""}
          </dd>
        </div>
        {draft.observacoes && (
          <div>
            <dt>Observações</dt>
            <dd className="sv-pre">{draft.observacoes}</dd>
          </div>
        )}
      </section>
      <section className="sv-card">
        {draft.itens.map((line, index) => (
          <div className="sv-row" key={line.produto_id}>
            <small>
              {line.quantidade} {line.unidade} × {moneyText(line.preco_venda.replace(",", "."))} — {line.descricao}
            </small>
            <span>{formatMoney(totals.subtotals[index] ?? 0n)}</span>
          </div>
        ))}
      </section>
      <section className="sv-card sv-totals">
        <div className="sv-row">
          <span>Total dos produtos</span>
          <span>{formatMoney(totals.total)}</span>
        </div>
        {!!totals.discount && totals.discount > 0n && (
          <div className="sv-row">
            <span>Desconto ({discountPercent(totals.total, totals.discount)}%)</span>
            <span>− {formatMoney(totals.discount)}</span>
          </div>
        )}
        <div className="sv-row sv-total">
          <span>Valor do pedido</span>
          <span>{formatMoney(totals.net)}</span>
        </div>
        {parcels.map((parcel, index) => (
          <div className="sv-row" key={parcel.vencimento + index}>
            <small>
              Parcela {index + 1}/{parcels.length} · {dateText(parcel.vencimento)}
            </small>
            <small>{moneyText(parcel.valor)}</small>
          </div>
        ))}
      </section>
      {issue && (
        <p className="error-message" role="alert">
          {issue}
        </p>
      )}
    </>
  );
}
