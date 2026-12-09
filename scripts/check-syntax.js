'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['node_modules', 'uploads', 'logs', '.git']);

const walk = (dir) => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(fullPath));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files;
};

const files = walk(ROOT);
let failures = 0;

for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failures += 1;
    console.error(`Syntax error: ${path.relative(ROOT, file)}`);
    console.error(error.stderr?.toString() || error.message);
  }
}

if (failures > 0) {
  console.error(`\n${failures} file(s) failed syntax check.`);
  process.exit(1);
}

console.log(`Syntax check passed for ${files.length} JavaScript files.`);
