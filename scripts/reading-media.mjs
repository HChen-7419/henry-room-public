import { open, realpath } from 'node:fs/promises';
import path from 'node:path';

/** Resolve only public same-site files; never fetch remote author images. */
export function localMediaPath(value, root, origin = 'https://example.com') {
  if (!value || /^(?:data:|blob:)/i.test(value)) return null;
  let url;
  try { url = new URL(value, origin + '/'); } catch { return null; }
  if (url.origin !== origin) return null;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return null; }
  const target = path.resolve(root, '.' + pathname);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}

/** Header-only dimensions. Unknown formats and orientation-bearing JPEGs stay unknown. */
export function imageDimensions(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 10 && /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) {
    return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }
  if (bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    const kind = bytes.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
    if (kind === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a) {
      return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    }
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1], length = bytes.readUInt16BE(offset + 2);
      if (length < 2 || offset + 2 + length > bytes.length) return null;
      // EXIF can rotate the displayed aspect ratio. Do not guess orientation.
      if (marker === 0xe1 && bytes.toString('ascii', offset + 4, offset + 8) === 'Exif') return null;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 7) {
        return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

export default function readingMedia({ publicRoot = path.resolve('public'), origin } = {}) {
  publicRoot = path.resolve(publicRoot);
  const cache = new Map();
  return async function transform(tree) {
    const actualRoot = await realpath(publicRoot).catch(() => null);
    async function visit(node) {
      if (node.type === 'element' && ['iframe', 'video', 'audio'].includes(node.tagName)) {
        const props = node.properties || (node.properties = {});
        if (node.tagName === 'iframe') props.loading ||= 'lazy';
        else if (props.preload === undefined && !props.autoplay && !props.autoPlay) props.preload = 'none';
      }
      if (node.type === 'element' && node.tagName === 'img') {
        const props = node.properties || (node.properties = {});
        props.loading ||= 'lazy';
        props.decoding ||= 'async';
        if (!props.width || !props.height) {
          const filename = localMediaPath(props.src, publicRoot, origin);
          if (filename) {
            if (!cache.has(filename)) cache.set(filename, (async () => {
              try {
                const actual = await realpath(filename);
                if (!actualRoot || !actual.startsWith(actualRoot + path.sep)) return null;
                const file = await open(actual, 'r');
                try {
                  const header = Buffer.alloc(65536);
                  const { bytesRead } = await file.read(header, 0, header.length, 0);
                  return imageDimensions(header.subarray(0, bytesRead));
                } finally { await file.close(); }
              } catch { return null; }
            })());
            const size = await cache.get(filename);
            if (size?.width > 0 && size?.height > 0) {
              // Do not change an author-specified dimension or its aspect ratio.
              if (!props.width && !props.height) Object.assign(props, size);
            }
          }
        }
      }
      for (const child of node.children || []) await visit(child);
    }
    await visit(tree);
  };
}

/** Native adapter for the already-installed Markdown processor; no legacy engine. */
export function readingMediaPlugin(options) {
  const transform = readingMedia(options);
  return {
    name: 'henry-reading-media',
    raw(node) {
      const value = rawMediaHints(node.value);
      if (value !== node.value) return { type: 'raw', value };
    },
    element: {
      filter: ['img', 'iframe', 'video', 'audio'],
      async visit(node, context) {
        const copy = { type: 'element', tagName: node.tagName, properties: { ...node.properties } };
        await transform(copy);
        for (const [name, value] of Object.entries(copy.properties)) {
          if (node.properties?.[name] !== value) context.setProperty(node, name, value);
        }
      },
    },
  };
}


/** Author HTML is passed through as raw nodes by the installed renderer.
 * Add hints only to complete opening tags, preserving every other original byte.
 * Consume whole quoted attributes/comments/script/style blocks, never their text.
 */
export function rawMediaHints(html) {
  return String(html).replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?[A-Za-z][A-Za-z0-9:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, tag => {
    const opening = tag.match(/^<(img|iframe|video|audio)\b/i);
    if (!opening) return tag;
    const name = opening[1].toLowerCase(), attrs = new Set();
    const rest = tag.slice(opening[0].length, tag.length - 1);
    for (const match of rest.matchAll(/([:\w-]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g)) attrs.add(match[1].toLowerCase());
    let hint = '';
    if (['img', 'iframe'].includes(name) && !attrs.has('loading')) hint += ' loading="lazy"';
    if (name === 'img' && !attrs.has('decoding')) hint += ' decoding="async"';
    if (['video', 'audio'].includes(name) && !attrs.has('preload') && !attrs.has('autoplay')) hint += ' preload="none"';
    return tag.slice(0, opening[0].length) + hint + tag.slice(opening[0].length);
  });
}
