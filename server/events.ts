import type { Response } from "express";

// Ýönekeý SSE hub: Supabase realtime (postgres_changes) ornuny tutýar.
const clients = new Set<Response>();

export function addClient(res: Response) {
  clients.add(res);
  res.on("close", () => clients.delete(res));
}

export function emitChange(table: string) {
  const payload = `data: ${JSON.stringify({ table })}\n\n`;
  for (const res of clients) res.write(payload);
}

setInterval(() => {
  for (const res of clients) res.write(": ping\n\n");
}, 25_000).unref();
