#!/usr/bin/env node
const { spawn } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === '--help' || command === '-h') {
  console.log('Usage: flowtrace run <command...>');
  process.exit(0);
}

if (command !== 'run') {
  console.error('Unknown command:', command);
  console.error('Usage: flowtrace run <command...>');
  process.exit(1);
}

const runArgs = args.slice(1);
if (runArgs.length === 0) {
  console.error('Missing command to run.');
  console.error('Usage: flowtrace run <command...>');
  process.exit(1);
}

const hookPath = path.resolve(__dirname, '..', 'tools', 'flowtrace-hook.js');
const nodeOptions = (process.env.NODE_OPTIONS || '') + ` --require "${hookPath}"`;

const child = spawn(runArgs.join(' '), {
  shell: true,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_OPTIONS: nodeOptions,
    FLOWTRACE_HOST: process.env.FLOWTRACE_HOST || '127.0.0.1',
    FLOWTRACE_PORT: process.env.FLOWTRACE_PORT || '3847',
    FLOWTRACE_ENABLED: '1'
  }
});

child.on('exit', (code) => process.exit(code ?? 0));
