import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.tsx';
import { queryClient } from './lib/api/queryClient.ts';
import { restoreCache, saveCacheOnChange } from './lib/api/savedCache.ts';
import './styles/tokens.css';
import './styles/global.css';

// The font stylesheet comes as media="print" so it does not hold up the first paint; apply it now.
// Until the font arrives the text shows in the system font (font-display: swap).
document.getElementById('font-css')?.setAttribute('media', 'all');

// The data from the last visit, shown at once and refreshed in the background.
restoreCache(queryClient);
saveCacheOnChange(queryClient);

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
