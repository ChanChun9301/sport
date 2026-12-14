import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "./table";
import { cn } from "@/lib/utils";

export type SortDir = "asc" | "desc";

export interface SortState<K extends string = string> {
  key: K;
  dir: SortDir;
}

export function toggleSort<K extends string>(
  prev: SortState<K> | null,
  key: K,
  defaultDir: SortDir = "asc",
): SortState<K> {
  if (!prev || prev.key !== key) return { key, dir: defaultDir };
  return { key, dir: prev.dir === "asc" ? "desc" : "asc" };
}

export function compareValues(a: unknown, b: unknown, dir: SortDir = "asc"): number {
  const mult = dir === "asc" ? 1 : -1;
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof a === "number" && typeof b === "number") {
    return (a - b) * mult;
  }
  if (typeof a === "boolean" && typeof b === "boolean") {
    return ((a ? 1 : 0) - (b ? 1 : 0)) * mult;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" }) * mult;
}

export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: SortState<K> | null,
  accessor: (row: T, key: K) => unknown,
): T[] {
  if (!sort) return [...rows];
  return [...rows].sort((ra, rb) => compareValues(accessor(ra, sort.key), accessor(rb, sort.key), sort.dir));
}

interface SortableHeadProps<K extends string> {
  label: string;
  sortKey: K;
  sort: SortState<K> | null;
  onSort: (key: K) => void;
  className?: string;
  align?: "left" | "center" | "right";
}

export function SortableHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  className,
  align = "left",
}: SortableHeadProps<K>) {
  const active = sort?.key === sortKey;
  const justify =
    align === "center" ? "justify-center" : align === "right" ? "justify-end" : "justify-start";

  return (
    <TableHead className={cn("select-none", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1.5 w-full font-medium hover:text-foreground transition-colors cursor-pointer",
          justify,
          active ? "text-foreground font-semibold" : "text-muted-foreground",
        )}
      >
        <span>{label}</span>
        {active ? (
          sort.dir === "asc" ? (
            <ArrowUp className="size-3.5 text-primary shrink-0" />
          ) : (
            <ArrowDown className="size-3.5 text-primary shrink-0" />
          )
        ) : (
          <ArrowUpDown className="size-3.5 opacity-45 shrink-0" />
        )}
      </button>
    </TableHead>
  );
}
