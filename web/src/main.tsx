import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStore from './pages/PublicStore';
import AdminDashboard from './pages/AdminDashboard';
import LoginPage from './pages/LoginPage';
import DocsPage from './pages/DocsPage';
import AppDetailPage from './pages/AppDetailPage';
import NewsDetailPage from './pages/NewsDetailPage';

const path = window.location.pathname;
const appMatch = path.match(/^\/apps\/([^/]+)\/?$/);
const newsMatch = path.match(/^\/news\/([^/]+)\/?$/);
const page = path.startsWith('/admin') ? (
  <AdminDashboard />
) : path.startsWith('/login') ? (
  <LoginPage />
) : path.startsWith('/docs') ? (
  <DocsPage />
) : appMatch ? (
  <AppDetailPage slug={decodeURIComponent(appMatch[1])} />
) : newsMatch ? (
  <NewsDetailPage identifier={decodeURIComponent(newsMatch[1])} />
) : (
  <PublicStore />
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>{page}</StrictMode>
);
