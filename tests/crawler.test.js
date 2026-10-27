import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, parsePage, CrawlError } from '../server/crawler.js';
import { extractSchema } from '../server/extract.js';

test('normalizeUrl accepts public HTTP URLs and strips fragments', () => {
  assert.equal(normalizeUrl('https://example.com/docs#getting-started'), 'https://example.com/docs');
});

test('normalizeUrl rejects unsupported protocols', () => {
  assert.throws(() => normalizeUrl('file:///etc/passwd'), CrawlError);
});

test('parsePage produces metadata, markdown, and absolute links', () => {
  const page = parsePage(`<html lang="en"><head><title>Example</title><meta name="description" content="A test page"></head><body><nav>Skip me</nav><main><h1>Hello</h1><p>A <strong>small</strong> page with <a href="/docs">documentation</a>.</p><ul><li>First</li><li>Second</li></ul></main></body></html>`, 'https://example.com/start');
  assert.equal(page.title, 'Example');
  assert.equal(page.metadata.language, 'en');
  assert.match(page.markdown, /# Hello/);
  assert.match(page.markdown, /\*\*small\*\*/);
  assert.match(page.markdown, /- First/);
  assert.deepEqual(page.links, ['https://example.com/docs']);
  assert.doesNotMatch(page.markdown, /Skip me/);
});

test('extractSchema projects typed fields, arrays, and absolute attributes', () => {
  const html = `<main><h1>Catalog</h1><span class="count">1,250 products</span><a class="item" href="/one">First</a><a class="item" href="/two">Second</a><section><h2>Details</h2><span class="available">yes</span></section></main>`;
  const result = extractSchema(html, {
    type: 'object',
    required: ['title'],
    properties: {
      title: { type: 'string', selector: 'h1' },
      count: { type: 'integer', selector: '.count' },
      items: { type: 'array', selector: 'a.item', items: { type: 'string', attribute: 'href', absolute: true } },
      details: { type: 'object', selector: 'section', properties: { available: { type: 'boolean', selector: '.available' } } },
    },
  }, 'https://example.com/catalog');
  assert.deepEqual(result, {
    title: 'Catalog',
    count: 1250,
    items: ['https://example.com/one', 'https://example.com/two'],
    details: { available: true },
  });
});

test('extractSchema rejects missing required fields', () => {
  assert.throws(() => extractSchema('<main></main>', { type: 'object', required: ['title'], properties: { title: { type: 'string', selector: 'h1' } } }, 'https://example.com'), /Required field/);
});
