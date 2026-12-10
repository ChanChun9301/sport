import { apiFetch } from "./session-token";

export type UploadPurpose = "gallery" | "logo" | "avatar" | "player";

export type TaggedPlayer = {
  id?: string;
  name: string;
  team_name?: string;
};

export async function uploadMedia(
  file: File,
  options?: {
    purpose?: UploadPurpose;
    title?: string;
    description?: string;
    sport?: string;
    match_id?: string;
    tagged_players?: TaggedPlayer[];
  },
): Promise<{
  id: string;
  url: string;
  original_name: string;
  media_type: "image" | "video";
  size_bytes: number;
  match_id?: string | null;
  tagged_players?: TaggedPlayer[];
}> {
  const form = new FormData();
  if (options?.purpose) form.append("purpose", options.purpose);
  if (options?.title) form.append("title", options.title);
  if (options?.description) form.append("description", options.description);
  if (options?.sport) form.append("sport", options.sport);
  if (options?.match_id) form.append("match_id", options.match_id);
  if (options?.tagged_players && options.tagged_players.length > 0) {
    form.append("tagged_players", JSON.stringify(options.tagged_players));
  }
  form.append("file", file);

  const response = await apiFetch("/api/media/upload", {
    method: "POST",
    body: form,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error?.message || `Ýükleme şowsuz: HTTP ${response.status}`);
  }
  return body.data;
}
