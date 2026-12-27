// DiscordPHP Message Studio — Interoperable URL share-link codec.
// Shared contract with D.PHP (ShareLinkCodec.php):
//   - Compressed:   v1.<unpadded-base64url(deflate-raw(utf8-json))>   (JS CompressionStream('deflate-raw') == PHP gzdeflate/gzinflate)
//   - Uncompressed: v1u.<unpadded-base64url(utf8-json)>  (also decodes j1.<base64url(utf8-json)>)
//   - URL param:    #state=<token>  (also accepts ?state= and ?data= on load, normalizing to #state=)

export const CANONICAL_STUDIO_URL = 'https://discordphp.org/studio.html';
export const MAX_DECOMPRESSED_BYTES = 65536; // 64 KiB safety limit matching D.PHP

export function bytesToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(input) {
  const clean = String(input ?? '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(clean)) {
    throw new Error('Invalid base64url token.');
  }
  const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readStreamWithLimit(stream, maxBytes) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch {}
      throw new Error(`Decoded payload exceeds the ${maxBytes}-byte safety limit.`);
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function deflateRaw(bytes) {
  if (typeof CompressionStream === 'undefined') {
    return null;
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return readStreamWithLimit(stream, MAX_DECOMPRESSED_BYTES * 2);
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support DecompressionStream("deflate-raw").');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return readStreamWithLimit(stream, MAX_DECOMPRESSED_BYTES);
}

/**
 * Encodes a standard Discord JSON payload into `v1.<deflate-raw>` when smaller, else `v1u.<raw>`.
 */
export async function encodeStateToken(payload) {
  const json = JSON.stringify(payload);
  const utf8 = new TextEncoder().encode(json);
  const uncompressed = `v1u.${bytesToBase64Url(utf8)}`;

  try {
    const compressedBytes = await deflateRaw(utf8);
    if (compressedBytes) {
      const compressed = `v1.${bytesToBase64Url(compressedBytes)}`;
      return compressed.length < uncompressed.length ? compressed : uncompressed;
    }
  } catch {
    // Fall back to uncompressed v1u token if raw-deflate is unavailable.
  }
  return uncompressed;
}

/**
 * Decodes `v1.`, `v1u.`, or `j1.` tokens back into a parsed JSON object.
 */
export async function decodeStateToken(token) {
  const clean = String(token ?? '').trim();
  const dot = clean.indexOf('.');
  if (dot <= 0) {
    throw new Error('Share token must begin with "v1.", "v1u.", or "j1.".');
  }
  const prefix = clean.slice(0, dot);
  const body = clean.slice(dot + 1);
  if (!body) {
    throw new Error('Share token body is empty.');
  }

  const rawBytes = base64UrlToBytes(body);
  let utf8;
  if (prefix === 'v1') {
    utf8 = await inflateRaw(rawBytes);
  } else if (prefix === 'v1u' || prefix === 'j1') {
    if (rawBytes.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new Error(`Decoded payload exceeds the ${MAX_DECOMPRESSED_BYTES}-byte safety limit.`);
    }
    utf8 = rawBytes;
  } else {
    throw new Error(`Unsupported share token version "${prefix}".`);
  }

  const text = new TextDecoder('utf-8', { fatal: true }).decode(utf8);
  return JSON.parse(text);
}

/**
 * Extracts a state token from a full URL, hash fragment, query string, or bare token.
 */
export function extractTokenFromInput(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) return null;

  if (/^(v1|v1u|j1)\.[A-Za-z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }

  const tryParams = (str) => {
    const params = new URLSearchParams(str);
    return params.get('state') || params.get('data') || null;
  };

  if (trimmed.startsWith('#') || trimmed.startsWith('?')) {
    return tryParams(trimmed.slice(1));
  }

  try {
    const url = new URL(trimmed);
    const fromHash = url.hash ? tryParams(url.hash.slice(1)) : null;
    if (fromHash) return fromHash;
    const fromSearch = url.search ? tryParams(url.search.slice(1)) : null;
    if (fromSearch) return fromSearch;
  } catch {
    // Not a URL; caller may parse as raw JSON instead.
  }

  return null;
}

/**
 * Reads an incoming share token from window.location (#state=, ?state=, or ?data=).
 */
export function readLocationStateToken(loc = window.location) {
  if (loc.hash) {
    const hashToken = new URLSearchParams(loc.hash.slice(1)).get('state')
      || new URLSearchParams(loc.hash.slice(1)).get('data');
    if (hashToken) return { token: hashToken, fromQuery: false };
  }
  if (loc.search) {
    const searchToken = new URLSearchParams(loc.search.slice(1)).get('state')
      || new URLSearchParams(loc.search.slice(1)).get('data');
    if (searchToken) return { token: searchToken, fromQuery: true };
  }
  return { token: null, fromQuery: false };
}

/**
 * Normalizes ?state= / ?data= into #state=<token> so payloads stay out of server logs/Referer.
 */
export function normalizeLocationHash(token) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('state');
  url.searchParams.delete('data');
  url.hash = token ? `state=${token}` : '';
  window.history.replaceState(null, '', url.toString());
}

export function buildShareUrl(token, baseUrl = CANONICAL_STUDIO_URL) {
  const cleanBase = String(baseUrl || CANONICAL_STUDIO_URL).split('#')[0].split('?')[0];
  return `${cleanBase}#state=${token}`;
}
