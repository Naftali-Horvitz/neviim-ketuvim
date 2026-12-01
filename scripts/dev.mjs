// Starts the backend and frontend dev servers together, with prefixed output.
// Ctrl+C (or either process exiting) stops both. No extra dependencies needed.
import { spawn, spawnSync } from 'node:child_process';

const apps = [
  { name: 'backend ', color: '\x1b[35m', workspace: '@learning-tracker/backend' },
  { name: 'frontend', color: '\x1b[36m', workspace: '@learning-tracker/frontend' },
];
const reset = '\x1b[0m';
const children = [];
let stopping = false;

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // On Windows the child is a shell; kill its whole process tree (npm → node).
    // Synchronous, so it finishes before this process exits.
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 500).unref();
}

for (const app of apps) {
  // A single command string (no args array) because Windows needs a shell to run npm.
  const child = spawn(`npm run dev -w ${app.workspace}`, {
    shell: true,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  const prefix = `${app.color}[${app.name}]${reset} `;
  const pipe = (stream, out) => {
    let buffered = '';
    stream.on('data', (chunk) => {
      const lines = (buffered + chunk).split(/\r?\n/);
      buffered = lines.pop() ?? '';
      for (const line of lines) out.write(prefix + line + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`${prefix}exited with code ${code ?? 'null'} — stopping all`);
      stopAll(code ?? 1);
    }
  });
  children.push(child);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
