/**
 * Resolves a local `/assets/...` or `./assets/...` path against `document.baseURI`
 * (falling back to `./...`) so production builds work identically on root hosts,
 * itch.io subpath embeds, GitHub Pages, and Capacitor bundles.
 */
export function resolveAssetUrl(path: string): string {
  const normalized = path.replace(/^\.?\//, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(normalized, document.baseURI).href;
  }
  return `./${normalized}`;
}
