import { Icon } from '../../components/Icon.tsx';
import { RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession, useToken } from '../../lib/auth/session.ts';
import './profile.css';

/** The signed-in user: name, settings and sign-out. */
export function ProfilePage() {
  const token = useToken();
  const { signOut } = useSession();
  const me = useApiData('me', () => api.getMe(token));

  if (me.status === 'error') return <ErrorState error={me.error} onRetry={me.reload} />;
  if (!me.data) return <LoadingState rows={2} />;

  return (
    <div className="profile page--narrow">
      <section className="profile__identity">
        <span className="profile__avatar">
          <Icon name="user" size={44} />
        </span>
        <h1 className="profile__name">{me.data.displayName}</h1>
        <span className="profile__provider">מחובר עם Google</span>
      </section>
      <div className="card list">
        <RowLink
          to="/settings"
          lead={
            <span className="profile__icon">
              <Icon name="settings" size={20} />
            </span>
          }
          title="הגדרות"
        />
      </div>
      <button
        type="button"
        className="button button--danger-soft button--block"
        onClick={() => void signOut()}
      >
        <Icon name="logout" size={20} />
        התנתקות
      </button>
    </div>
  );
}
