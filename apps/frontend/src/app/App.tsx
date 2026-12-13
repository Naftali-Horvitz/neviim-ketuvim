import { BrowserRouter } from 'react-router';
import '../components/components.css';
import { SessionProvider } from '../lib/auth/SessionProvider.tsx';
import './App.css';
import { AppRoutes } from './AppRoutes.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </BrowserRouter>
  );
}
