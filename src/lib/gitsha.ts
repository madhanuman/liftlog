/** Git-Blob-SHA (wie `git hash-object`): sha1("blob <grösse>\0" + Inhalt). Damit lässt sich ein
 * zwischengespeichertes Bild mit dem sha aus der GitHub-Contents-API vergleichen. */
export async function gitBlobSha(data: Blob | Uint8Array): Promise<string> {
  const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(await data.arrayBuffer());
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  const digest = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
