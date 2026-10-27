import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scrapePage, extractPage, mapSite, crawlSite, searchWeb, CrawlError } from './crawler.js';
import { store } from './store.js';

const app = express();
const port = Number(process.env.CINDER_API_PORT || 8787);
app.use(express.json({ limit: '64kb' }));

const asyncRoute = (handler) => async (request, response) => {
  try { await handler(request, response); }
  catch (error) {
    const status = error instanceof CrawlError ? error.status : error.message === 'Keep at least one local API key.' ? 400 : 500;
    response.status(status).json({ error: error.message || 'The request could not be completed.' });
  }
};

const bounded = (value, fallback, max) => Math.min(max, Math.max(1, Number(value) || fallback));

app.get('/api/health', (_request, response) => response.json({ status: 'ok', service: 'cinder-local', version: '0.1.0' }));
app.get('/api/runs', (_request, response) => response.json({ runs: store.all().runs }));
app.delete('/api/runs/:id', (request, response) => { store.deleteRun(request.params.id); response.status(204).end(); });
app.get('/api/keys', (_request, response) => response.json({ keys: store.all().keys }));
app.post('/api/keys', (request, response) => {
  const name = String(request.body.name || '').trim();
  if (!name) return response.status(400).json({ error: 'Give this key a name.' });
  response.status(201).json({ key: store.createKey(name.slice(0, 60)) });
});
app.delete('/api/keys/:id', asyncRoute(async (request, response) => { store.deleteKey(request.params.id); response.status(204).end(); }));
app.get('/api/usage', (_request, response) => {
  const runs = store.all().runs;
  const pages = runs.reduce((total, run) => total + (run.pageCount || 1), 0);
  const successful = runs.filter((run) => run.status === 'completed').length;
  const byMode = Object.fromEntries(['scrape', 'crawl', 'map', 'search', 'extract'].map((mode) => [mode, runs.filter((run) => run.mode === mode).length]));
  response.json({ requests: runs.length, pages, successful, successRate: runs.length ? Math.round(successful / runs.length * 100) : 0, byMode, recent: runs.slice(0, 14).reverse() });
});

const execute = (mode, operation) => asyncRoute(async (request, response) => {
  const started = Date.now();
  try {
    const data = await operation(request.body);
    const run = store.addRun({ id: crypto.randomUUID(), mode, status: 'completed', input: request.body.url || request.body.query, createdAt: new Date().toISOString(), durationMs: Date.now() - started, pageCount: data.pagesFound || (['scrape', 'extract'].includes(mode) ? 1 : data.results?.length || data.links?.length || 1), data });
    response.json(run);
  } catch (error) {
    store.addRun({ id: crypto.randomUUID(), mode, status: 'failed', input: request.body.url || request.body.query, createdAt: new Date().toISOString(), durationMs: Date.now() - started, pageCount: 0, error: error.message });
    throw error;
  }
});

app.post('/api/scrape', execute('scrape', ({ url, render }) => scrapePage(url, { render: render === true })));
app.post('/api/extract', execute('extract', ({ url, schema, render }) => extractPage(url, schema, { render: render === true })));
app.post('/api/map', execute('map', ({ url, limit, render }) => mapSite(url, bounded(limit, 25, 100), { render: render === true })));
app.post('/api/crawl', execute('crawl', ({ url, limit, maxDepth, render }) => crawlSite(url, bounded(limit, 8, 15), Math.min(3, Math.max(0, Number(maxDepth) || 0)), { render: render === true })));
app.post('/api/search', execute('search', ({ query, limit }) => searchWeb(String(query || ''), bounded(limit, 6, 10))));

const directory = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(directory, '../dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (_request, response) => response.sendFile(path.join(dist, 'index.html')));
}

app.listen(port, '127.0.0.1', () => console.log(`Cinder API listening on http://127.0.0.1:${port}`));
