/** Simple decorative SVG illustration of a tidy bedroom — avoids depending
 * on any external stock photo / licensing. */
export default function RoomIllustration({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 420" className={className} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e2440" />
          <stop offset="1" stopColor="#141a30" />
        </linearGradient>
        <linearGradient id="sheet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c7b9ff" />
          <stop offset="1" stopColor="#9a86f5" />
        </linearGradient>
      </defs>

      <rect width="640" height="420" rx="24" fill="url(#wall)" />
      <rect x="0" y="330" width="640" height="90" rx="0" fill="#0c1024" />

      {/* window */}
      <rect x="470" y="40" width="120" height="150" rx="8" fill="#2a3358" stroke="#4a5688" strokeWidth="3" />
      <line x1="530" y1="40" x2="530" y2="190" stroke="#4a5688" strokeWidth="3" />
      <line x1="470" y1="115" x2="590" y2="115" stroke="#4a5688" strokeWidth="3" />

      {/* bed frame */}
      <rect x="40" y="150" width="360" height="180" rx="14" fill="#2a3358" />
      {/* bed sheet */}
      <rect x="56" y="170" width="328" height="140" rx="12" fill="url(#sheet)" />
      {/* pillows */}
      <rect x="76" y="188" width="90" height="55" rx="16" fill="#f5f3ff" />
      <rect x="176" y="188" width="90" height="55" rx="16" fill="#f5f3ff" />

      {/* nightstand + table */}
      <rect x="430" y="230" width="150" height="100" rx="10" fill="#3a2f6b" />
      <rect x="430" y="222" width="150" height="14" rx="6" fill="#4c3f86" />
      {/* teacup */}
      <ellipse cx="470" cy="214" rx="16" ry="10" fill="#e8927c" />
      <rect x="454" y="205" width="32" height="12" rx="4" fill="#e8927c" />
      {/* glass */}
      <rect x="520" y="196" width="18" height="26" rx="3" fill="#bfe3f0" opacity="0.9" />

      {/* frame on wall */}
      <rect x="60" y="60" width="60" height="70" rx="4" fill="#2a3358" stroke="#4a5688" strokeWidth="2" />

      {/* floor accent */}
      <rect x="0" y="330" width="640" height="6" fill="#7c3aed" opacity="0.6" />
    </svg>
  );
}
