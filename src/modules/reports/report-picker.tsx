import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown, LoaderCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { reportOptions } from "./reports.functions";
export type PickerSource =
  "clientes" | "fornecedores" | "produtos" | "categorias" | "categorias-financeiras" | "contas";
/** Searchable filter fed by the report permission, not by the registry screens. */
export function ReportPicker({
  id,
  companyId,
  source,
  value,
  label,
  onChange,
  onLabel,
}: {
  id: string;
  companyId: string;
  source: PickerSource;
  value: string;
  label: string;
  onChange: (value: string) => void;
  onLabel: (label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const load = useServerFn(reportOptions);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const query = useQuery({
    queryKey: ["reports", companyId, "options", source, q, value],
    queryFn: () => load({ data: { companyId, source, q, selected: value || null } }),
    enabled: open || !!value,
    staleTime: 30_000,
  });
  const selected = value ? (query.data?.selected?.label ?? "") : "";
  useEffect(() => {
    onLabel(selected);
    // Only the resolved label matters; the callback identity changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="catalog-relation"
          aria-label={label}
        >
          <span className="truncate">{value ? selected || "Selecionado" : "Todos"}</span>
          <ChevronsUpDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-32px)] p-2">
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
        <div className="catalog-options" role="listbox" aria-label={label}>
          <Button type="button" variant="ghost" className="catalog-option" onClick={() => pick("")}>
            Todos{!value && <Check />}
          </Button>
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
              aria-selected={value === option.id}
              key={option.id}
              variant="ghost"
              className="catalog-option"
              onClick={() => pick(option.id)}
            >
              <span>{option.label}</span>
              {value === option.id && <Check />}
            </Button>
          ))}
          {query.data && !query.data.options.length && (
            <p className="p-3 text-xs text-muted-foreground">Nenhum cadastro encontrado.</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
