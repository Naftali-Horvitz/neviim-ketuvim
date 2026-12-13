import { useState } from 'react';
import { Link } from 'react-router';
import { BooksArt } from '../../components/BooksArt.tsx';
import { GoogleLogo } from '../../components/GoogleLogo.tsx';
import { Icon, type IconName } from '../../components/Icon.tsx';
import './landing.css';
import { SignInSheet } from './SignInSheet.tsx';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'check', text: 'סמנו מה שלמדתם' },
  { icon: 'stats', text: 'עקבו אחרי ההתקדמות' },
  { icon: 'book', text: 'המשיכו מכל מכשיר' },
];

/** First screen for signed-out visitors. */
export function LandingPage() {
  const [signingIn, setSigningIn] = useState(false);
  return (
    <div className="landing">
      <BooksArt />
      <h1 className="landing__title">
        לומדים כל יום.
        <br />
        רואים את ההתקדמות.
      </h1>
      <p className="landing__lead">
        מעקב לימוד חכם ופשוט
        <br />
        לכל סוגי הלימוד
      </p>
      <ul className="landing__features">
        {FEATURES.map((f) => (
          <li key={f.text} className="card landing__feature">
            <span>{f.text}</span>
            <span className="landing__feature-icon">
              <Icon name={f.icon} size={20} />
            </span>
          </li>
        ))}
      </ul>
      <div className="landing__actions">
        <button
          type="button"
          className="button button--navy button--block"
          onClick={() => setSigningIn(true)}
        >
          התחילו עכשיו
          <Icon name="chevronEnd" size={18} strokeWidth={2.6} />
        </button>
        <button type="button" className="landing__google" onClick={() => setSigningIn(true)}>
          <GoogleLogo />
          או התחברו עם Google
        </button>
        <Link to="/catalog" className="landing__catalog">
          לעיון בקטלוג בלי להתחבר
        </Link>
      </div>
      <SignInSheet open={signingIn} onClose={() => setSigningIn(false)} />
    </div>
  );
}
