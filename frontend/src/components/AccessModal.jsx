import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Shield, SearchCheck, UserPlus, LogIn } from 'lucide-react';

const AccessModal = ({ open, mode, defaultRole = 'investigator', onClose }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAdminDefault = defaultRole === 'admin';
  const isRegisterMode = mode !== 'signin';

  const goTo = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#4A412A]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="access-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#F5EFDA] border border-[#A4955B] rounded-xl overflow-hidden archival-shadow"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#4A412A] text-[#F5EFDA] px-6 py-4 flex items-center justify-between">
          <div>
            <p className="font-condensed text-[10px] font-semibold uppercase tracking-[0.2em] text-[#CBBE8A]">
              Digital Evidence Preservation System
            </p>
            <h3 id="access-modal-title" className="font-slab text-lg font-bold">
              {isRegisterMode ? 'Access the Forensic Portal' : 'Choose Your Sign-In Portal'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#7B693F] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          <button
            type="button"
            onClick={() => goTo('/login')}
            className={`w-full p-4 rounded-xl border text-left flex items-center gap-3.5 transition-colors cursor-pointer ${
              !isAdminDefault
                ? 'bg-[#E5D9B8] border-[#7B693F]'
                : 'bg-[#F5EFDA] border-[#CBBE8A] hover:bg-[#E5D9B8]/70'
            }`}
          >
            <div className="w-10 h-10 rounded-lg bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center shrink-0">
              <SearchCheck className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-bold text-[#4A412A] flex items-center gap-1.5">
                <LogIn className="w-3.5 h-3.5 text-[#7B693F]" />
                User / Investigator Login
              </p>
              <p className="text-xs text-[#4A412A]/75 mt-0.5">
                Sign in with an existing user account.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => goTo('/register')}
            className="w-full p-4 rounded-xl border border-[#CBBE8A] bg-[#F5EFDA] hover:bg-[#E5D9B8]/70 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-[#7B693F] text-[#F5EFDA] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-bold text-[#4A412A]">
                Register New User Account
              </p>
              <p className="text-xs text-[#4A412A]/75 mt-0.5">
                Standard user registration only (no public admin signup).
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => goTo('/admin/login')}
            className={`w-full p-4 rounded-xl border text-left flex items-center gap-3.5 transition-colors cursor-pointer ${
              isAdminDefault
                ? 'bg-[#E5D9B8] border-[#7B693F]'
                : 'bg-[#F5EFDA] border-[#CBBE8A] hover:bg-[#E5D9B8]/70'
            }`}
          >
            <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-blue-300 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-bold text-[#4A412A]">
                Administrator Login
              </p>
              <p className="text-xs text-[#4A412A]/75 mt-0.5">
                Authorized administrators only.
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

export default AccessModal;
