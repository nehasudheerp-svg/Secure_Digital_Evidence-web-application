import {
  Blocks,
  FileSpreadsheet,
  FolderKanban,
  History,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import ModulePlaceholder from '../../components/ModulePlaceholder';
import ProfileView from '../../components/ProfileView';

export function AdminUsersPage() {
  return (
    <ModulePlaceholder
      icon={Users}
      title="User Management"
      description="View registered investigator accounts, monitor active sessions, and manage account permissions."
      plannedFeatures={[
        'Account directory & status',
        'Role oversight controls',
        'Private administrator provisioning',
      ]}
    />
  );
}

export function AdminEvidencePage() {
  return (
    <ModulePlaceholder
      icon={FolderKanban}
      title="All Digital Evidence"
      description="System-wide administrative view of preserved evidence items, including soft-deleted records retained for auditability."
      plannedFeatures={[
        'Cross-investigator evidence overview',
        'Soft-deleted record inspection',
        'Custodian reassignment audit',
      ]}
    />
  );
}

export function AdminBlockchainPage() {
  return (
    <ModulePlaceholder
      icon={Blocks}
      title="Blockchain Ledger"
      description="Inspect the centralized, tamper-evident SQLite blockchain simulation, verify block links, and monitor chain validation results."
      plannedFeatures={[
        'Genesis & block explorer',
        'Full chain validation trigger',
        'Tamper detection alerts',
      ]}
    />
  );
}

export function AdminVerificationPage() {
  return (
    <ModulePlaceholder
      icon={ShieldCheck}
      title="Verification Logs"
      description="Monitor integrity verification events across the entire platform and investigate any TAMPERED alerts."
      plannedFeatures={[
        'Global verification timeline',
        'Tamper incident filtering',
        'Hash mismatch diagnostics',
      ]}
    />
  );
}

export function AdminCustodyPage() {
  return (
    <ModulePlaceholder
      icon={History}
      title="Audit & Custody Logs"
      description="Inspect immutable append-only chain-of-custody entries and backend security audit logs."
      plannedFeatures={[
        'Chronological event viewer',
        'User & action filtering',
        'Failed upload inspection',
      ]}
    />
  );
}

export function AdminReportsPage() {
  return (
    <ModulePlaceholder
      icon={FileSpreadsheet}
      title="System Reports"
      description="Generate consolidated forensic preservation, chain-of-custody, and ledger validation reports."
      plannedFeatures={[
        'Evidence & custody exports',
        'Blockchain validation summaries',
        'PDF & JSON downloads',
      ]}
    />
  );
}

export function AdminSettingsPage() {
  return (
    <ModulePlaceholder
      icon={Settings}
      title="System Settings"
      description="View upload limits, allowed evidence formats, CORS policies, and backend health flags."
      plannedFeatures={[
        'Upload format & size policies',
        'Backend integration status',
        'Security configuration overview',
      ]}
    />
  );
}

export function AdminProfilePage() {
  return <ProfileView title="Administrator Profile" />;
}
