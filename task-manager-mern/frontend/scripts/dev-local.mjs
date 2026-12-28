// Runs the app with an embedded Postgres (PGlite) kept in .data/: no database to install.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const port = process.env.PORT || '3000';
const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const dir = process.env.PGLITE_DIR || '.data/pglite';
mkdirSync(dir, { recursive: true });

const env = { ...process.env, PGLITE_DIR: dir };
delete env.DATABASE_URL;
delete env.POSTGRES_URL;
const child = spawn(process.execPath, [next, mode, '-p', port], { stdio: 'inherit', env });
process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
child.on('exit', (code) => process.exit(code ?? 0));
