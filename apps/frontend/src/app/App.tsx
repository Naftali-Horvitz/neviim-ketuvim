import './App.css';
import { AuthPanel } from './AuthPanel.tsx';
import { BackendStatus } from './BackendStatus.tsx';

export default function App() {
  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">מעקב לימודי</h1>
        <p className="app__subtitle">מעקב אחר הלימוד וההתקדמות שלך</p>
        <AuthPanel />
      </header>

      <main className="app__main">
        <section className="placeholder" aria-labelledby="placeholder-title">
          <span className="placeholder__badge">✓ התשתית מוכנה</span>
          <h2 id="placeholder-title" className="placeholder__title">
            האפליקציה בבנייה
          </h2>
          <p className="placeholder__text">
            בסיס הפרויקט הוקם בהצלחה. התכונות יתווספו בשלבים הבאים.
          </p>
          <BackendStatus />
        </section>
      </main>
    </div>
  );
}
