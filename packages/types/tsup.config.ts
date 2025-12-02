import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/lexicons/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
})
