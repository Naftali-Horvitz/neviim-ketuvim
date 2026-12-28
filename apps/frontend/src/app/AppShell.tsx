import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Icon } from '../components/Icon.tsx';
import { NAV_ITEMS } from './nav.ts';

/** Signed-in layout: side menu (desktop) or bottom bar (mobile) around the current screen. */
export function AppShell() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  // A new screen opens at its top, not where the last one was scrolled to.
  // scrollTo returns a promise in newer browsers: it must not become the effect's cleanup.
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <aside className="side-nav">
        <div className="brand">
          <span className="brand__logo">
            <Icon name="today" size={26} />
          </span>
          <span className="brand__name">מעקב לימודי</span>
        </div>
        <nav aria-label="ניווט ראשי">
          <ul className="side-nav__list">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.to === '/'} className="side-nav__link">
                  <Icon name={item.icon} />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <main className="shell__main" ref={main}>
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="ניווט ראשי">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'} className="bottom-nav__link">
            <Icon name={item.icon} size={24} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
