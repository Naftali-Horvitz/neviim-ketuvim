import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.tsx';
import { queryClient } from './lib/api/queryClient.ts';
import { restoreCache, saveCacheOnChange } from './lib/api/savedCache.ts';
import './styles/tokens.css';
import './styles/global.css';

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
