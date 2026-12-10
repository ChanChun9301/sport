/**
 * Brauzer kliýenti: SQLite serwerine (/api/db) Supabase-e meňzeş sorag gurujy.
 *   const { data, error } = await db.from("teams").select("*").eq("id", id).maybeSingle();
 */

export type DbError = { message: string };
export type DbResult<T = any> = { data: T; error: DbError | null };

type Op = "select" | "insert" | "update" | "delete";
type Primitive = string | number | boolean | null;

class QueryBuilder implements PromiseLike<DbResult> {
  private op: Op = "select";
  private cols = "*";
  private filters: { col: string; val: Primitive }[] = [];
  private orExpr?: string;
  private orders: { col: string; ascending: boolean }[] = [];
  private limitN?: number;
  private vals?: unknown;
  private returning = false;
  private singleMode?: "maybe" | "one";

  constructor(private table: string) {}

  select(columns = "*") {
    if (this.op === "select") this.cols = columns;
    else this.returning = true; // insert/update(...).select() -> täze setirleri gaýtar
    return this;
  }
  insert(values: object | object[]) {
    this.op = "insert";
    this.vals = values;
    return this;
  }
  update(values: object) {
    this.op = "update";
    this.vals = values;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, val: Primitive) {
    this.filters.push({ col, val });
    return this;
  }
  or(expr: string) {
    this.orExpr = expr;
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending ?? true });
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }
  single() {
    this.singleMode = "one";
    return this;
  }

  private async run(): Promise<DbResult> {
    try {
      const res = await fetch("/api/db", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table: this.table,
          op: this.op,
          columns: this.cols,
          filters: this.filters,
          or: this.orExpr,
          order: this.orders,
          limit: this.limitN,
          values: this.vals,
          returning: this.returning,
          single: this.singleMode,
        }),
      });
      if (res.status === 401) window.dispatchEvent(new Event("auth:expired"));
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: body?.error ?? { message: `HTTP ${res.status}` } };
      }
      return { data: body?.data ?? null, error: null };
    } catch (e: any) {
      return { data: null, error: { message: e?.message ?? "Tor (network) ýalňyşlygy" } };
    }
  }

  then<R1 = DbResult, R2 = never>(
    onfulfilled?: ((value: DbResult) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export const db = {
  from(table: string) {
    return new QueryBuilder(table);
  },

  /** Realtime: tablisa üýtgände callback çagyrýar (SSE). Gaýtarýan funksiýa — unsubscribe. */
  subscribe(tables: string[], cb: (table: string) => void) {
    const es = new EventSource("/api/events");
    es.onmessage = (ev) => {
      try {
        const { table } = JSON.parse(ev.data);
        if (tables.includes(table)) cb(table);
      } catch {
        /* ignore */
      }
    };
    return () => es.close();
  },
};
