import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execSync('npm --prefix winmoding-ui run build', { cwd: root, stdio: 'inherit' });
const src = path.join(root, 'winmoding-ui', 'dist');
const dst = path.join(root, 'dist');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('WinModing/dist assembled from green WinModing (Eternal-derived) UI');
