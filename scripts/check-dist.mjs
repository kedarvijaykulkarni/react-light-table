// Post-build checks on the published bundles. Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs';

const failures = [];
for (const file of ['dist/index.js', 'dist/index.esm.js']) {
  const src = readFileSync(file, 'utf8');
  // #13: Next.js App Router needs the directive as the very first statement.
  if (!/^['"]use client['"];?/.test(src)) failures.push(`${file}: missing leading 'use client' directive`);
  // Supply-chain auditability: bundles ship readable, not minified (Socket "minified code").
  // Minified output averages hundreds of characters per line; readable output is ~30-60.
  const lines = src.split('\n').length;
  const avg = Math.round(src.length / lines);
  if (avg > 150) failures.push(`${file}: looks minified (${lines} lines, ${avg} characters per line)`);
  // Sourcemaps must carry the original source so the package can be audited.
  const map = JSON.parse(readFileSync(`${file}.map`, 'utf8'));
  if (!map.sourcesContent || map.sourcesContent.some((s) => typeof s !== 'string' || s.length === 0)) {
    failures.push(`${file}.map: sourcesContent is missing`);
  }
}
// Test-only declarations must not ship.
if (existsSync('dist/setupTests.d.ts')) failures.push('dist/setupTests.d.ts: test artifact in dist');
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('dist checks passed');
