import { BrowserRouter } from 'react-router';
import '../components/components.css';
import { SessionProvider } from '../lib/auth/SessionProvider.tsx';
import { PreferencesProvider } from '../lib/preferences/PreferencesProvider.tsx';
import './App.css';
import { AppRoutes } from './AppRoutes.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <PreferencesProvider>
        <SessionProvider>
          <AppRoutes />
        </SessionProvider>
      </PreferencesProvider>
    </BrowserRouter>
  );
}
