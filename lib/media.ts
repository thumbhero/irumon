import { del, put } from "@vercel/blob";

// Images live in Vercel Blob (connect a Blob store to the project; it adds BLOB_READ_WRITE_TOKEN).
export const hasMedia = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export async function saveImage(folder: string, name: string, b64: string, mime: string) {
  const ext = mime === "image/png" ? "png" : "jpg";
  const r = await put(`${folder}/${name}.${ext}`, Buffer.from(b64, "base64"), {
    access: "public",
    addRandomSuffix: true,
    contentType: mime,
  });
  return r.url;
}

export async function deleteImages(urls: string[]) {
  const list = urls.filter(Boolean);
  if (list.length) await del(list);
}

export async function deletePrefix(prefix: string) {
  const { list } = await import("@vercel/blob");
  let cursor: string | undefined;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    if (r.blobs.length) await del(r.blobs.map((b) => b.url));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
}
