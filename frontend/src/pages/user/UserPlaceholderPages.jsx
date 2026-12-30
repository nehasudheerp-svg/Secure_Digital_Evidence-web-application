import {
  Bot,
  FileText,
  FolderLock,
  History,
  ImagePlus,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import ModulePlaceholder from '../../components/ModulePlaceholder';
import ProfileView from '../../components/ProfileView';

export function UserEvidencePage() {
  return (
    <ModulePlaceholder
      icon={FolderLock}
      title="My Evidence"
      description="This module will list digital evidence items uploaded by or assigned to your account, along with their SHA-256 digests and preservation status."
      plannedFeatures={[
        'Filter by case number & status',
        'Download original preserved bytes',
        'Transfer custody to another user',
      ]}
    />
  );
}

export function UserUploadPage() {
  return (
    <ModulePlaceholder
      icon={Upload}
      title="Upload Digital Evidence"
      description="Upload PDF, PNG, JPG, DOCX, and configured evidence files for validation, SHA-256 hashing, and off-chain preservation."
      plannedFeatures={[
        'Extension & magic-byte validation',
        'Automatic SHA-256 calculation',
        'Optional blockchain registration',
      ]}
    />
  );
}

export function UserVerificationPage() {
  return (
    <ModulePlaceholder
      icon={ShieldCheck}
      title="Verify Evidence Integrity"
      description="Compare a newly submitted copy or the stored original evidence file against the authoritative registered blockchain record."
      plannedFeatures={[
        'VERIFIED / TAMPERED / NOT_FOUND status',
        'Stored original integrity re-check',
        'Historical verification logs',
      ]}
    />
  );
}

export function UserCustodyPage() {
  return (
    <ModulePlaceholder
      icon={History}
      title="Chain of Custody"
      description="View the append-only chronological audit trail for uploads, accesses, blockchain registrations, transfers, verifications, and report exports."
      plannedFeatures={[
        'Immutable timestamped records',
        'Actor & action traceability',
        'Linked block hash references',
      ]}
    />
  );
}

export function UserSteganographyPage() {
  return (
    <ModulePlaceholder
      icon={ImagePlus}
      badge="Optional / Experimental"
      title="LSTM-Based Steganography"
      description="Optional experimental workspace for future trained LSTM image steganography models. Core evidence preservation operates independently of this module."
      plannedFeatures={[
        'Lossless cover image validation',
        'Model status & readiness monitor',
        'Experimental embed/extract interface',
      ]}
    />
  );
}

export function UserChatbotPage() {
  return (
    <ModulePlaceholder
      icon={Bot}
      title="AI-Powered Forensic Assistant"
      description="Interactive assistant powered by the OpenAI API backend to answer forensic concepts and inspect authorized evidence records transparently."
      plannedFeatures={[
        'SHA-256 & blockchain explanations',
        'Authorized record lookup',
        'Clear system vs general labels',
      ]}
    />
  );
}

export function UserReportsPage() {
  return (
    <ModulePlaceholder
      icon={FileText}
      title="Forensic Reports"
      description="Generate and download structured JSON or PDF evidence preservation and chain-of-custody reports."
      plannedFeatures={[
        'Evidence preservation PDF/JSON',
        'Chain-of-custody audit export',
        'Automatic REPORT_GENERATED logging',
      ]}
    />
  );
}

export function UserProfilePage() {
  return <ProfileView title="User Account Profile" />;
}
