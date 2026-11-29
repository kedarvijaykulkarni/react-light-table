// Post-build checks on the published bundles. Run after `npm run build`.
import { readFileSync } from 'node:fs';

const failures = [];
for (const file of ['dist/index.js', 'dist/index.esm.js']) {
  const src = readFileSync(file, 'utf8');
  // #13: Next.js App Router needs the directive as the very first statement.
  if (!/^['"]use client['"];?/.test(src)) failures.push(`${file}: missing leading 'use client' directive`);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('dist checks passed');
