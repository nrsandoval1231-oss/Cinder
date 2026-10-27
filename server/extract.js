import * as cheerio from 'cheerio';
import { CrawlError } from './http.js';

const TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object']);

function scalar(element, schema, pageUrl) {
  let value = schema.attribute ? element.attr(schema.attribute) : element.text().replace(/\s+/g, ' ').trim();
  if (value == null) return null;
  if (schema.absolute && schema.attribute) {
    try { value = new URL(value, pageUrl).toString(); } catch { return null; }
  }
  if (schema.type === 'string') return String(value);
  if (schema.type === 'number' || schema.type === 'integer') {
    const cleaned = String(value).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0];
    if (cleaned === undefined) return null;
    const number = Number(cleaned);
    if (!Number.isFinite(number)) return null;
    return schema.type === 'integer' ? Math.trunc(number) : number;
  }
  if (schema.type === 'boolean') {
    if (/^(true|yes|1)$/i.test(String(value))) return true;
    if (/^(false|no|0)$/i.test(String(value))) return false;
    return null;
  }
  return null;
}

function project(scope, schema, $, pageUrl, path, required, depth) {
  if (depth > 5) throw new CrawlError('Extraction schemas can be nested up to five levels.', 422);
  if (!schema || !TYPES.has(schema.type)) throw new CrawlError(`${path} must declare a supported type.`, 422);
  if (schema.type === 'object') {
    const selected = schema.selector ? scope.find(schema.selector).first() : scope;
    if (schema.selector && !selected.length) {
      if (required) throw new CrawlError(`Required field ${path} did not match ${schema.selector}.`, 422);
      return null;
    }
    if (!schema.properties || typeof schema.properties !== 'object') throw new CrawlError(`${path} must declare properties.`, 422);
    const entries = Object.entries(schema.properties);
    if (entries.length > 50) throw new CrawlError(`${path} has more than 50 properties.`, 422);
    const requiredFields = new Set(schema.required || []);
    return Object.fromEntries(entries.map(([key, child]) => [key, project(selected, child, $, pageUrl, `${path}.${key}`, requiredFields.has(key), depth + 1)]));
  }
  if (!schema.selector || typeof schema.selector !== 'string') throw new CrawlError(`${path} needs a CSS selector.`, 422);
  let matches;
  try { matches = scope.find(schema.selector); } catch { throw new CrawlError(`${path} has an invalid CSS selector.`, 422); }
  if (!matches.length) {
    if (required) throw new CrawlError(`Required field ${path} did not match ${schema.selector}.`, 422);
    return schema.type === 'array' ? [] : null;
  }
  if (schema.type === 'array') {
    const itemSchema = { type: 'string', ...schema.items };
    if (!TYPES.has(itemSchema.type) || itemSchema.type === 'array') throw new CrawlError(`${path}.items has an unsupported type.`, 422);
    const limit = Math.min(100, Math.max(1, Number(schema.maxItems) || 100));
    return matches.slice(0, limit).map((_, element) => scalar($(element), itemSchema, pageUrl)).get().filter((value) => value !== null);
  }
  return scalar(matches.first(), schema, pageUrl);
}

export function extractSchema(html, schema, pageUrl) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema) || schema.type !== 'object') {
    throw new CrawlError('Extraction requires a JSON Schema object with type "object".', 422);
  }
  const $ = cheerio.load(html);
  return project($.root(), schema, $, pageUrl, '$', true, 0);
}
