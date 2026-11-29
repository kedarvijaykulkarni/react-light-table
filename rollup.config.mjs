import typescript from '@rollup/plugin-typescript';
import postcss from 'rollup-plugin-postcss';
import terser from '@rollup/plugin-terser';
import peerDepsExternal from 'rollup-plugin-peer-deps-external';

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
      exclude: ['**/*.test.ts', '**/*.test.tsx', 'demo/**'],
    }),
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
