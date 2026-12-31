import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { ROLES } from './utils/authHelpers';
import AdminLayout from './layouts/AdminLayout';
import UserLayout from './layouts/UserLayout';
import LandingPage from './pages/LandingPage';
import AdminLoginPage from './pages/auth/AdminLoginPage';
import UserLoginPage from './pages/auth/UserLoginPage';
import UserRegisterPage from './pages/auth/UserRegisterPage';
import AdminAllEvidencePage from './pages/admin/AdminAllEvidencePage';
import AdminDashboard from './pages/admin/AdminDashboard';
import SystemSettingsPage from './pages/admin/SystemSettingsPage';
import UserManagementPage from './pages/admin/UserManagementPage';
import {
  AdminProfilePage,
} from './pages/admin/AdminPlaceholderPages';
import BlockchainExplorerPage from './pages/shared/BlockchainExplorerPage';
import CaseDetailPage from './pages/shared/CaseDetailPage';
import CasesPage from './pages/shared/CasesPage';
import ChatbotPage from './pages/shared/ChatbotPage';
import CustodyPage from './pages/shared/CustodyPage';
import ReportsPage from './pages/shared/ReportsPage';
import SteganographyPage from './pages/shared/SteganographyPage';
import VerificationPage from './pages/shared/VerificationPage';
import UserDashboard from './pages/user/UserDashboard';
import EvidenceDetailPage from './pages/user/EvidenceDetailPage';
import EvidenceListPage from './pages/user/EvidenceListPage';
import UploadEvidencePage from './pages/user/UploadEvidencePage';
import {
  UserProfilePage,
} from './pages/user/UserPlaceholderPages';

const App = () => {
  return (
    <Routes>
      {/* Public Landing Page (preserved) */}
      <Route path="/" element={<LandingPage />} />

      {/* Public Authentication Routes (No public admin registration) */}
      <Route path="/login" element={<UserLoginPage />} />
      <Route path="/register" element={<UserRegisterPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* Protected User / Investigator Routes */}
      <Route element={<ProtectedRoute allowedRoles={[ROLES.USER]} loginPath="/login" />}>
        <Route path="/user" element={<UserLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<UserDashboard />} />
          <Route path="cases" element={<CasesPage />} />
          <Route path="cases/:caseId" element={<CaseDetailPage />} />
          <Route path="evidence" element={<EvidenceListPage />} />
          <Route path="evidence/:evidenceId" element={<EvidenceDetailPage />} />
          <Route path="upload" element={<UploadEvidencePage />} />
          <Route path="blockchain" element={<BlockchainExplorerPage />} />
          <Route path="verification" element={<VerificationPage />} />
          <Route path="custody" element={<CustodyPage />} />
          <Route path="steganography" element={<SteganographyPage />} />
          <Route path="chatbot" element={<ChatbotPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="profile" element={<UserProfilePage />} />
        </Route>
      </Route>

      {/* Protected Administrator Routes */}
      <Route
        element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} loginPath="/admin/login" />}
      >
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="cases" element={<CasesPage />} />
          <Route path="cases/:caseId" element={<CaseDetailPage />} />
          <Route path="users" element={<UserManagementPage />} />
          <Route path="evidence" element={<AdminAllEvidencePage />} />
          <Route path="evidence/:evidenceId" element={<EvidenceDetailPage />} />
          <Route path="blockchain" element={<BlockchainExplorerPage />} />
          <Route path="verification" element={<VerificationPage />} />
          <Route path="custody" element={<CustodyPage />} />
          <Route path="steganography" element={<SteganographyPage />} />
          <Route path="chatbot" element={<ChatbotPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SystemSettingsPage />} />
          <Route path="profile" element={<AdminProfilePage />} />
        </Route>
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default App;
