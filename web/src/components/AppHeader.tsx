import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { CloudOff, Download, LayoutGrid, LibraryBig, LogOut, Search, Settings, Shield, Users } from 'lucide-react';
import { t, tn } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';
import { promptInstall, useCanInstall } from '../lib/pwa.ts';
import { useFriends } from '../server/friends.ts';
import { Avatar, Logo, Menu, MenuItem, MenuSeparator } from './ui.tsx';

/**
 * The bar at the top of every page (lot 11): the mark and the app's places (projects,
 * library, friends), or on a project its breadcrumb (`crumb`); then the page's own actions,
 * search, settings and the account.
 */
export function AppHeader({ crumb, actions }: { crumb?: ReactNode; actions?: ReactNode }) {
  const { me, signOut, offline } = useSession();
  const navigate = useNavigate();
  const canInstall = useCanInstall();
  // Lot 5: requests waiting for your answer show on the Friends link.
  const asking = useFriends(Boolean(me)).data?.incoming.length ?? 0;
  return (
    <header className="app-header">
      <Link to="/" className="app-header__brand" aria-label={t('paperclip, all projects')}>
        <Logo size={24} />
        {!crumb && <span className="app-header__name">paperclip</span>}
      </Link>
      {crumb ? <div className="app-header__crumb">{crumb}</div> : me && (
        <nav className="app-nav" aria-label={t('Main')}>
          <NavLink to="/" end><LayoutGrid size={16} /> <span className="visually-hidden-sm">{t('Projects')}</span></NavLink>
          <NavLink to="/library" title={t('Your sources')}><LibraryBig size={16} /> <span className="visually-hidden-sm">{t('Library')}</span></NavLink>
          <NavLink to="/friends" title={asking ? tn(asking, '{n} friend request', '{n} friend requests') : t('Friends')}>
            <Users size={16} /> <span className="visually-hidden-sm">{t('Friends')}</span>
            {asking > 0 && <span className="count" aria-label={t('{n} waiting', { n: asking })}>{asking}</span>}
          </NavLink>
        </nav>
      )}
      <div className="grow" />
      <div className="app-header__actions">
        {offline && (
          <span className="sync-state sync-state--offline" title={t('Changes are kept on this device and sent when the connection is back.')}>
            <CloudOff size={14} /> <span className="visually-hidden-sm">{t('Offline')}</span>
          </span>
        )}
        {actions}
        {me && !crumb && (
          <NavLink to="/search" className="icon-btn hide-sm" title={t('Search all your projects')} aria-label={t('Search')}><Search size={16} /></NavLink>
        )}
        {me && !crumb && (
          <NavLink to="/settings" className="icon-btn" title={t('Settings')} aria-label={t('Settings')}><Settings size={16} /></NavLink>
        )}
        {me ? (
          <Menu label={t('Account: {name}', { name: me.name || me.email })} icon={<Avatar name={me.name} email={me.email} size={30} me />}>
            {(close) => (
              <>
                {/* The button's name says who it is already. */}
                <div className="menu__label" aria-hidden="true">{me.name ? <><strong>{me.name}</strong><br /></> : null}{me.email}</div>
                <MenuSeparator />
                <MenuItem onClick={() => { close(); navigate('/search'); }}><Search size={16} /> {t('Search all your projects')}</MenuItem>
                <MenuItem onClick={() => { close(); navigate('/settings'); }}><Settings size={16} /> {t('Settings')}</MenuItem>
                {me.admin && <MenuItem onClick={() => { close(); navigate('/admin'); }}><Shield size={16} /> {t('Admin')}</MenuItem>}
                {canInstall && <MenuItem onClick={() => { close(); promptInstall(); }}><Download size={16} /> {t('Install the app')}</MenuItem>}
                <MenuSeparator />
                <MenuItem onClick={async () => { close(); await signOut(); navigate('/signin'); }}><LogOut size={16} /> {t('Sign out')}</MenuItem>
              </>
            )}
          </Menu>
        ) : (
          <Link className="btn btn--sm btn--primary" to={`/signin?next=${encodeURIComponent(location.pathname)}`}>{t('Sign in')}</Link>
        )}
      </div>
    </header>
  );
}
