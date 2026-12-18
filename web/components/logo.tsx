export function AppLogo({ groesse = 56 }: { groesse?: number }) {
  return (
    <svg className="appicon" viewBox="0 0 512 512" width={groesse} height={groesse} role="img" aria-label="LinkedIn Post Generator">
      <defs>
        <radialGradient id="lg" cx="55%" cy="45%" r="70%"><stop offset="0" stopColor="#1c2e0d" /><stop offset="1" stopColor="#050705" /></radialGradient>
      </defs>
      <rect width="512" height="512" rx="96" fill="url(#lg)" />
      <path d="M92 104 H420 V344 H232 L140 426 V344 H92 Z" fill="none" stroke="#ffffff" strokeWidth="24" strokeLinejoin="miter" />
      <path d="M193.6 171.2 L289.6 272 M323.2 152 L193.6 291.2" stroke="#8FDC3C" strokeWidth="21.6" fill="none" />
      <rect x="169.6" y="147.2" width="48" height="48" fill="#8FDC3C" /><rect x="299.2" y="128" width="48" height="48" fill="#8FDC3C" />
      <rect x="169.6" y="267.2" width="48" height="48" fill="#8FDC3C" /><rect x="265.6" y="248" width="48" height="48" fill="#8FDC3C" />
    </svg>
  );
}

export function FlexuniteWortmarke() {
  return (
    <div className="logo" role="img" aria-label="von flexunite">
      <span className="von">von</span><span>fle</span>
      <svg aria-hidden="true" width="30" height="30" viewBox="0 0 40 40">
        <path d="M7 9 L27 30 M34 5 L7 34" stroke="#8FDC3C" strokeWidth="4.5" fill="none" />
        <rect x="2" y="4" width="10" height="10" fill="#8FDC3C" /><rect x="29" y="0" width="10" height="10" fill="#8FDC3C" />
        <rect x="2" y="29" width="10" height="10" fill="#8FDC3C" /><rect x="22" y="25" width="10" height="10" fill="#8FDC3C" />
      </svg>
      <span>unite</span>
    </div>
  );
}
