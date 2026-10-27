import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BYTES = 3 * 1024 * 1024;
const USER_AGENT = 'Cinder/0.1 (+local-first web data client)';

export class CrawlError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function normalizeUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new CrawlError('Enter a complete URL, including https://.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new CrawlError('Only HTTP and HTTPS URLs are supported.');
  if (url.username || url.password) throw new CrawlError('URLs with embedded credentials are not supported.');
  url.hash = '';
  return url.toString();
}

function privateAddress(address) {
  if (address === 'localhost' || address === 'localhost.localdomain') return true;
  const version = net.isIP(address);
  if (version === 4) {
    const parts = address.split('.').map(Number);
    return parts[0] === 10 || parts[0] === 127 || parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
      (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19));
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    return normalized === '::1' || normalized === '::' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb') || normalized.startsWith('::ffff:127.') || normalized.startsWith('::ffff:10.') || normalized.startsWith('::ffff:192.168.');
  }
  return false;
}

export async function validateTarget(value) {
  const url = new URL(normalizeUrl(value));
  if (process.env.CINDER_ALLOW_PRIVATE_URLS === '1') return url;
  if (privateAddress(url.hostname)) throw new CrawlError('Private and loopback addresses are blocked by default.', 403);
  let records;
  try { records = await dns.lookup(url.hostname, { all: true, verbatim: true }); }
  catch { throw new CrawlError(`Could not resolve ${url.hostname}. Check the address and try again.`, 422); }
  if (records.some(({ address }) => privateAddress(address))) throw new CrawlError('This URL resolves to a private network address and was blocked.', 403);
  return url;
}

export async function readLimited(response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new CrawlError('The response is larger than the 3 MB local safety limit.', 413);
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

export async function safeFetch(value, options = {}) {
  let current = normalizeUrl(value);
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const url = await validateTarget(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout ?? 15000);
    let response;
    try {
      response = await fetch(url, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5' },
      });
    } catch (error) {
      if (error.name === 'AbortError') throw new CrawlError('The page took too long to respond. Try again or choose another URL.', 504);
      throw new CrawlError('The page could not be reached. Check the URL or the site’s availability.', 502);
    } finally { clearTimeout(timer); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new CrawlError('The site returned a redirect without a destination.', 502);
      current = new URL(location, url).toString();
      continue;
    }
    return { response, url: url.toString() };
  }
  throw new CrawlError('Too many redirects while loading this URL.', 502);
}
