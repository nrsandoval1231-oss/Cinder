import { spawn } from 'node:child_process';
import process from 'node:process';

const children = [];
const launch = (command, args) => {
  const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  children.push(child);
  return child;
};

launch(process.execPath, ['server/index.js']);
launch(process.execPath, ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)]);

let closing = false;
const close = () => {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(0), 250).unref();
};
process.on('SIGINT', close);
process.on('SIGTERM', close);
for (const child of children) child.on('exit', (code) => {
  if (!closing && code && code !== 0) close();
});
