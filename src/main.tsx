import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { resolveAssetUrl } from './ui/assetUrl';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import './ui/styles/tokens.css';
import './ui/styles/primitives.css';
import './ui/styles/cards.css';
import './ui/styles/screens.css';
import './ui/styles/hud.css';
import './ui/styles/animations.css';

// Resolve courtroom backdrop against document.baseURI so CSS backgrounds work on itch.io subpaths.
document.documentElement.style.setProperty(
  '--courtroom-bg-url',
  `url("${resolveAssetUrl('assets/courtroom_bg.webp')}")`,
);

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
