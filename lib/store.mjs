// The private store: one JSON file for each document, in a Vercel Blob store that only this project can read.
// For tests and local use, STORE_DIR names a folder to use instead.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BlobPreconditionFailedError, del, get, put } from '@vercel/blob';

const blob = {
  path: name => `dashboard/${name}.json`,
  async read(name) {
    const found = await get(this.path(name), { access: 'private', useCache: false });
    // a compressed answer carries the weak form of the tag, W/"…", which a write doesn't accept
    return found && { value: await new Response(found.stream).json(), etag: found.blob.etag.replace(/^W\//, '') };
  },
  async write(name, value, etag) {
    const options = { access: 'private', contentType: 'application/json', allowOverwrite: true, ...(etag && { ifMatch: etag }) };
    await put(this.path(name), JSON.stringify(value), options);
  },
  async remove(name) {
    await del(this.path(name));
  },
};

const folder = {
  path: name => join(process.env.STORE_DIR, `${name}.json`),
  async read(name) {
    const text = await readFile(this.path(name), 'utf8').catch(() => null);
    return text && { value: JSON.parse(text) };
  },
  async write(name, value) {
    await mkdir(process.env.STORE_DIR, { recursive: true });
    await writeFile(this.path(name), JSON.stringify(value));
  },
  async remove(name) {
    await rm(this.path(name), { force: true });
  },
};

export const store = process.env.STORE_DIR ? folder : blob;

/* Reads a document, changes it and writes it back, starting over if someone else wrote in between. The last try writes regardless:
   the phone sends the same days again within hours, so a lost change mends itself and a refused one wouldn't. */
export async function update(name, change, tries = 6) {
  const old = await store.read(name);
  try {
    await store.write(name, change(old?.value), tries > 1 ? old?.etag : undefined);
  } catch (error) {
    if (!(error instanceof BlobPreconditionFailedError)) throw error;
    await new Promise(done => setTimeout(done, Math.random() * 400));
    await update(name, change, tries - 1);
  }
}
