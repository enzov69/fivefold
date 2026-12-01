import type { Plugin } from 'vite';

/**
 * The page's Content Security Policy forbids inline styles and scripts, which the dev
 * server needs for hot reloading. Strip it in development only; production keeps it.
 */
export function relaxCspInDev(): Plugin {
  return {
    name: 'fivefold-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
    },
  };
}
