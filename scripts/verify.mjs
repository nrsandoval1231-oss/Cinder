import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright-core';

const root = process.cwd();
const artifacts = path.join(root, 'artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const children = [];
const results = { api: {}, ui: {}, search: null };
const launch = (args) => {
  const child = spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', () => {});
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  children.push(child);
  return child;
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (url) => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { const response = await fetch(url); if (response.ok) return; } catch {}
    await wait(250);
  }
  throw new Error(`Timed out waiting for ${url}`);
};
const request = async (mode, body) => {
  const response = await fetch(`http://127.0.0.1:8787/api/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${mode}: ${data.error}`);
  return data;
};
let browser;
try {
  launch(['server/index.js']);
  launch(['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '7100']);
  await waitFor('http://127.0.0.1:8787/api/health');
  await waitFor('http://127.0.0.1:7100/');

  const scrape = await request('scrape', { url: 'https://example.com' });
  if (scrape.data.title !== 'Example Domain' || !scrape.data.markdown.includes('documentation examples')) throw new Error('Scrape did not return expected content');
  results.api.scrape = { status: 'passed', words: scrape.data.metadata.words };
  const mapped = await request('map', { url: 'https://example.com', limit: 10 });
  results.api.map = { status: 'passed', links: mapped.data.links.length };
  const crawled = await request('crawl', { url: 'https://example.com', limit: 1, maxDepth: 0 });
  results.api.crawl = { status: 'passed', pages: crawled.data.pagesFound };
  const schema = { type: 'object', required: ['title'], properties: { title: { type: 'string', selector: 'title' }, description: { type: 'string', selector: 'p' } } };
  const extracted = await request('extract', { url: 'https://example.com', schema });
  if (extracted.data.json.title !== 'Example Domain') throw new Error('Extract did not return the expected title');
  results.api.extract = { status: 'passed', json: extracted.data.json };
  const rendered = await request('scrape', { url: 'https://example.com', render: true });
  if (rendered.data.metadata.rendered !== true || rendered.data.title !== 'Example Domain') throw new Error('Rendered scrape did not return the expected page');
  results.api.render = { status: 'passed', rendered: rendered.data.metadata.rendered };
  try {
    const searched = await request('search', { query: 'Example Domain', limit: 3 });
    results.search = { status: 'passed', results: searched.data.results.length };
  } catch (error) { results.search = { status: 'provider-unavailable', message: error.message }; }

  browser = await chromium.launch({ executablePath: process.env.CINDER_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:7100/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Run scrape' }).click();
  await page.getByText('200 OK').waitFor({ timeout: 30000 });
  await page.getByRole('tab', { name: 'Extract', exact: true }).click();
  await page.getByLabel('Extraction JSON Schema').waitFor();
  await page.locator('.render-toggle input').check();
  await page.getByRole('button', { name: 'Run extract' }).click();
  await page.locator('.extract-output').waitFor({ timeout: 30000 });
  const structuredOutput = await page.locator('.extract-output > pre').textContent();
  if (!structuredOutput.includes('"title": "Example Domain"')) throw new Error('Extract UI did not show structured output');
  await page.screenshot({ path: path.join(artifacts, 'cinder-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: /^Runs(?:\s+\d+)?$/ }).click();
  await page.getByRole('heading', { name: 'Runs', exact: true }).waitFor();
  const rows = await page.locator('.table-row:not(.table-head)').count();
  if (rows < 2) throw new Error('Runs page did not show recorded requests');
  await page.getByRole('button', { name: 'Playground', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(artifacts, 'cinder-mobile.png'), fullPage: true });
  await page.getByRole('tab', { name: 'Extract', exact: true }).click();
  await page.getByLabel('Extraction JSON Schema').waitFor();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.locator('.sidebar.mobile-open').waitFor();
  results.ui = { status: 'passed', runRows: rows, extractedTitle: 'Example Domain', mobileExtract: true, consoleErrors: errors };
  if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`);
  fs.writeFileSync(path.join(artifacts, 'verification.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  if (browser) await browser.close();
  for (const child of children) child.kill('SIGTERM');
  await wait(350);
}
