import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CrawlError, normalizeUrl, validateTarget } from './http.js';

const MAX_HTML_BYTES = 3 * 1024 * 1024;

function installedBrowser() {
  const candidates = [
    process.env.CINDER_CHROME_PATH,
    process.platform === 'win32' && 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    process.platform === 'win32' && 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.platform === 'win32' && 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    process.platform === 'win32' && 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    process.platform === 'darwin' && '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    process.platform === 'darwin' && '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate));
}

export async function createRenderer() {
  const executablePath = installedBrowser();
  if (!executablePath) throw new CrawlError('JavaScript rendering needs Chrome, Chromium, or Edge. Set CINDER_CHROME_PATH to an installed browser executable.', 503);
  let browser;
  try {
    browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-dev-shm-usage'] });
  } catch {
    throw new CrawlError('The rendering browser could not start. Check CINDER_CHROME_PATH and browser permissions.', 503);
  }
  const validatedOrigins = new Map();
  const validate = async (value) => {
    const origin = new URL(value).origin;
    if (!validatedOrigins.has(origin)) validatedOrigins.set(origin, await validateTarget(value));
    return validatedOrigins.get(origin);
  };
  return {
    executablePath,
    async render(value) {
      const target = normalizeUrl(value);
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', ignoreHTTPSErrors: false });
      const page = await context.newPage();
      let safetyError;
      await page.route('**/*', async (route) => {
        const requestUrl = route.request().url();
        if (requestUrl.startsWith('about:')) return route.continue();
        try {
          await validate(requestUrl);
          return await route.continue();
        } catch (error) {
          safetyError ||= error;
          return route.abort('blockedbyclient');
        }
      });
      try {
        const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(750);
        if (safetyError) throw safetyError;
        await validateTarget(page.url());
        const html = await page.content();
        if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) throw new CrawlError('The rendered document is larger than the 3 MB local safety limit.', 413);
        return { html, url: page.url(), status: response?.status() || 200 };
      } catch (error) {
        if (error instanceof CrawlError) throw error;
        if (safetyError) throw safetyError;
        if (error.name === 'TimeoutError') throw new CrawlError('The JavaScript page took too long to render.', 504);
        throw new CrawlError('The page could not be rendered. It may require authentication or block automated browsers.', 502);
      } finally {
        await context.close();
      }
    },
    async close() { await browser.close(); },
  };
}
