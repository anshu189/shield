/* Chart images: shrink + convert in the browser, then store.
   Cloud: private Supabase Storage bucket "charts", files under "<user id>/<date>/<id>.webp".
   Local mode: the optimized image is kept inline (data URL) in the day entry. */

import { supabase } from "./supabase";

export interface ChartImage {
  id: string;
  path?: string; // cloud: storage path
  src?: string; // local mode: data URL
  w: number;
  h: number;
  bytes: number; // after optimizing
  original: number; // before optimizing
  type: string; // image/webp (image/jpeg where the browser can't encode WebP)
  at: string;
}

const BUCKET = "charts";
const MAX_SIDE = 2400; // keeps retina screenshots readable
const MAX_INPUT = 25 * 1024 * 1024;
export const MAX_PER_DAY = 12;

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

/* any browser-readable image → WebP, at most 2400 px on the long side */
export async function optimize(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  if (file.size > MAX_INPUT) throw new Error("Image is larger than 25 MB.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("That file isn't an image this browser can read.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  let blob = await toBlob(canvas, "image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.86); // Safari without WebP encoding
  if (!blob) throw new Error("Couldn't convert the image.");
  return { blob, w, h };
}

const readAsDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

/* optimize + store one image; returns the entry to keep on the day */
export async function addChart(file: Blob, date: string, userId: string | null): Promise<ChartImage> {
  const { blob, w, h } = await optimize(file);
  const id = crypto.randomUUID();
  const base = { id, w, h, bytes: blob.size, original: file.size, type: blob.type, at: new Date().toISOString() };
  const sb = supabase();
  if (!sb || !userId) return { ...base, src: await readAsDataUrl(blob) };
  const path = `${userId}/${date}/${id}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(/bucket not found/i.test(error.message) ? "Image storage isn't set up yet. Run supabase/schema.sql." : error.message);
  return { ...base, path };
}

export async function deleteCharts(images: ChartImage[]) {
  const paths = images.flatMap((i) => (i.path ? [i.path] : []));
  const sb = supabase();
  if (!sb || !paths.length) return;
  await sb.storage.from(BUCKET).remove(paths);
}

/* every file of one user (for account deletion) */
export async function deleteAllCharts(userId: string) {
  const sb = supabase();
  if (!sb) return;
  const bucket = sb.storage.from(BUCKET);
  const { data: dates } = await bucket.list(userId, { limit: 1000 });
  for (const d of dates ?? []) {
    const { data: files } = await bucket.list(`${userId}/${d.name}`, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${userId}/${d.name}/${f.name}`);
    if (paths.length) await bucket.remove(paths);
  }
}

/* private files are shown through short-lived signed links, cached per path */
const signed = new Map<string, { url: string; until: number }>();

export async function chartUrls(images: ChartImage[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const need: string[] = [];
  const now = Date.now();
  for (const i of images) {
    if (i.src) out[i.id] = i.src;
    else if (i.path) {
      const hit = signed.get(i.path);
      if (hit && hit.until > now + 60_000) out[i.id] = hit.url;
      else need.push(i.path);
    }
  }
  const sb = supabase();
  if (sb && need.length) {
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(need, 3600);
    for (const s of data ?? []) {
      if (!s.signedUrl || !s.path) continue;
      signed.set(s.path, { url: s.signedUrl, until: now + 3600_000 });
    }
  }
  for (const i of images) if (!out[i.id] && i.path && signed.has(i.path)) out[i.id] = signed.get(i.path)!.url;
  return out;
}

export const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
