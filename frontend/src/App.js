import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import Landing from '@/pages/Landing';
import Privacy from '@/pages/Privacy';
import Terms from '@/pages/Terms';

const TITLES = {
  '/terms': 'Lovli Terms',
  '/privacy': 'Lovli Privacy',
};

// A new page starts at its top and names itself in the tab.
function PageChange() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = TITLES[pathname.replace(/\/+$/, '').toLowerCase()] || 'Lovli';
  }, [pathname]);
  return null;
}

// The site is three pages. /terms and /privacy must stay at exactly these
// addresses: the mobile app opens them. Every other address, including the
// retired web app's (/login, /signup, /auth, /app and the rest), goes to "/".
export default function App() {
  return (
    <BrowserRouter>
      <PageChange />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
