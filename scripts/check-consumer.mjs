// Packed-package consumer type-check (issue #12, item 44).
//
// 1. `npm pack` the current build (run `npm run build` first).
// 2. Extract the tarball into node_modules of a temp consumer project under the OS temp dir.
// 3. Fail if any published .d.ts imports a .css file (TS2882 for consumers).
// 4. Run strict `tsc --noEmit` over consumer-fixture/ with moduleResolution `bundler` and `NodeNext`,
//    plus a consumer that has no `declare module '*.css'`.
//
// Uses this repo's typescript and @types/react (linked by junction), so no network access is needed.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDir = join(repoRoot, 'consumer-fixture');
const tscBin = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));

if (!existsSync(join(repoRoot, 'dist', 'index.d.ts'))) {
  console.error('[check:consumer] dist/ is missing. Run `npm run build` first.');
  process.exit(1);
}

const workDir = mkdtempSync(join(tmpdir(), 'rlt-consumer-'));
let failed = false;
const junctions = [];

try {
  // 1. Pack into the temp dir.
  const dest = process.platform === 'win32' ? `"${workDir}"` : workDir; // shell: true on Windows (npm.cmd)
  const packOut = execFileSync('npm', ['pack', '--json', '--pack-destination', dest], {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    env: { ...process.env, npm_config_ignore_scripts: 'true' },
  });
  const tarball = JSON.parse(packOut)[0].filename;

  // 2. Consumer project with the package extracted into node_modules.
  const consumerDir = join(workDir, 'consumer');
  cpSync(fixtureDir, consumerDir, { recursive: true });
  const pkgDir = join(consumerDir, 'node_modules', ...pkg.name.split('/'));
  mkdirSync(pkgDir, { recursive: true });
  // Relative paths and cwd avoid drive-letter parsing differences between bsdtar and GNU tar on Windows.
  execFileSync('tar', ['-xzf', join('..', '..', '..', '..', tarball), '--strip-components=1'], { cwd: pkgDir });

  mkdirSync(join(consumerDir, 'node_modules', '@types'), { recursive: true });
  for (const dep of ['@types/react', 'react']) {
    const link = join(consumerDir, 'node_modules', dep);
    symlinkSync(join(repoRoot, 'node_modules', dep), link, 'junction');
    junctions.push(link);
  }

  // 3. No CSS imports in published declarations.
  const dtsFiles = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.d.ts')) dtsFiles.push(full);
    }
  };
  walk(join(pkgDir, 'dist'));
  for (const file of dtsFiles) {
    if (/^\s*import\s+['"][^'"]+\.css['"]/m.test(readFileSync(file, 'utf8'))) {
      console.error(`[check:consumer] FAIL: ${file.slice(pkgDir.length + 1)} imports a .css file`);
      failed = true;
    }
  }

  // 4. Strict tsc under both resolution modes.
  for (const mode of ['bundler', 'nodenext', 'no-css-decl']) {
    try {
      execFileSync(process.execPath, [tscBin, '-p', `tsconfig.${mode}.json`], { cwd: consumerDir, stdio: 'inherit' });
      console.log(`[check:consumer] tsc (${mode}) OK`);
    } catch {
      console.error(`[check:consumer] FAIL: tsc (${mode})`);
      failed = true;
    }
  }
} finally {
  // Remove the links first so the recursive delete can never reach the repo's node_modules.
  for (const link of junctions) unlinkSync(link);
  rmSync(workDir, { recursive: true, force: true });
}

if (failed) process.exit(1);
console.log(`[check:consumer] ${pkg.name} packed package type-checks for consumers.`);
