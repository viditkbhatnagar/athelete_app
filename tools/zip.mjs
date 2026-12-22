// Just enough of the zip format to pack an export for testing.
import { crc32, deflateRawSync } from 'node:zlib';

export function zip(files) {
  const parts = [],
    index = [];
  let at = 0;
  for (const [name, text] of files) {
    const path = Buffer.from(name),
      raw = Buffer.from(text),
      body = deflateRawSync(raw),
      sizes = Buffer.alloc(16);
    sizes.writeUInt32LE(0, 0); // time and date
    sizes.writeUInt32LE(crc32(raw), 4);
    sizes.writeUInt32LE(body.length, 8);
    sizes.writeUInt32LE(raw.length, 12);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(8, 8); // deflate
    sizes.copy(head, 10);
    head.writeUInt16LE(path.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(8, 10);
    sizes.copy(entry, 12);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(head, path, body);
    index.push(entry, path);
    at += head.length + path.length + body.length;
  }
  const list = Buffer.concat(index),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}
