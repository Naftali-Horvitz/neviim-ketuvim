import { Link } from 'react-router';
import { EmptyState } from '../../components/States.tsx';

export function NotFoundPage() {
  return (
    <EmptyState
      title="הדף לא נמצא"
      action={
        <Link to="/" className="button button--primary">
          חזרה למסך הבית
        </Link>
      }
    />
  );
}
