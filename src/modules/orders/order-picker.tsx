import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchText } from "@/modules/catalogs/validation";
import { orderPicker } from "./orders.functions";
export type PickerOption = Awaited<ReturnType<typeof orderPicker>>["options"][number];
export function OrderPicker({
  companyId,
  source,
  value,
  fallback,
  onSelect,
  label,
  placeholder,
  disabled = false,
  clearable = false,
  invalid = false,
  bothPartners = false,
  id,
}: {
  companyId: string;
  source: "clientes" | "fornecedores" | "produtos";
  value: string | null;
  fallback: string;
  onSelect: (option: PickerOption | null) => void;
  label: string;
  placeholder: string;
  disabled?: boolean;
  clearable?: boolean;
  invalid?: boolean;
  /** Lets the user switch between the customer and the supplier registry. */
  bothPartners?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState(source);
  const active = bothPartners && source !== "produtos" ? tab : source;
  const getOptions = useServerFn(orderPicker);
  const valid = searchText.safeParse(text);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText.safeParse(text).success) {
        setQ(text.trim());
        setPage(1);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);
  const needsLabel = !!value && !fallback;
  const query = useQuery({
    queryKey: ["order-options", companyId, active, q, page, needsLabel ? value : null],
    queryFn: () =>
      getOptions({
        data: { companyId, source: active, q, page, selected: needsLabel ? value : null },
      }),
    enabled: open || needsLabel,
    staleTime: 30_000,
  });
  const selectedLabel = fallback || query.data?.selected?.label || "";
  const select = (option: PickerOption | null) => {
    onSelect(option);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          type="button"
          disabled={disabled}
          className="catalog-relation"
          aria-label={label}
          aria-invalid={invalid}
        >
          <span className="truncate">{value ? selectedLabel || "Selecionado" : placeholder}</span>
          <ChevronsUpDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-32px)] p-2">
        {bothPartners && source !== "produtos" && (
          <div className="partner-tabs" role="group" aria-label="Cadastro">
            {(["clientes", "fornecedores"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={active === item}
                onClick={() => {
                  setTab(item);
                  setPage(1);
                }}
              >
                {item === "clientes" ? "Clientes" : "Fornecedores"}
              </button>
            ))}
          </div>
        )}
        <label className="catalog-search">
          <Search size={15} />
          <input
            autoFocus
            aria-label={`Pesquisar ${label.toLowerCase()}`}
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
            placeholder="Pesquisar..."
          />
        </label>
        {!valid.success && (
          <p role="alert" className="error-message">
            {valid.error.issues[0]?.message}
          </p>
        )}
        <div className="catalog-options" role="listbox" aria-label={label}>
          {clearable && (
            <Button
              type="button"
              variant="ghost"
              className="catalog-option"
              onClick={() => select(null)}
            >
              Todos{!value && <Check />}
            </Button>
          )}
          {query.isPending && (
            <div className="p-3 text-muted-foreground" role="status">
              <LoaderCircle className="animate-spin" size={16} />
            </div>
          )}
          {query.isError && (
            <p role="alert" className="error-message">
              {query.error.message}
            </p>
          )}
          {query.data?.options.map((option) => (
            <Button
              type="button"
              role="option"
              aria-selected={value === option.value}
              key={option.value}
              variant="ghost"
              className="catalog-option"
              onClick={() => select(option)}
            >
              <span>{option.label}</span>
              {value === option.value && <Check />}
            </Button>
          ))}
          {query.data && !query.data.options.length && (
            <p className="p-3 text-xs text-muted-foreground">Nenhum cadastro ativo encontrado.</p>
          )}
        </div>
        {query.data && query.data.total > 20 && (
          <div className="flex items-center justify-between border-t pt-2">
            <Button
              title="Opções anteriores"
              aria-label="Opções anteriores"
              type="button"
              size="icon"
              variant="ghost"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-xs text-muted-foreground">
              {page} / {Math.ceil(query.data.total / 20)}
            </span>
            <Button
              title="Próximas opções"
              aria-label="Próximas opções"
              type="button"
              size="icon"
              variant="ghost"
              disabled={page * 20 >= query.data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
