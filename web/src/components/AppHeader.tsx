import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { BookOpen, Download, LogOut, Search, Settings, Shield, Users } from 'lucide-react';
import { t, tn } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';
import { promptInstall, useCanInstall } from '../lib/pwa.ts';
import { useFriends } from '../server/friends.ts';
import { Avatar, Logo, Menu, MenuItem } from './ui.tsx';

/** The bar at the top of every page: logo, page context, page actions, account menu. */
export function AppHeader({ children, actions }: { children?: ReactNode; actions?: ReactNode }) {
  const { me, signOut, offline } = useSession();
  const navigate = useNavigate();
  const canInstall = useCanInstall();
  // Lot 5: requests waiting for your answer show on the Friends link.
  const asking = useFriends(Boolean(me)).data?.incoming.length ?? 0;
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <Link to="/" className="app-header__brand" aria-label={t('paperclip, all projects')}>
          <Logo size={26} />
          <span className="app-header__name">paperclip</span>
        </Link>
        <div className="app-header__context">{children}</div>
        <div className="app-header__actions">
          {offline && <span className="pill pill--warning" title={t('Changes are kept on this device and sent when the connection is back.')}>{t('Offline')}</span>}
          {actions}
 {me && (
            <NavLink to="/search" className="btn btn--sm btn--ghost header-link" title={t('Search all your projects')} aria-label={t('Search')}>
              <Search size={16} />
            </NavLink>
          )}
          {me && (
            <NavLink to="/library" className="btn btn--sm btn--ghost header-link" title={t('Your sources')}>
              <BookOpen size={16} /> <span className="hide-sm">{t('Library')}</span>
            </NavLink>
          )}
          {me && (
            <NavLink to="/friends" className="btn btn--sm btn--ghost header-link" title={asking ? tn(asking, '{n} friend request', '{n} friend requests') : t('Friends')}>
              <Users size={16} /> <span className="hide-sm">{t('Friends')}</span>
              {asking > 0 && <span className="badge" aria-label={t('{n} waiting', { n: asking })}>{asking}</span>}
            </NavLink>
          )}
          {me ? (
            <Menu label={t('Account')} icon={<Avatar name={me.name} email={me.email} />}>
              {(close) => (
                <>
                  <div className="menu__label">{me.name || me.email}<br />{me.name && <span>{me.email}</span>}</div>
                  <div className="menu__sep" />
                  <MenuItem onClick={() => { close(); navigate('/settings'); }}><Settings size={16} /> {t('Settings')}</MenuItem>
                  {me.admin && <MenuItem onClick={() => { close(); navigate('/admin'); }}><Shield size={16} /> {t('Admin')}</MenuItem>}
                  {canInstall && <MenuItem onClick={() => { close(); promptInstall(); }}><Download size={16} /> {t('Install the app')}</MenuItem>}
                  <MenuItem onClick={async () => { close(); await signOut(); navigate('/signin'); }}><LogOut size={16} /> {t('Sign out')}</MenuItem>
                </>
              )}
            </Menu>
          ) : (
            <Link className="btn btn--sm" to={`/signin?next=${encodeURIComponent(location.pathname)}`}>{t('Sign in')}</Link>
          )}
        </div>
      </div>
    </header>
  );
}
