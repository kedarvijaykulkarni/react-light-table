import typescript from '@rollup/plugin-typescript';
import postcss from 'rollup-plugin-postcss';
import peerDepsExternal from 'rollup-plugin-peer-deps-external';

/**
 * Strip CSS side-effect imports (e.g. `import './table.css';`) from emitted .d.ts files.
 * They give consumers TS2882; the CSS itself is still extracted to dist/table.css.
 */
const stripCssImportsFromDeclarations = () => ({
  name: 'strip-css-imports-from-declarations',
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type === 'asset' && file.fileName.endsWith('.d.ts')) {
        file.source = String(file.source).replace(/^import\s+['"][^'"]+\.css['"];?[ \t]*\r?\n/gm, '');
      }
    }
  },
});

export default {
  input: 'src/index.ts',
  output: [
    // #13: Next.js App Router client boundary as the first statement of each bundle.
    // Bundles ship unminified (readable, easier to audit); consumers' bundlers minify.
    {
      file: 'dist/index.js',
      format: 'cjs',
      sourcemap: true,
      exports: 'named',
      banner: "'use client';",
    },
    {
      file: 'dist/index.esm.js',
      format: 'esm',
      sourcemap: true,
      banner: "'use client';",
    },
  ],
  plugins: [
    peerDepsExternal(),
    typescript({
      tsconfig: './tsconfig.json',
      declaration: true,
      declarationDir: 'dist',
      exclude: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test-d.tsx', 'src/setupTests.ts', 'demo/**'],
    }),
    stripCssImportsFromDeclarations(),
    postcss({
      extract: 'table.css',
      minimize: false,
    }),
  ],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
};
