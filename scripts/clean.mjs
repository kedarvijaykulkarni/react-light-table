// Remove dist/ before a build so stale files (such as old test declarations) never ship.
import { rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
