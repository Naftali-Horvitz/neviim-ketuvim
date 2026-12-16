import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import '../components/components.css';
import { queryClient } from '../lib/api/queryClient.ts';
import { SessionProvider } from '../lib/auth/SessionProvider.tsx';
import { PreferencesProvider } from '../lib/preferences/PreferencesProvider.tsx';
import './App.css';
import { AppRoutes } from './AppRoutes.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <PreferencesProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <AppRoutes />
          </SessionProvider>
        </QueryClientProvider>
      </PreferencesProvider>
    </BrowserRouter>
  );
}
