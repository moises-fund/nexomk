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
import { catalogOptions } from "./catalogs.functions";
import { searchText } from "./validation";
export function RelationPicker({
  companyId,
  kind,
  value,
  onChange,
  label,
  disabled = false,
  exclude = null,
  fallback = "",
  id,
}: {
  companyId: string;
  kind: "categorias" | "unidades";
  value: string | null;
  onChange: (value: string | null) => void;
  label: string;
  disabled?: boolean;
  exclude?: string | null;
  fallback?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const getOptions = useServerFn(catalogOptions);
  const valid = searchText.safeParse(text);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText.safeParse(text).success) {
        setQ(text);
        setPage(1);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);
  const query = useQuery({
    queryKey: ["catalog-options", companyId, kind, q, page, value],
    queryFn: () => getOptions({ data: { companyId, kind, q, page, selected: value } }),
    enabled: open || !!value,
    staleTime: 30_000,
  });
  const selectedLabel = query.data?.selected?.label ?? fallback ?? "";
  const select = (next: string | null) => {
    onChange(next);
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
        >
          <span className="truncate">
            {value ? selectedLabel || "Selecionado" : "Não informada"}
          </span>
          <ChevronsUpDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-32px)] p-2">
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
          <Button
            type="button"
            variant="ghost"
            className="catalog-option"
            onClick={() => select(null)}
          >
            Não informada{!value && <Check />}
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
          {query.data?.options
            .filter((o) => o.value !== exclude)
            .map((option) => (
              <Button
                type="button"
                role="option"
                aria-selected={value === option.value}
                key={option.value}
                variant="ghost"
                className="catalog-option"
                onClick={() => select(option.value)}
              >
                <span>{option.label}</span>
                {value === option.value && <Check />}
              </Button>
            ))}
          {query.data && !query.data.options.length && (
            <p className="p-3 text-xs text-muted-foreground">Nenhum resultado.</p>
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
