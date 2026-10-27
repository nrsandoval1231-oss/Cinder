import * as cheerio from 'cheerio';
import { CrawlError, normalizeUrl, readLimited, safeFetch } from './http.js';
import { createRenderer } from './renderer.js';
import { extractSchema } from './extract.js';

export { CrawlError, normalizeUrl } from './http.js';

function markdownFrom(node, $, listDepth = 0) {
  if (node.type === 'text') return node.data.replace(/\s+/g, ' ');
  if (node.type !== 'tag' && node.type !== 'root') return '';
  const element = $(node);
  const children = () => element.contents().map((_, child) => markdownFrom(child, $, listDepth)).get().join('');
  const name = node.name?.toLowerCase();
  if (['script', 'style', 'noscript', 'svg', 'iframe'].includes(name)) return '';
  if (/^h[1-6]$/.test(name)) return `\n\n${'#'.repeat(Number(name[1]))} ${children().trim()}\n\n`;
  if (name === 'p') return `\n\n${children().trim()}\n\n`;
  if (name === 'br') return '\n';
  if (name === 'a') {
    const text = children().trim();
    const href = element.attr('href');
    return href && text ? `[${text}](${href})` : text;
  }
  if (name === 'li') return `\n${'  '.repeat(listDepth)}- ${children().trim()}`;
  if (name === 'ul' || name === 'ol') return `\n${element.contents().map((_, child) => markdownFrom(child, $, listDepth + 1)).get().join('')}\n`;
  if (name === 'pre') return `\n\n\`\`\`\n${element.text().trim()}\n\`\`\`\n\n`;
  if (name === 'code' && node.parent?.name !== 'pre') return `\`${element.text()}\``;
  if (name === 'blockquote') return `\n\n> ${children().trim().replace(/\n/g, '\n> ')}\n\n`;
  if (name === 'img') return element.attr('alt') ? `![${element.attr('alt')}](${element.attr('src') || ''})` : '';
  if (['strong', 'b'].includes(name)) return `**${children().trim()}**`;
  if (['em', 'i'].includes(name)) return `*${children().trim()}*`;
  return children();
}

export function parsePage(html, pageUrl, statusCode = 200) {
  const $ = cheerio.load(html);
  const title = $('meta[property="og:title"]').attr('content') || $('title').first().text().trim() || pageUrl;
  const description = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '';
  const links = [...new Set($('a[href]').map((_, element) => {
    try { return new URL($(element).attr('href'), pageUrl).toString().split('#')[0]; } catch { return null; }
  }).get().filter(Boolean))];
  $('script, style, noscript, nav, footer, form, [role="navigation"], .cookie-banner').remove();
  const root = $('article').first().length ? $('article').first() : $('main').first().length ? $('main').first() : $('body');
  const markdown = markdownFrom(root[0], $).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    url: pageUrl,
    title,
    description,
    markdown,
    html: $.html(root),
    links,
    metadata: {
      title,
      description,
      language: $('html').attr('lang') || null,
      canonical: $('link[rel="canonical"]').attr('href') || null,
      image: $('meta[property="og:image"]').attr('content') || null,
      statusCode,
      contentType: 'text/html',
      words: markdown ? markdown.split(/\s+/).length : 0,
    },
  };
}

async function loadDocument(value, { render = false, renderer } = {}) {
  if (render) {
    if (renderer) return renderer.render(value);
    const owned = await createRenderer();
    try { return await owned.render(value); } finally { await owned.close(); }
  }
  const { response, url } = await safeFetch(value);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    await response.body?.cancel();
    throw new CrawlError(`Expected an HTML page but received ${contentType || 'an unknown content type'}.`, 415);
  }
  return { html: await readLimited(response), url, status: response.status };
}

export async function scrapePage(value, options = {}) {
  const started = Date.now();
  const { html, url, status } = await loadDocument(value, options);
  const result = parsePage(html, url, status);
  result.metadata.rendered = Boolean(options.render);
  result.durationMs = Date.now() - started;
  return result;
}

export async function extractPage(value, schema, options = {}) {
  const started = Date.now();
  const { html, url, status } = await loadDocument(value, options);
  const page = parsePage(html, url, status);
  const json = extractSchema(html, schema, url);
  page.metadata.rendered = Boolean(options.render);
  return { ...page, json, schema, durationMs: Date.now() - started };
}

export async function mapSite(value, limit = 25, options = {}) {
  const result = await scrapePage(value, options);
  const origin = new URL(result.url).origin;
  return { ...result, links: result.links.filter((link) => new URL(link).origin === origin).slice(0, limit) };
}

export async function crawlSite(value, limit = 8, maxDepth = 2, options = {}) {
  const start = normalizeUrl(value);
  const origin = new URL(start).origin;
  const queue = [{ url: start, depth: 0 }];
  const visited = new Set();
  const pages = [];
  const errors = [];
  const renderer = options.render ? await createRenderer() : undefined;
  try {
    while (queue.length && pages.length < limit) {
      const current = queue.shift();
      if (!current || visited.has(current.url)) continue;
      visited.add(current.url);
      try {
        const page = await scrapePage(current.url, { ...options, renderer });
        pages.push({ ...page, depth: current.depth });
        if (current.depth < maxDepth) {
          for (const link of page.links) {
            if (new URL(link).origin === origin && !visited.has(link) && queue.length + pages.length < limit * 3) queue.push({ url: link, depth: current.depth + 1 });
          }
        }
      } catch (error) {
        errors.push({ url: current.url, message: error.message });
      }
    }
  } finally {
    if (renderer) await renderer.close();
  }
  return { startUrl: start, pages, errors, pagesFound: pages.length };
}

export async function searchWeb(query, limit = 6) {
  if (!query.trim()) throw new CrawlError('Enter a search query.');
  const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const { response } = await safeFetch(endpoint);
  const html = await readLimited(response);
  const $ = cheerio.load(html);
  const results = $('.result').map((_, element) => {
    const anchor = $(element).find('.result__a').first();
    let url = anchor.attr('href') || '';
    try {
      const parsed = new URL(url, 'https://duckduckgo.com');
      url = parsed.searchParams.get('uddg') || parsed.toString();
    } catch { url = ''; }
    return { title: anchor.text().trim(), url, description: $(element).find('.result__snippet').first().text().trim() };
  }).get().filter((item) => item.title && item.url).slice(0, limit);
  if (!results.length) throw new CrawlError('No results were returned. The public search provider may be rate-limiting requests; try again shortly.', 502);
  return { query, results, provider: 'DuckDuckGo public HTML' };
}
