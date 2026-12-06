import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStore from './pages/PublicStore';
import AdminDashboard from './pages/AdminDashboard';
import DocsPage from './pages/DocsPage';

const path = window.location.pathname;
const page = path.startsWith('/admin') ? (
  <AdminDashboard />
) : path.startsWith('/docs') ? (
  <DocsPage />
) : (
  <PublicStore />
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>{page}</StrictMode>
);
