import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { Icon } from '../components/Icon.tsx';
import { SignInSheet } from '../features/landing/SignInSheet.tsx';

/** Layout of public screens (the open catalog) for signed-out visitors. */
export function PublicLayout() {
  const [signingIn, setSigningIn] = useState(false);
  return (
    <div className="public">
      <header className="public__bar">
        <Link to="/" className="brand">
          <span className="brand__logo">
            <Icon name="today" size={26} />
          </span>
          <span className="brand__name">מעקב לימודי</span>
        </Link>
        <button
          type="button"
          className="button button--primary button--small"
          onClick={() => setSigningIn(true)}
        >
          התחברות
        </button>
      </header>
      <main className="public__main">
        <Outlet />
      </main>
      <SignInSheet open={signingIn} onClose={() => setSigningIn(false)} />
    </div>
  );
}
