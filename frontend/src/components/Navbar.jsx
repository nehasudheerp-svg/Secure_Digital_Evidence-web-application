import { useState, useEffect } from 'react';
import { Menu, X, ShieldCheck } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Architecture', href: '#architecture' },
  { label: 'Workflow', href: '#workflow' },
  { label: 'Steganography', href: '#steganography' },
  { label: 'Ledger', href: '#ledger' },
  { label: 'Roles', href: '#roles' },
  { label: 'FAQ', href: '#faq' },
];

const Navbar = ({ onOpenModal }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#F5EFDA]/95 backdrop-blur-md border-b border-[#CBBE8A]'
          : 'bg-[#F5EFDA] border-b border-[#E5D9B8]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
        {/* Brand */}
        <a href="#top" className="flex items-center gap-3 group shrink-0">
          <div className="w-10 h-10 rounded-md bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center border border-[#7B693F] transition-colors group-hover:bg-[#7B693F]">
            <svg
              viewBox="0 0 28 28"
              className="w-6 h-6"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M14 2.5L23.5 6.5V13.8C23.5 19.2 19.5 23.6 14 25.5C8.5 23.6 4.5 19.2 4.5 13.8V6.5L14 2.5Z"
                stroke="#F5EFDA"
                strokeWidth="1.7"
              />
              <path
                d="M10.5 13.5H17.5M14 10V17"
                stroke="#CBBE8A"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <rect
                x="11"
                y="10.5"
                width="6"
                height="6"
                rx="1"
                stroke="#F5EFDA"
                strokeWidth="1.2"
              />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="block font-condensed text-[11px] font-semibold tracking-[0.22em] uppercase text-[#7B693F]">
              Forensic Custody Platform
            </span>
            <span className="block font-slab text-sm sm:text-base font-bold text-[#4A412A] tracking-tight">
              Digital Evidence Preservation
            </span>
          </div>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-display text-sm font-medium text-[#4A412A]/85 hover:text-[#7B693F] transition-colors relative py-1 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1.5px] after:w-0 after:bg-[#7B693F] hover:after:w-full after:transition-all after:duration-200"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenModal('signin')}
            className="font-display text-sm font-semibold text-[#4A412A] px-4 py-2 rounded-md border border-[#CBBE8A] hover:border-[#7B693F] hover:bg-[#E5D9B8]/70 transition-colors cursor-pointer"
          >
            Role Sign In
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('request')}
            className="font-display text-sm font-semibold bg-[#4A412A] text-[#F5EFDA] px-4 py-2 rounded-md hover:bg-[#7B693F] transition-colors flex items-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#CBBE8A]" />
            Request Access
          </button>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden p-2 rounded-md border border-[#CBBE8A] text-[#4A412A] hover:bg-[#E5D9B8] transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#E5D9B8] border-t border-[#CBBE8A] px-5 py-5 space-y-3">
          <nav className="flex flex-col space-y-2" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="font-display text-sm font-medium text-[#4A412A] py-2 border-b border-[#CBBE8A]/60 hover:text-[#7B693F]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenModal('signin');
              }}
              className="w-full font-display text-sm font-semibold text-[#4A412A] px-4 py-2.5 rounded-md border border-[#A4955B] bg-[#F5EFDA] hover:bg-[#E5D9B8] cursor-pointer"
            >
              Role Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenModal('request');
              }}
              className="w-full font-display text-sm font-semibold bg-[#4A412A] text-[#F5EFDA] px-4 py-2.5 rounded-md hover:bg-[#7B693F] cursor-pointer"
            >
              Request Access
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
