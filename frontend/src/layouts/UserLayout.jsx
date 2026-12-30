import {
  Blocks,
  Bot,
  Briefcase,
  FileText,
  FolderLock,
  History,
  ImagePlus,
  LayoutDashboard,
  ShieldCheck,
  Upload,
  UserCircle2,
} from 'lucide-react';
import DashboardShell from './DashboardShell';

const USER_NAV_ITEMS = [
  { label: 'Dashboard', to: '/user/dashboard', icon: LayoutDashboard },
  { label: 'Cases', to: '/user/cases', icon: Briefcase },
  { label: 'My Evidence', to: '/user/evidence', icon: FolderLock },
  { label: 'Upload Evidence', to: '/user/upload', icon: Upload },
  { label: 'Blockchain Explorer', to: '/user/blockchain', icon: Blocks },
  { label: 'Verify Evidence', to: '/user/verification', icon: ShieldCheck },
  { label: 'Chain of Custody', to: '/user/custody', icon: History },
  { label: 'Steganography', to: '/user/steganography', icon: ImagePlus },
  { label: 'AI Assistant', to: '/user/chatbot', icon: Bot },
  { label: 'Reports', to: '/user/reports', icon: FileText },
  { label: 'Profile', to: '/user/profile', icon: UserCircle2 },
];

export default function UserLayout() {
  return (
    <DashboardShell
      portalLabel="Investigator Menu"
      portalBadge="User Portal"
      navItems={USER_NAV_ITEMS}
      logoutRedirect="/login"
    />
  );
}
