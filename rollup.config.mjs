import typescript from '@rollup/plugin-typescript';
import postcss from 'rollup-plugin-postcss';
import terser from '@rollup/plugin-terser';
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
    {
      file: 'dist/index.js',
      format: 'cjs',
      sourcemap: true,
      exports: 'named',
    },
    {
      file: 'dist/index.esm.js',
      format: 'esm',
      sourcemap: true,
    },
  ],
  plugins: [
    peerDepsExternal(),
    typescript({
      tsconfig: './tsconfig.json',
      declaration: true,
      declarationDir: 'dist',
      exclude: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test-d.tsx', 'demo/**'],
    }),
    stripCssImportsFromDeclarations(),
    postcss({
      extract: 'table.css',
      minimize: true,
    }),
    // #13: Next.js App Router client boundary. Added via terser's preamble because
    // terser drops a rollup output.banner directive.
    terser({ format: { preamble: "'use client';" } }),
  ],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
};
