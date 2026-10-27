import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, Braces, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleHelp, Clock3, Code2, Copy, ExternalLink,
  FileCode2, FileText, Globe2, Hash, KeyRound, Layers3, Link2, LoaderCircle,
  Map, Menu, MoreHorizontal, Play, Plus, Search, Settings2, ShieldCheck,
  Sparkles, SquareTerminal, Trash2, X, Zap,
} from 'lucide-react';

const modes = [
  { id: 'scrape', label: 'Scrape', icon: FileText, description: 'Clean markdown, HTML, links, and metadata from one page.' },
  { id: 'crawl', label: 'Crawl', icon: Layers3, description: 'Follow same-site links and collect a bounded set of pages.' },
  { id: 'map', label: 'Map', icon: Map, description: 'Discover the reachable links on a page without crawling them.' },
  { id: 'search', label: 'Search', icon: Search, description: 'Find live web results through the public search provider.' },
  { id: 'extract', label: 'Extract', icon: Braces, description: 'Project typed fields from a page with JSON Schema and CSS selectors.' },
];
const pageNames = { playground: 'Playground', runs: 'Runs', usage: 'Usage', keys: 'API keys', docs: 'API reference' };
const examples = [
  { mode: 'scrape', label: 'Read a page', value: 'https://example.com', icon: FileText },
  { mode: 'map', label: 'Map documentation', value: 'https://docs.firecrawl.dev', icon: Map },
  { mode: 'search', label: 'Search the web', value: 'local first web data tools', icon: Search },
];

async function api(path, options) {
  const response = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}

function Logo({ compact = false }) {
  return <div className="brand"><span className="brand-mark" aria-hidden="true"><Braces size={20} strokeWidth={2.4} /><i /></span>{!compact && <><span>Cinder</span><span className="brand-edition">LOCAL</span></>}</div>;
}

function IconButton({ label, children, ...props }) {
  return <button className="icon-button" aria-label={label} title={label} {...props}>{children}</button>;
}

function EmptyState({ icon: Icon = SquareTerminal, title, children, action }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={23} /></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}

function CodeBlock({ code, onCopy, copied, label = 'REQUEST' }) {
  return <div className="code-block"><div className="code-heading"><span>{label}</span><button onClick={() => onCopy(code)}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button></div><pre><code>{code}</code></pre></div>;
}

const DEFAULT_SCHEMA = JSON.stringify({
  type: 'object',
  required: ['title'],
  properties: {
    title: { type: 'string', selector: 'title' },
    description: { type: 'string', selector: 'p' },
  },
}, null, 2);

function Playground({ onComplete, notify, copy, copied }) {
  const [mode, setMode] = useState('scrape');
  const [input, setInput] = useState('https://example.com');
  const [limit, setLimit] = useState(8);
  const [depth, setDepth] = useState(1);
  const [render, setRender] = useState(false);
  const [schemaText, setSchemaText] = useState(DEFAULT_SCHEMA);
  const [formats, setFormats] = useState({ markdown: true, html: false, links: true });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [resultTab, setResultTab] = useState('output');
  const selected = modes.find((item) => item.id === mode);
  const isSearch = mode === 'search';
  const schema = useMemo(() => { try { return JSON.parse(schemaText); } catch { return undefined; } }, [schemaText]);
  const requestBody = useMemo(() => ({ [isSearch ? 'query' : 'url']: input || `<${isSearch ? 'query' : 'url'}>`, ...(mode === 'crawl' ? { limit, maxDepth: depth } : {}), ...(mode === 'map' || isSearch ? { limit } : {}), ...(mode === 'scrape' ? { formats: Object.keys(formats).filter((key) => formats[key]) } : {}), ...(mode === 'extract' ? { schema } : {}), ...(!isSearch && render ? { render: true } : {}) }), [input, isSearch, mode, limit, depth, formats, schema, render]);
  const curl = `curl -X POST http://127.0.0.1:8787/api/${mode} \\\n  -H "Authorization: Bearer $CINDER_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(requestBody, null, 2)}'`;

  const switchMode = (next) => {
    setMode(next);
    setInput(next === 'search' ? 'web data for ai agents' : 'https://example.com');
    setResult(null); setError(''); setLimit(next === 'map' ? 25 : next === 'search' ? 6 : 8);
    if (next === 'extract') setOptionsOpen(true);
  };
  const run = async (event) => {
    event?.preventDefault();
    if (!input.trim()) { setError(isSearch ? 'Enter a search query.' : 'Enter a URL to continue.'); return; }
    if (mode === 'extract' && !schema) { setError('The extraction schema is not valid JSON. Fix the highlighted editor before running.'); return; }
    setRunning(true); setError(''); setResult(null);
    try {
      const data = await api(`/api/${mode}`, { method: 'POST', body: JSON.stringify(requestBody) });
      setResult(data); setResultTab('output'); onComplete(); notify(`${selected.label} completed in ${(data.durationMs / 1000).toFixed(1)}s`);
    } catch (runError) { setError(runError.message); onComplete(); }
    finally { setRunning(false); }
  };

  return <div className="playground-page">
    <section className="page-intro playground-intro"><div><span className="eyebrow"><Sparkles size={13} /> WEB DATA WORKBENCH</span><h1>From URL to useful data.</h1><p>Run a request, inspect the output, and take the code with you.</p></div><button className="text-button" onClick={() => notify('Tip: press Ctrl + Enter to run from anywhere in the composer.')}>Keyboard tips <CircleHelp size={15} /></button></section>
    <div className="workbench-grid">
      <section className="composer-card">
        <div className="mode-tabs" role="tablist" aria-label="Request type">{modes.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={mode === id} className={mode === id ? 'active' : ''} onClick={() => switchMode(id)}><Icon size={16} />{label}</button>)}</div>
        <form onSubmit={run} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') run(); }}>
          <div className="request-line"><span className="method">POST</span><span className="endpoint">/api/{mode}</span></div>
          <div className="input-row"><span className="input-leading">{isSearch ? <Search size={20} /> : <Globe2 size={20} />}</span><input aria-label={isSearch ? 'Search query' : 'URL'} value={input} onChange={(event) => setInput(event.target.value)} placeholder={isSearch ? 'What do you want to find?' : 'https://example.com'} spellCheck="false" /><button className="run-button" disabled={running}>{running ? <LoaderCircle className="spin" size={18} /> : <Play size={17} fill="currentColor" />}{running ? 'Running' : `Run ${mode}`}<span className="key-hint">⌃↵</span></button></div>
          {mode === 'extract' && <label className="schema-editor"><span><Braces size={14} />JSON Schema <small>CSS selectors · typed values · required fields</small></span><textarea aria-label="Extraction JSON Schema" className={!schema ? 'invalid' : ''} value={schemaText} onChange={(event) => setSchemaText(event.target.value)} spellCheck="false" />{!schema && <em>Invalid JSON</em>}</label>}
          <div className="composer-footer"><p>{selected.description}</p><button type="button" className={optionsOpen ? 'options-toggle open' : 'options-toggle'} onClick={() => setOptionsOpen(!optionsOpen)}><Settings2 size={15} />Options<ChevronDown size={14} /></button></div>
          {optionsOpen && <div className="options-panel">
            {(mode === 'crawl' || mode === 'map' || isSearch) && <label>Result limit<input type="number" min="1" max={mode === 'crawl' ? 15 : mode === 'map' ? 100 : 10} value={limit} onChange={(event) => setLimit(Number(event.target.value))} /></label>}
            {mode === 'crawl' && <label>Maximum depth<select value={depth} onChange={(event) => setDepth(Number(event.target.value))}><option value="0">0 — starting page only</option><option value="1">1 — one link level</option><option value="2">2 — two link levels</option><option value="3">3 — three link levels</option></select></label>}
            {mode === 'scrape' && <fieldset><legend>Return fields</legend>{Object.keys(formats).map((format) => <label className="check-label" key={format}><input type="checkbox" checked={formats[format]} onChange={() => setFormats({ ...formats, [format]: !formats[format] })} /><span>{format}</span></label>)}</fieldset>}
            {!isSearch && <label className="render-toggle"><input type="checkbox" checked={render} onChange={(event) => setRender(event.target.checked)} /><span><Zap size={14} />Render JavaScript<small>Use Chromium for dynamic pages</small></span></label>}
            <span className="safety-note"><ShieldCheck size={15} />Timeouts, response limits, and private-network protection are on.</span>
          </div>}
        </form>
      </section>
      <CodeBlock code={curl} onCopy={copy} copied={copied === curl} />
    </div>
    {error && <div className="error-banner" role="alert"><span><CircleHelp size={18} />{error}</span><button onClick={() => setError('')}><X size={16} /></button></div>}
    {running && <div className="result-card loading-card"><div className="loading-orbit"><Globe2 size={26} /><i /></div><h3>{isSearch ? 'Searching the live web' : `${render ? 'Rendering' : 'Reading'} ${input}`}</h3><p>{mode === 'crawl' ? 'Following links within your page and depth limits…' : mode === 'extract' ? 'Applying your schema to the page and validating its fields…' : 'Fetching, cleaning, and structuring the response…'}</p></div>}
    {result && <section className="result-card">
      <div className="result-header"><div><span className="status-dot" /><strong>200 OK</strong><span className="result-time">{result.durationMs} ms</span></div><div className="result-actions"><button onClick={() => copy(JSON.stringify(result.data, null, 2))}><Copy size={15} />Copy JSON</button><button onClick={() => { const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `cinder-${result.mode}-${result.id}.json`; link.click(); URL.revokeObjectURL(link.href); }}><ArrowDownToLine size={15} />Export</button></div></div>
      <div className="result-tabs"><button className={resultTab === 'output' ? 'active' : ''} onClick={() => setResultTab('output')}>Output</button><button className={resultTab === 'json' ? 'active' : ''} onClick={() => setResultTab('json')}>Raw JSON</button>{['scrape', 'extract'].includes(mode) && <button className={resultTab === 'metadata' ? 'active' : ''} onClick={() => setResultTab('metadata')}>Metadata</button>}</div>
      <ResultContent result={result} tab={resultTab} />
    </section>}
    {!result && !running && <section className="starter-section"><div className="section-label">QUICK START</div><div className="starter-grid">{examples.map(({ mode: exampleMode, label, value, icon: Icon }) => <button key={label} onClick={() => { switchMode(exampleMode); setInput(value); }}><span><Icon size={18} /></span><div><strong>{label}</strong><code>{value}</code></div><ArrowRight size={16} /></button>)}</div><div className="local-note"><ShieldCheck size={17} /><span><strong>Your requests stay under your control.</strong> Cinder runs locally and only contacts the sites and search provider you ask it to access.</span></div></section>}
  </div>;
}

function ResultContent({ result, tab }) {
  const data = result.data;
  if (tab === 'json') return <pre className="raw-json">{JSON.stringify(data, null, 2)}</pre>;
  if (tab === 'metadata') return <div className="metadata-grid">{Object.entries(data.metadata || {}).map(([key, value]) => <div key={key}><span>{key}</span><strong>{String(value ?? '—')}</strong></div>)}</div>;
  if (result.mode === 'scrape') return <div className="output-split"><div className="document-output"><div className="document-title"><FileText size={18} /><div><strong>{data.title}</strong><a href={data.url} target="_blank" rel="noreferrer">{data.url}<ExternalLink size={12} /></a></div></div><pre>{data.markdown || 'No readable text was found on this page.'}</pre></div><aside className="result-facts"><div><span>WORDS</span><strong>{data.metadata.words}</strong></div><div><span>LINKS</span><strong>{data.links.length}</strong></div><div><span>LANGUAGE</span><strong>{data.metadata.language || 'Unknown'}</strong></div></aside></div>;
  if (result.mode === 'map') return <div className="link-results"><div className="result-summary"><Map size={18} /><span><strong>{data.links.length} links</strong> discovered on {new URL(data.url).hostname}</span></div>{data.links.map((link, index) => <a key={link} href={link} target="_blank" rel="noreferrer"><span>{String(index + 1).padStart(2, '0')}</span><code>{link}</code><ExternalLink size={14} /></a>)}</div>;
  if (result.mode === 'search') return <div className="search-results"><div className="result-summary"><Search size={18} /><span>{data.results.length} results via {data.provider}</span></div>{data.results.map((item) => <a key={item.url} href={item.url} target="_blank" rel="noreferrer"><h3>{item.title}<ExternalLink size={14} /></h3><code>{item.url}</code><p>{item.description}</p></a>)}</div>;
  if (result.mode === 'extract') return <div className="extract-output"><div className="result-summary"><Braces size={18} /><span>Structured output from <strong>{new URL(data.url).hostname}</strong></span><span className="schema-badge">SCHEMA VALID</span></div><pre>{JSON.stringify(data.json, null, 2)}</pre></div>;
  return <div className="crawl-results"><div className="result-summary"><Layers3 size={18} /><span><strong>{data.pagesFound} pages</strong> collected{data.errors.length ? ` · ${data.errors.length} failed` : ''}</span></div>{data.pages.map((page) => <details key={page.url}><summary><span className="page-depth">D{page.depth}</span><div><strong>{page.title}</strong><code>{page.url}</code></div><span>{page.metadata.words} words</span><ChevronDown size={16} /></summary><pre>{page.markdown}</pre></details>)}</div>;
}

function Runs({ runs, onOpen, onDelete }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const visible = runs.filter((run) => (filter === 'all' || run.status === filter) && `${run.input} ${run.mode}`.toLowerCase().includes(query.toLowerCase()));
  return <><PageTitle eyebrow="REQUEST LOG" title="Runs" description="Every request, with its inputs, timing, and returned data." action={<button className="primary-button" onClick={onOpen}><Plus size={16} />New run</button>} />
    <section className="content-card"><div className="table-tools"><div className="filter-tabs">{['all', 'completed', 'failed'].map((item) => <button className={filter === item ? 'active' : ''} key={item} onClick={() => setFilter(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div><label className="search-field"><Search size={15} /><input placeholder="Filter by URL or query" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      {visible.length ? <div className="runs-table"><div className="table-row table-head"><span>REQUEST</span><span>STATUS</span><span>ITEMS</span><span>DURATION</span><span>STARTED</span><span /></div>{visible.map((run) => <div className="table-row" key={run.id}><div className="run-name"><span className={`mode-icon ${run.mode}`}>{run.mode === 'scrape' ? <FileText size={16} /> : run.mode === 'crawl' ? <Layers3 size={16} /> : run.mode === 'map' ? <Map size={16} /> : run.mode === 'extract' ? <Braces size={16} /> : <Search size={16} />}</span><div><strong>{run.input}</strong><span>POST /api/{run.mode}</span></div></div><span><i className={`status-label ${run.status}`}>{run.status === 'completed' ? <CheckCircle2 size={13} /> : <X size={13} />}{run.status}</i></span><span>{run.pageCount}</span><span>{run.durationMs} ms</span><span>{new Date(run.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><IconButton label={`Delete ${run.mode} run`} onClick={() => onDelete(run.id)}><Trash2 size={15} /></IconButton></div>)}</div> : <EmptyState icon={Clock3} title={runs.length ? 'No runs match these filters' : 'Your first run starts here'}>{runs.length ? 'Clear the search or choose a different status.' : 'Scrape a page or search the web, and its request details will appear here.'}</EmptyState>}
    </section></>;
}

function Usage({ usage, runs }) {
  const max = Math.max(1, ...Object.values(usage.byMode || {}));
  return <><PageTitle eyebrow="LOCAL ACTIVITY" title="Usage" description="A clear account of what this instance has processed." />
    <div className="metric-grid"><Metric label="Total requests" value={usage.requests || 0} note="Across this local workspace" icon={Activity} /><Metric label="Items processed" value={usage.pages || 0} note="Pages, links, and search results" icon={Layers3} /><Metric label="Success rate" value={`${usage.successRate || 0}%`} note={`${usage.successful || 0} completed requests`} icon={CheckCircle2} /></div>
    <div className="usage-grid"><section className="content-card chart-card"><div className="card-title"><div><h2>Requests by capability</h2><p>Distribution across the five endpoints.</p></div><Hash size={18} /></div><div className="bar-chart">{modes.map(({ id, label, icon: Icon }) => <div className="bar-row" key={id}><span><Icon size={15} />{label}</span><div><i style={{ width: `${Math.max(3, (usage.byMode?.[id] || 0) / max * 100)}%` }} /></div><strong>{usage.byMode?.[id] || 0}</strong></div>)}</div></section><section className="content-card"><div className="card-title"><div><h2>Local by design</h2><p>No hosted Cinder account is needed.</p></div><ShieldCheck size={18} /></div><ul className="feature-list"><li><Check size={15} />Up to 100 recent runs stored locally</li><li><Check size={15} />3 MB response safety limit</li><li><Check size={15} />Private-network targets blocked</li><li><Check size={15} />Keys stay in this workspace</li></ul></section></div>
    {!runs.length && <div className="inline-notice"><Activity size={17} />Usage charts will grow as you make requests.</div>}</>;
}

function Metric({ label, value, note, icon: Icon }) { return <section className="metric-card"><div><span>{label}</span><Icon size={18} /></div><strong>{value}</strong><p>{note}</p></section>; }

function ApiKeys({ keys, onCreate, onDelete, copy, copied }) {
  return <><PageTitle eyebrow="AUTHENTICATION" title="API keys" description="Create separate keys for your local apps, scripts, and agents." action={<button className="primary-button" onClick={onCreate}><Plus size={16} />Create key</button>} />
    <div className="key-notice"><ShieldCheck size={19} /><div><strong>Local credentials for local development</strong><p>These keys identify clients in your workspace. The development API currently accepts local connections without enforcing authorization; add enforcement before exposing it on a network.</p></div></div>
    <section className="content-card"><div className="keys-header"><span>NAME</span><span>SECRET</span><span>CREATED</span><span /></div>{keys.map((key) => <div className="key-row" key={key.id}><div><span className="key-icon"><KeyRound size={17} /></span><strong>{key.name}</strong></div><button className="secret-key" onClick={() => copy(key.key)} title="Copy full API key"><code>{key.key.slice(0, 10)}••••••••••••••••</code>{copied === key.key ? <Check size={14} /> : <Copy size={14} />}</button><span>{new Date(key.createdAt).toLocaleDateString()}</span><IconButton label={`Delete ${key.name}`} onClick={() => onDelete(key.id)}><Trash2 size={15} /></IconButton></div>)}</section></>;
}

function endpointExample(id) {
  if (id === 'search') return JSON.stringify({ query: 'web data tools', limit: 6 }, null, 2);
  const body = { url: 'https://example.com', render: true };
  if (id === 'crawl') Object.assign(body, { limit: 8, maxDepth: 1 });
  if (id === 'map') body.limit = 25;
  if (id === 'extract') body.schema = { type: 'object', required: ['title'], properties: { title: { type: 'string', selector: 'title' }, description: { type: 'string', selector: 'p' } } };
  return JSON.stringify(body, null, 2);
}

function Docs({ copy, copied }) {
  const [language, setLanguage] = useState('curl');
  const code = language === 'curl' ? `curl -X POST http://127.0.0.1:8787/api/scrape \\\n  -H "Content-Type: application/json" \\\n  -d '{"url":"https://example.com"}'` : language === 'javascript' ? `const response = await fetch(\n  "http://127.0.0.1:8787/api/scrape",\n  {\n    method: "POST",\n    headers: { "Content-Type": "application/json" },\n    body: JSON.stringify({ url: "https://example.com" })\n  }\n);\n\nconst page = await response.json();` : `import requests\n\npage = requests.post(\n    "http://127.0.0.1:8787/api/scrape",\n    json={"url": "https://example.com"},\n).json()`;
  return <><PageTitle eyebrow="DEVELOPER DOCUMENTATION" title="One API. Five ways to read the web." description="Everything runs against your local Cinder instance on port 8787." />
    <div className="docs-grid"><div className="docs-main"><section className="content-card doc-section"><span className="doc-kicker">QUICKSTART</span><h2>Scrape your first page</h2><p>Send a URL and receive clean markdown, metadata, and every discovered link. No SDK is required.</p><div className="language-tabs">{['curl', 'javascript', 'python'].map((item) => <button className={language === item ? 'active' : ''} key={item} onClick={() => setLanguage(item)}>{item === 'curl' ? 'cURL' : item === 'javascript' ? 'JavaScript' : 'Python'}</button>)}</div><CodeBlock code={code} onCopy={copy} copied={copied === code} label={language.toUpperCase()} /></section>
      <section className="content-card doc-section"><span className="doc-kicker">ENDPOINTS</span><h2>Core capabilities</h2><p>Add <code>"render": true</code> to any URL request to process JavaScript in Chromium before parsing it.</p>{modes.map(({ id, label, description }) => <details className="endpoint-doc" key={id} open={id === 'scrape'}><summary><span className="method">POST</span><code>/api/{id}</code><span>{label}</span><ChevronDown size={16} /></summary><div><p>{description}</p><pre>{endpointExample(id)}</pre></div></details>)}</section></div>
      <aside className="docs-sidebar"><section className="content-card"><h3>Operating limits</h3><dl><div><dt>Request timeout</dt><dd>15 seconds</dd></div><div><dt>Response size</dt><dd>3 MB</dd></div><div><dt>Crawl page limit</dt><dd>15 pages</dd></div><div><dt>Search result limit</dt><dd>10 results</dd></div><div><dt>Schema nesting</dt><dd>5 levels</dd></div><div><dt>Network access</dt><dd>Public HTTP(S)</dd></div></dl></section><section className="docs-callout"><Code2 size={22} /><h3>Built for your stack</h3><p>Use any HTTP client. Responses are ordinary JSON, so agents and applications can consume them without a plugin.</p></section></aside></div></>;
}

function PageTitle({ eyebrow, title, description, action }) { return <section className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</section>; }

export default function App() {
  const [page, setPage] = useState('playground');
  const [runs, setRuns] = useState([]);
  const [keys, setKeys] = useState([]);
  const [usage, setUsage] = useState({ byMode: {} });
  const [healthy, setHealthy] = useState(false);
  const [toast, setToast] = useState('');
  const [copied, setCopied] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [keyModal, setKeyModal] = useState(false);
  const [keyName, setKeyName] = useState('');

  const refresh = async () => {
    try {
      const [runData, keyData, usageData] = await Promise.all([api('/api/runs'), api('/api/keys'), api('/api/usage')]);
      setRuns(runData.runs); setKeys(keyData.keys); setUsage(usageData); setHealthy(true);
    } catch { setHealthy(false); }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3200); return () => clearTimeout(timer); }, [toast]);
  const copy = async (value) => { await navigator.clipboard.writeText(value); setCopied(value); setTimeout(() => setCopied(''), 1600); };
  const navigate = (next) => { setPage(next); setMobileOpen(false); if (next !== 'playground') refresh(); };
  const deleteRun = async (id) => { await api(`/api/runs/${id}`, { method: 'DELETE' }); setToast('Run deleted'); refresh(); };
  const deleteKey = async (id) => { try { await api(`/api/keys/${id}`, { method: 'DELETE' }); setToast('API key deleted'); refresh(); } catch (error) { setToast(error.message); } };
  const createKey = async (event) => { event.preventDefault(); try { await api('/api/keys', { method: 'POST', body: JSON.stringify({ name: keyName }) }); setKeyModal(false); setKeyName(''); setToast('API key created'); refresh(); } catch (error) { setToast(error.message); } };
  const nav = [
    { id: 'playground', label: 'Playground', icon: SquareTerminal },
    { id: 'runs', label: 'Runs', icon: Clock3, count: runs.length },
    { id: 'usage', label: 'Usage', icon: Activity },
    { id: 'keys', label: 'API keys', icon: KeyRound },
  ];

  return <div className="app-shell">
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={mobileOpen ? 'sidebar mobile-open' : 'sidebar'}><div className="sidebar-top"><Logo /><IconButton label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></IconButton></div><div className="workspace-switch"><span className="workspace-avatar">AC</span><div><strong>Acme workspace</strong><span>Personal · local</span></div><ChevronDown size={15} /></div><nav><span className="nav-label">WORKSPACE</span>{nav.map(({ id, label, icon: Icon, count }) => <button key={id} className={page === id ? 'active' : ''} onClick={() => navigate(id)}><Icon size={17} /><span>{label}</span>{count !== undefined && <i>{count}</i>}</button>)}<span className="nav-label nav-second">DEVELOP</span><button className={page === 'docs' ? 'active' : ''} onClick={() => navigate('docs')}><FileCode2 size={17} /><span>API reference</span><ExternalLink size={12} /></button></nav><div className="sidebar-bottom"><div className="local-card"><div><span className={healthy ? 'status-dot' : 'status-dot offline'} /><strong>{healthy ? 'Local instance online' : 'API unavailable'}</strong></div><p>127.0.0.1:8787</p><span>v0.1.0</span></div><button className="help-link" onClick={() => navigate('docs')}><CircleHelp size={16} />Quickstart guide<ChevronRight size={14} /></button><div className="profile"><span>AC</span><div><strong>Local developer</strong><small>you@localhost</small></div><MoreHorizontal size={17} /></div></div></aside>
    <main className="main-shell"><header className="topbar"><div><IconButton label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></IconButton><span>Workspace</span><ChevronRight size={13} /><strong>{pageNames[page]}</strong></div><div className="topbar-right"><span className="environment"><i />Development</span><span className="topbar-divider" /><button onClick={() => navigate('docs')}><CircleHelp size={16} /><span>Help</span></button><span className="top-avatar">AC</span></div></header><div className="page-content">
      {page === 'playground' && <Playground onComplete={refresh} notify={setToast} copy={copy} copied={copied} />}
      {page === 'runs' && <Runs runs={runs} onOpen={() => navigate('playground')} onDelete={deleteRun} />}
      {page === 'usage' && <Usage usage={usage} runs={runs} />}
      {page === 'keys' && <ApiKeys keys={keys} onCreate={() => setKeyModal(true)} onDelete={deleteKey} copy={copy} copied={copied} />}
      {page === 'docs' && <Docs copy={copy} copied={copied} />}
    </div></main>
    {toast && <div className="toast" role="status"><CheckCircle2 size={17} />{toast}<button onClick={() => setToast('')}><X size={14} /></button></div>}
    {keyModal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setKeyModal(false); }}><form className="modal" onSubmit={createKey}><div className="modal-heading"><span className="key-icon"><KeyRound size={20} /></span><IconButton label="Close" type="button" onClick={() => setKeyModal(false)}><X size={18} /></IconButton></div><h2>Create an API key</h2><p>Use a name that tells you where this key will be used.</p><label>Key name<input autoFocus value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="e.g. Research agent" maxLength={60} /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setKeyModal(false)}>Cancel</button><button className="primary-button" disabled={!keyName.trim()}><Plus size={16} />Create key</button></div></form></div>}
  </div>;
}
