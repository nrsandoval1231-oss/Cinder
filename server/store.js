import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.resolve(directory, '../data');
const databasePath = path.join(dataDirectory, 'store.json');

const initial = () => ({
  runs: [],
  keys: [{ id: crypto.randomUUID(), name: 'Local development', key: `cnd_${crypto.randomBytes(18).toString('hex')}`, createdAt: new Date().toISOString(), lastUsedAt: null }],
});

const read = () => {
  fs.mkdirSync(dataDirectory, { recursive: true });
  if (!fs.existsSync(databasePath)) {
    const value = initial();
    fs.writeFileSync(databasePath, JSON.stringify(value, null, 2));
    return value;
  }
  return { ...initial(), ...JSON.parse(fs.readFileSync(databasePath, 'utf8')) };
};

const write = (value) => {
  const temporary = `${databasePath}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2));
  fs.renameSync(temporary, databasePath);
};

export const store = {
  all() { return read(); },
  addRun(run) {
    const value = read();
    value.runs.unshift(run);
    value.runs = value.runs.slice(0, 100);
    write(value);
    return run;
  },
  deleteRun(id) {
    const value = read();
    value.runs = value.runs.filter((run) => run.id !== id);
    write(value);
  },
  createKey(name) {
    const value = read();
    const key = { id: crypto.randomUUID(), name, key: `cnd_${crypto.randomBytes(18).toString('hex')}`, createdAt: new Date().toISOString(), lastUsedAt: null };
    value.keys.push(key);
    write(value);
    return key;
  },
  deleteKey(id) {
    const value = read();
    if (value.keys.length === 1) throw new Error('Keep at least one local API key.');
    value.keys = value.keys.filter((key) => key.id !== id);
    write(value);
  },
};
