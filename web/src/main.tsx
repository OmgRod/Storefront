import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStore from './pages/PublicStore';
import AdminDashboard from './pages/AdminDashboard';
import DocsPage from './pages/DocsPage';
import AppDetailPage from './pages/AppDetailPage';

const path = window.location.pathname;
const appMatch = path.match(/^\/apps\/([^/]+)\/?$/);
const page = path.startsWith('/admin') ? (
  <AdminDashboard />
) : path.startsWith('/docs') ? (
  <DocsPage />
) : appMatch ? (
  <AppDetailPage slug={decodeURIComponent(appMatch[1])} />
) : (
  <PublicStore />
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>{page}</StrictMode>
);
