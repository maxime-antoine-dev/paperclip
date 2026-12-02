import { useEffect, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation, useRouteError, Link } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './server/query-client.ts';
import { SessionProvider, useSession } from './lib/session.tsx';
import { ToastProvider, Spinner, useToast } from './components/ui.tsx';
import { onAppUpdate } from './lib/sw.ts';
import { AuthPage } from './pages/AuthPage.tsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.tsx';
import { ProjectsPage } from './pages/ProjectsPage.tsx';
import { ProjectRoute, SharedLinkPage } from './pages/ProjectPage.tsx';
import { InvitePage } from './pages/InvitePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { LibraryPage } from './pages/LibraryPage.tsx';
import { FriendsPage } from './pages/FriendsPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { ConsentPage } from './pages/ConsentPage.tsx';
import { t } from './lib/i18n.ts';

function Root() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ToastProvider>
          <UpdateNotice />
          <Outlet />
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}

function UpdateNotice() {
  const toast = useToast();
  useEffect(() => onAppUpdate((reload) => toast(t('A new version of paperclip is ready.'), { label: t('Reload'), run: reload })), [toast]);
  return null;
}

/** Pages that need an account send signed-out visitors to sign in, then back. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const loc = useLocation();
  if (status === 'loading') return <div className="center"><Spinner /></div>;
  if (status === 'signed-out') return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="center">
      <h1>{t('Nothing here')}</h1>
      <p className="muted">{t('This page does not exist.')}</p>
      <Link className="btn" to="/">{t('Go to your projects')}</Link>
    </div>
  );
}

function ErrorPage() {
  const err = useRouteError() as Error | undefined;
  return (
    <div className="center">
      <h1>{t('Something went wrong')}</h1>
      <p className="muted">{err?.message ?? t('An unexpected error happened.')}</p>
      <a className="btn" href="/">{t('Reload paperclip')}</a>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <RequireAuth><ProjectsPage /></RequireAuth> },
      { path: '/signin', element: <AuthPage mode="signin" /> },
      { path: '/signup', element: <AuthPage mode="signup" /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/p/:projectId', element: <RequireAuth><ProjectRoute /></RequireAuth> },
      { path: '/s/:token', element: <SharedLinkPage /> },
      { path: '/invite/:token', element: <InvitePage /> },
      { path: '/settings', element: <RequireAuth><SettingsPage /></RequireAuth> },
      { path: '/library', element: <RequireAuth><LibraryPage /></RequireAuth> },
      { path: '/friends', element: <RequireAuth><FriendsPage /></RequireAuth> },
      { path: '/search', element: <RequireAuth><SearchPage /></RequireAuth> },
      { path: '/consent', element: <RequireAuth><ConsentPage /></RequireAuth> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
