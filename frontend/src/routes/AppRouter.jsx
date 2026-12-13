import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { AuditLogsPage } from '../pages/admin/AuditLogsPage';
import { IdCardsAdminPage } from '../pages/admin/IdCardsAdminPage';
import { ReportsPage } from '../pages/admin/ReportsPage';
import { SettingsPage } from '../pages/admin/SettingsPage';
import { StaffPage } from '../pages/admin/StaffPage';
import { AdminDashboard } from '../pages/dashboards/AdminDashboard';
import { GuardianDashboard } from '../pages/dashboards/GuardianDashboard';
import { StudentDashboard } from '../pages/dashboards/StudentDashboard';
import { WardenDashboard } from '../pages/dashboards/WardenDashboard';
import { FeesPage } from '../pages/fees/FeesPage';
import { ComplaintsPage } from '../pages/operations/ComplaintsPage';
import { EmergencyPage } from '../pages/operations/EmergencyPage';
import { HelpPage } from '../pages/operations/HelpPage';
import { LeavePage } from '../pages/operations/LeavePage';
import { NoticesPage } from '../pages/operations/NoticesPage';
import { ForgotPasswordPage } from '../pages/public/ForgotPasswordPage';
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage } from '../pages/public/LoginPage';
import { PublicInfoPages } from '../pages/public/PublicInfoPages';
import { ResetPasswordPage } from '../pages/public/ResetPasswordPage';
import { GateReportsPage } from '../pages/security/GateReportsPage';
import { SmartGatePage } from '../pages/security/SmartGatePage';
import { AllocationsPage } from '../pages/structure/AllocationsPage';
import { RoomsPage } from '../pages/structure/RoomsPage';
import { StructurePage } from '../pages/structure/StructurePage';
import { AdmissionsPage } from '../pages/students/AdmissionsPage';
import { DocumentsPage } from '../pages/students/DocumentsPage';
import { MyIdCardPage } from '../pages/students/MyIdCardPage';
import { StudentsPage } from '../pages/students/StudentsPage';
import { getDefaultRouteForRole, hasModuleAccess, ROLES } from '../utils/permissions';

function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

function RequireModule({ moduleKey, allowedRoles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }
  if (moduleKey && !hasModuleAccess(user.role, moduleKey)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }
  return children;
}

export function AppRouter() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        {/* Standalone Full-Bleed Login Screen */}
        <Route path="/login" element={<LoginPage />} />

        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<PublicInfoPages page="about" />} />
          <Route path="/facilities" element={<PublicInfoPages page="facilities" />} />
          <Route path="/rules" element={<PublicInfoPages page="rules" />} />
          <Route path="/contact" element={<PublicInfoPages page="contact" />} />
          <Route path="/privacy" element={<PublicInfoPages page="privacy" />} />
          <Route path="/terms" element={<PublicInfoPages page="terms" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        {/* Protected Portal Routes */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route
            path="dashboard"
            element={
              <RequireModule allowedRoles={[ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN]}>
                <AdminDashboard />
              </RequireModule>
            }
          />
          <Route
            path="warden/dashboard"
            element={
              <RequireModule allowedRoles={[ROLES.WARDEN]}>
                <WardenDashboard />
              </RequireModule>
            }
          />
          <Route
            path="student/dashboard"
            element={
              <RequireModule allowedRoles={[ROLES.STUDENT]}>
                <StudentDashboard />
              </RequireModule>
            }
          />
          <Route
            path="guardian/dashboard"
            element={
              <RequireModule allowedRoles={[ROLES.GUARDIAN]}>
                <GuardianDashboard />
              </RequireModule>
            }
          />

          <Route
            path="students"
            element={
              <RequireModule moduleKey="students">
                <StudentsPage />
              </RequireModule>
            }
          />
          <Route
            path="admissions"
            element={
              <RequireModule moduleKey="admissions">
                <AdmissionsPage />
              </RequireModule>
            }
          />
          <Route
            path="documents"
            element={
              <RequireModule allowedRoles={[ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.STUDENT, ROLES.GUARDIAN]}>
                <DocumentsPage />
              </RequireModule>
            }
          />
          <Route
            path="id-cards"
            element={
              <RequireModule allowedRoles={[ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN]}>
                <IdCardsAdminPage />
              </RequireModule>
            }
          />
          <Route
            path="my-id-card"
            element={
              <RequireModule allowedRoles={[ROLES.STUDENT]}>
                <MyIdCardPage />
              </RequireModule>
            }
          />
          <Route
            path="security/dashboard"
            element={
              <RequireModule allowedRoles={[ROLES.SECURITY, ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN]}>
                <SmartGatePage />
              </RequireModule>
            }
          />
          <Route
            path="security/reports"
            element={
              <RequireModule allowedRoles={[ROLES.SECURITY, ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN]}>
                <GateReportsPage />
              </RequireModule>
            }
          />
          <Route
            path="structure"
            element={
              <RequireModule allowedRoles={[ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN]}>
                <StructurePage />
              </RequireModule>
            }
          />
          <Route
            path="rooms"
            element={
              <RequireModule moduleKey="rooms">
                <RoomsPage />
              </RequireModule>
            }
          />
          <Route
            path="allocations"
            element={
              <RequireModule moduleKey="allocations">
                <AllocationsPage />
              </RequireModule>
            }
          />
          <Route
            path="fees"
            element={
              <RequireModule moduleKey="fees">
                <FeesPage />
              </RequireModule>
            }
          />
          <Route
            path="complaints"
            element={
              <RequireModule moduleKey="complaints">
                <ComplaintsPage />
              </RequireModule>
            }
          />
          <Route
            path="leave"
            element={
              <RequireModule moduleKey="leave">
                <LeavePage />
              </RequireModule>
            }
          />
          <Route
            path="notices"
            element={
              <RequireModule moduleKey="notices">
                <NoticesPage />
              </RequireModule>
            }
          />
          <Route
            path="staff"
            element={
              <RequireModule moduleKey="staff">
                <StaffPage />
              </RequireModule>
            }
          />
          <Route
            path="reports"
            element={
              <RequireModule moduleKey="reports">
                <ReportsPage />
              </RequireModule>
            }
          />
          <Route
            path="audit-logs"
            element={
              <RequireModule moduleKey="auditLogs">
                <AuditLogsPage />
              </RequireModule>
            }
          />
          <Route path="emergency" element={<EmergencyPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
