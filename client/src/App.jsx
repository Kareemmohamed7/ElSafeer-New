import React, { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Shop from './Shop.jsx';
import Admin from './Admin.jsx';
export default function App() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return <Routes><Route path="/admin/*" element={<Admin />} /><Route path="/*" element={<Shop />} /></Routes>;
}
