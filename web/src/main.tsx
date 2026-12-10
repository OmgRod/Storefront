import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStore from './pages/PublicStore';
import AdminOverviewPage from './pages/admin/AdminOverviewPage';
import AdminAppsPage from './pages/admin/AdminAppsPage';
import AdminReleasesPage from './pages/admin/AdminReleasesPage';
import AdminNewsPage from './pages/admin/AdminNewsPage';
import AdminKeysPage from './pages/admin/AdminKeysPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';
import LoginPage from './pages/LoginPage';
import DocsPage from './pages/DocsPage';
import AppDetailPage from './pages/AppDetailPage';
import NewsDetailPage from './pages/NewsDetailPage';

const path = window.location.pathname;
const appMatch = path.match(/^\/apps\/([^/]+)\/?$/);
const newsMatch = path.match(/^\/news\/([^/]+)\/?$/);

let page = <PublicStore />;
if (path.startsWith('/login')) {
  page = <LoginPage />;
} else if (path.startsWith('/docs')) {
  page = <DocsPage />;
} else if (path.startsWith('/admin')) {
  if (path === '/admin/apps') {
    page = <AdminAppsPage />;
  } else if (path === '/admin/releases') {
    page = <AdminReleasesPage />;
  } else if (path === '/admin/news') {
    page = <AdminNewsPage />;
  } else if (path === '/admin/keys') {
    page = <AdminKeysPage />;
  } else if (path === '/admin/settings') {
    page = <AdminSettingsPage />;
  } else {
    page = <AdminOverviewPage />;
  }
} else if (appMatch) {
  page = <AppDetailPage slug={decodeURIComponent(appMatch[1])} />;
} else if (newsMatch) {
  page = <NewsDetailPage identifier={decodeURIComponent(newsMatch[1])} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{page}</StrictMode>
);
