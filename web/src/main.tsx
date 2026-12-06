import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStore from './pages/PublicStore';
import AdminDashboard from './pages/AdminDashboard';

const isAdmin = window.location.pathname.startsWith('/admin');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isAdmin ? <AdminDashboard /> : <PublicStore />}
  </StrictMode>
);
