import React from 'react';
import { AcademicYearProvider } from './context/AcademicYearContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppRouter } from './routes/AppRouter';

export function App() {
  return (
    <AuthProvider>
      <AcademicYearProvider>
        <ToastProvider>
          <AppRouter />
        </ToastProvider>
      </AcademicYearProvider>
    </AuthProvider>
  );
}

export default App;
