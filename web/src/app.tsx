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
import { AdminPage } from './pages/AdminPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LegalPage } from './pages/LegalPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { TermsGate } from './components/TermsGate.tsx';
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
  return <TermsGate>{children}</TermsGate>;
}

/** The projects, or for a signed-out visitor what paperclip is (lot 7). */
function Home() {
  const { status } = useSession();
  if (status === 'loading') return <div className="center"><Spinner /></div>;
  if (status === 'signed-out') return <LandingPage />;
  return <RequireAuth><ProjectsPage /></RequireAuth>;
}

function NotFound() {
  return (
    <main className="center">
      <h1>{t('Nothing here')}</h1>
      <p className="muted">{t('This page does not exist.')}</p>
      <Link className="btn" to="/">{t('Go to your projects')}</Link>
    </main>
  );
}

function ErrorPage() {
  const err = useRouteError() as Error | undefined;
  return (
    <main className="center">
      <h1>{t('Something went wrong')}</h1>
      <p className="muted">{err?.message ?? t('An unexpected error happened.')}</p>
      <a className="btn" href="/">{t('Reload paperclip')}</a>
    </main>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/signin', element: <AuthPage mode="signin" /> },
      { path: '/signup', element: <AuthPage mode="signup" /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/p/:projectId', element: <RequireAuth><ProjectRoute /></RequireAuth> },
      // Open to visitors who are signed out; someone signed in accepts the terms first (lot 12).
      { path: '/s/:token', element: <TermsGate><SharedLinkPage /></TermsGate> },
      { path: '/invite/:token', element: <TermsGate><InvitePage /></TermsGate> },
      { path: '/settings', element: <RequireAuth><SettingsPage /></RequireAuth> },
      { path: '/library', element: <RequireAuth><LibraryPage /></RequireAuth> },
      { path: '/friends', element: <RequireAuth><FriendsPage /></RequireAuth> },
      { path: '/search', element: <RequireAuth><SearchPage /></RequireAuth> },
      { path: '/consent', element: <RequireAuth><ConsentPage /></RequireAuth> },
      { path: '/admin', element: <RequireAuth><AdminPage /></RequireAuth> },
      { path: '/terms', element: <LegalPage which="terms" /> },
      { path: '/privacy', element: <LegalPage which="privacy" /> },
      { path: '/report/:id', element: <ReportPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
