import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const SITE = 'https://usebourse.pages.dev';

/** Gives every page its icons and its link preview. The words come from the page's own title and description. */
const head = (): Plugin => ({
  name: 'bourse-head',
  transformIndexHtml(html, { path }) {
    const title = html.match(/<title>(.*?)<\/title>/)?.[1], description = html.match(/name="description" content="([^"]*)"/)?.[1];
    if (!title || !description) throw new Error(`${path} needs a title and a description.`);
    const missing = path === '/404.html', url = SITE + path.replace(/index\.html$/, '');
    const link = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' });
    const meta = (name: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { [name.startsWith('og:') ? 'property' : 'name']: name, content }, injectTo: 'head' });
    return [
      link({ rel: 'icon', href: '/favicon.ico', sizes: '32x32' }), link({ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }),
      link({ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }), link({ rel: 'manifest', href: '/site.webmanifest' }),
      ...(missing ? [meta('robots', 'noindex')] : [
        link({ rel: 'canonical', href: url }),
        meta('og:type', 'website'), meta('og:site_name', 'Bourse'), meta('og:url', url), meta('og:title', title), meta('og:description', description),
        meta('og:image', `${SITE}/share.png`), meta('og:image:width', '1200'), meta('og:image:height', '630'),
        meta('og:image:alt', 'The name Bourse in large letters above two phones and several coins, with the words: Buy US stocks without showing anyone how much you own.'),
        meta('twitter:card', 'summary_large_image'),
      ]),
      { tag: 'noscript', children: 'Bourse needs JavaScript. Turn it on in your browser, and then load this page again.', injectTo: 'body' },
    ];
  },
});

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), head()],
  // Encryption runs in a worker that loads its own WebAssembly.
  worker: { format: 'es' },
  build: {
    rollupOptions: { input: { landing: 'index.html', design: 'design/index.html', app: 'app/index.html', docs: 'docs/index.html', privacy: 'privacy/index.html', terms: 'terms/index.html', missing: '404.html' } },
  },
});
