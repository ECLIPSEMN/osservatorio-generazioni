import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Configurazione per GitHub Pages: https://<utente>.github.io/<repo>/
export default defineConfig({
  site: 'https://eclipsemn.github.io',
  base: '/osservatorio-generazioni',
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'auto' },
});
