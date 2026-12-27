import { arqon } from '@areabranca/arqon/vite'
import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  plugins: [arqon()],
  build: { rolldownOptions: { input: ['vite/index.html', 'react/index.html'] } },
})
