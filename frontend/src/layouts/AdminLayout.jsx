import {
  Blocks,
  Bot,
  Briefcase,
  FileSpreadsheet,
  FolderKanban,
  History,
  ImagePlus,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserCircle2,
  Users,
} from 'lucide-react';
import DashboardShell from './DashboardShell';

const ADMIN_NAV_ITEMS = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Cases', to: '/admin/cases', icon: Briefcase },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'All Evidence', to: '/admin/evidence', icon: FolderKanban },
  { label: 'Blockchain Ledger', to: '/admin/blockchain', icon: Blocks },
  { label: 'Verification Logs', to: '/admin/verification', icon: ShieldCheck },
  { label: 'Audit & Custody Logs', to: '/admin/custody', icon: History },
  { label: 'Steganography', to: '/admin/steganography', icon: ImagePlus },
  { label: 'AI Assistant', to: '/admin/chatbot', icon: Bot },
  { label: 'System Reports', to: '/admin/reports', icon: FileSpreadsheet },
  { label: 'System Settings', to: '/admin/settings', icon: Settings },
  { label: 'Admin Profile', to: '/admin/profile', icon: UserCircle2 },
];

export default function AdminLayout() {
  return (
    <DashboardShell
      portalLabel="Administration"
      portalBadge="Admin Console"
      navItems={ADMIN_NAV_ITEMS}
      logoutRedirect="/admin/login"
    />
  );
}
