import { Link } from 'react-router';
import { Icon } from './Icon.tsx';

/** The gold card: past days that were not fully learned, with a link to complete them. */
export function CatchUpCard({ title, text, to }: { title: string; text?: string; to: string }) {
  return (
    <Link to={to} className="catch-up">
      <Icon name="clock" />
      <span className="catch-up__text">
        <span className="catch-up__title">{title}</span>
        {text && <span>{text}</span>}
      </span>
      <span className="catch-up__action">להשלמה ←</span>
    </Link>
  );
}
