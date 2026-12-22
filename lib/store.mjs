// The private store: one JSON file for each document, in a Vercel Blob store that only this project can read.
// For tests and local use, STORE_DIR names a folder to use instead.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BlobPreconditionFailedError, del, get, put } from '@vercel/blob';

const blob = {
  path: name => `dashboard/${name}.json`,
  async read(name) {
    const found = await get(this.path(name), { access: 'private', useCache: false });
    return found && { value: await new Response(found.stream).json(), etag: found.blob.etag };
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

/* reads a document, changes it and writes it back, starting over if someone else wrote in between */
export async function update(name, change, tries = 4) {
  const old = await store.read(name);
  try {
    await store.write(name, change(old?.value), old?.etag);
  } catch (error) {
    if (!(error instanceof BlobPreconditionFailedError) || tries < 2) throw error;
    await update(name, change, tries - 1);
  }
}
