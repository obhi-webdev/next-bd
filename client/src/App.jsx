import { Routes, Route } from 'react-router-dom';

import Admin from './admin/Admin.jsx';
import Storefront from './store/Storefront.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Admin />} />
      <Route path="/*" element={<Storefront />} />
    </Routes>
  );
}
