import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { ToastProvider } from './components/Toast.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Expenses from './pages/Expenses.jsx';
import ExpenseEdit from './pages/ExpenseEdit.jsx';
import Vendors from './pages/Vendors.jsx';
import VendorDetail from './pages/VendorDetail.jsx';
import Analytics from './pages/Analytics.jsx';
import ImportPage from './pages/ImportPage.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';

const protectedRoutes = [
  { path: '/', element: <Dashboard /> },
  { path: '/expenses', element: <Expenses /> },
  { path: '/expenses/new', element: <ExpenseEdit /> },
  { path: '/expenses/:id', element: <ExpenseEdit /> },
  { path: '/vendors', element: <Vendors /> },
  { path: '/vendors/:id', element: <VendorDetail /> },
  { path: '/analytics', element: <Analytics /> },
  { path: '/import', element: <ImportPage /> },
  { path: '/reports', element: <Reports /> },
  { path: '/settings', element: <Settings /> },
];

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {protectedRoutes.map((r) => (
          <Route
            key={r.path}
            path={r.path}
            element={<ProtectedRoute><Layout>{r.element}</Layout></ProtectedRoute>}
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
}
