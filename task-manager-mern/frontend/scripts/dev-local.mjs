// Runs the app against a throwaway in-memory MongoDB: no database to install.
// Data is lost when you stop it.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const port = process.env.PORT || '3000';
const mongo = await MongoMemoryServer.create();
const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
const mode = process.argv[2] === 'start' ? 'start' : 'dev';

const child = spawn(process.execPath, [next, mode, '-p', port], {
    stdio: 'inherit',
    env: {
        ...process.env,
        MONGODB_URI: mongo.getUri('taskflow'),
        JWT_SECRET: process.env.JWT_SECRET || randomBytes(32).toString('hex'),
    },
});

const stop = async () => {
    child.kill();
    await mongo.stop();
    process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', stop);
