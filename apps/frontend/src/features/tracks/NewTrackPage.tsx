import { Link } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { TemplateList } from './TemplateList.tsx';
import './tracks.css';

/** Choosing how to create a track: a ready-made plan or self-build. */
export function NewTrackPage() {
  return (
    <div className="page page--narrow">
      <BackHeader title="מסלול חדש" backTo="/" />
      <h2 className="section-title">תבניות מוכנות</h2>
      <TemplateList />
      <div className="divider">או</div>
      <Link to="/tracks/new/build" className="row build-link">
        <span className="build-link__icon">
          <Icon name="plus" size={24} strokeWidth={2.6} />
        </span>
        <span className="row__text">
          <span className="row__title">בנייה עצמית</span>
          <span className="row__subtitle">בוחרים ספרים מהקטלוג וקצב</span>
        </span>
        <span className="row__arrow">
          <Icon name="chevronEnd" size={20} />
        </span>
      </Link>
      <p className="hint">
        הספר לא בקטלוג? <Link to="/catalog/my-books/new">אפשר להוסיף ספר משלכם</Link>
      </p>
    </div>
  );
}
