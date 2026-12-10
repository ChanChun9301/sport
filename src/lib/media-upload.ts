export async function uploadMedia(file: File): Promise<{ url: string; id: string }> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/media/upload", { method: "POST", credentials: "same-origin", body: form });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message || `Ýükleme şowsuz: HTTP ${response.status}`);
  return body.data;
}
