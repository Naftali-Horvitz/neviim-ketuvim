import { useEffect, useState } from 'react';
import { GoogleLogo } from '../../components/GoogleLogo.tsx';
import { Icon } from '../../components/Icon.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { useSession } from '../../lib/auth/session.ts';
import './landing.css';

/** "Continue with Google". */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { auth, signIn } = useSession();
  const [failed, setFailed] = useState(false);
  /** From the click until the browser leaves for Google (a second or two): show that it is going. */
  const [leaving, setLeaving] = useState(false);

  // Coming back with the browser's Back button can restore this page as it was left, still busy.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLeaving(false);
    };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const start = () => {
    setFailed(false);
    setLeaving(true);
    signIn().catch(() => {
      setLeaving(false);
      setFailed(true);
    });
  };

  return (
    <Sheet open={open} onClose={onClose} label="התחברות">
      <span className="sheet__logo">
        <Icon name="today" size={28} />
      </span>
      <h2 className="sheet__title">ברוכים הבאים</h2>
      <p className="sheet__text">
        התחברו כדי לשמור את ההתקדמות
        <br />
        ולהמשיך ללמוד מכל מכשיר.
      </p>
      {auth.status === 'disabled' ? (
        <p className="sheet__note">ההתחברות אינה מוגדרת בסביבה הזו.</p>
      ) : (
        <button
          type="button"
          className="google-button"
          onClick={start}
          disabled={leaving}
          aria-busy={leaving}
        >
          {leaving ? <span className="spinner" aria-hidden="true" /> : <GoogleLogo />}
          {leaving ? 'מעבירים ל־Google…' : 'המשך עם Google'}
        </button>
      )}
      {failed && (
        <p className="form-error" role="alert">
          ההתחברות נכשלה. נסו שוב.
        </p>
      )}
      <span className="sheet__note">אנחנו מקבלים מ־Google רק את השם וכתובת האימייל.</span>
    </Sheet>
  );
}
