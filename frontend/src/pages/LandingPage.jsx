import { useState } from 'react';
import Navbar from '../components/Navbar';
import HeroSection from '../components/HeroSection';
import TechnologiesSection from '../components/TechnologiesSection';
import WorkflowSection from '../components/WorkflowSection';
import SteganographySection from '../components/SteganographySection';
import LedgerPreviewSection from '../components/LedgerPreviewSection';
import RolesSection from '../components/RolesSection';
import SecurityAndFaqSection from '../components/SecurityAndFaqSection';
import FooterSection from '../components/FooterSection';
import AccessModal from '../components/AccessModal';

export default function LandingPage() {
  const [modalState, setModalState] = useState({
    open: false,
    mode: 'signin',
    defaultRole: 'investigator',
  });

  const handleOpenModal = (mode = 'signin', defaultRole = 'investigator') => {
    setModalState({ open: true, mode, defaultRole });
  };

  const handleCloseModal = () => {
    setModalState((prev) => ({ ...prev, open: false }));
  };

  return (
    <div className="min-h-screen bg-[#F5EFDA] text-[#4A412A] flex flex-col">
      <Navbar onOpenModal={handleOpenModal} />
      <main className="flex-1">
        <HeroSection onOpenModal={handleOpenModal} />
        <TechnologiesSection />
        <WorkflowSection />
        <SteganographySection />
        <LedgerPreviewSection />
        <RolesSection onOpenModal={handleOpenModal} />
        <SecurityAndFaqSection />
      </main>
      <FooterSection onOpenModal={handleOpenModal} />
      <AccessModal
        key={`${modalState.open}-${modalState.mode}-${modalState.defaultRole}`}
        open={modalState.open}
        mode={modalState.mode}
        defaultRole={modalState.defaultRole}
        onClose={handleCloseModal}
      />
    </div>
  );
}
