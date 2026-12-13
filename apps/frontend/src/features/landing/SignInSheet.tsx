import { useEffect, useRef, useState } from 'react';
import { GoogleLogo } from '../../components/GoogleLogo.tsx';
import { Icon } from '../../components/Icon.tsx';
import { useSession } from '../../lib/auth/session.ts';

/** Bottom sheet (a native modal dialog) with "continue with Google". */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { auth, signIn } = useSession();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const start = () => {
    setError(null);
    signIn().catch(() => setError('ההתחברות נכשלה. נסו שוב.'));
  };

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sign-in-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet__body">
        <span className="sheet__handle" />
        <span className="sheet__logo">
          <Icon name="today" size={28} />
        </span>
        <h2 id="sign-in-title" className="sheet__title">
          ברוכים הבאים
        </h2>
        <p className="sheet__text">
          התחברו כדי לשמור את ההתקדמות
          <br />
          ולהמשיך ללמוד מכל מכשיר.
        </p>
        {auth.status === 'disabled' ? (
          <p className="sheet__note">ההתחברות אינה מוגדרת בסביבה הזו.</p>
        ) : (
          <button type="button" className="google-button" onClick={start}>
            <GoogleLogo />
            המשך עם Google
          </button>
        )}
        {error && (
          <p className="sheet__error" role="alert">
            {error}
          </p>
        )}
        <span className="sheet__note">אנחנו מקבלים מ־Google רק את השם וכתובת האימייל.</span>
      </div>
    </dialog>
  );
}
