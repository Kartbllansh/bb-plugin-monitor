// Synchronous, deterministic ZIP32 (stored entries) for the XML parts of a DOCX.
function zipOfficeParts(parts) {
  'use strict';
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) throw new TypeError('Нужны части документа.');
  const paths = Object.keys(parts);
  const tooLarge = () => { throw new RangeError('Документ превышает размер ZIP32.'); };
  if (paths.length >= 0xffff) tooLarge();

  const utf8 = new TextEncoder();
  const table = new Uint32Array(256);
  for (let n = 0; n < table.length; n++) {
    let v = n;
    for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0);
    table[n] = v;
  }
  function crc32(bytes) {
    let v = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) v = (v >>> 8) ^ table[(v ^ bytes[i]) & 255];
    return (v ^ 0xffffffff) >>> 0;
  }
  const files = [], directory = [];
  let offset = 0, dirSize = 0;
  for (const path of paths) {
    const xml = Object.getOwnPropertyDescriptor(parts, path)?.value;
    if (typeof xml !== 'string') throw new TypeError('Содержимое каждой части должно быть строкой.');
    if (/[\\:\x00-\x1f]/.test(path) || path.split('/').some(s => !s || s === '.' || s === '..')) {
      throw new TypeError('Некорректное имя части документа.');
    }
    const name = utf8.encode(path), data = utf8.encode(xml);
    if (name.length > 0xffff || offset + data.length + 30 + name.length >= 0xffffffff) tooLarge();
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);                  // Version needed: 2.0
    local.setUint16(6, 0x0800, true);              // UTF-8 filenames
    local.setUint16(12, 0x0021, true);             // DOS date: 1980-01-01
    local.setUint32(14, crc32(data), true);
    local.setUint32(18, data.length, true);        // Store: both sizes are equal
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    files.push(local.buffer, name, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    // Version needed through extra-field size are common to both headers.
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(central.buffer, name);
    offset += 30 + name.length + data.length;
    dirSize += 46 + name.length;
    if (offset + dirSize + 22 >= 0xffffffff) tooLarge();
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, paths.length, true);
  end.setUint16(10, paths.length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}
