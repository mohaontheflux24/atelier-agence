/** Illustration vectorielle d'une plaquette NFC d'avis (aucune image externe). */
export function NfcPlateArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 160" className={className} role="img" aria-label="Plaquette NFC pour avis Google">
      <defs>
        <linearGradient id="nfc-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1f2421" /><stop offset="1" stopColor="#0d100e" /></linearGradient>
        <linearGradient id="nfc-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse cx="110" cy="146" rx="78" ry="7" fill="#000" opacity=".12" />
      <g transform="rotate(-4 110 80)">
        <rect x="42" y="18" width="136" height="118" rx="14" fill="url(#nfc-g)" />
        <rect x="42" y="18" width="136" height="56" rx="14" fill="url(#nfc-s)" />
        <g fill="none" stroke="#e8c27a" strokeWidth="3.2" strokeLinecap="round">
          <path d="M98 52a16 16 0 0 1 0 24" /><path d="M106 45a26 26 0 0 1 0 38" /><path d="M114 38a36 36 0 0 1 0 52" />
        </g>
        <circle cx="90" cy="64" r="4.5" fill="#e8c27a" />
        <text x="110" y="106" textAnchor="middle" fill="#fff" fontSize="10.5" fontWeight="600" fontFamily="system-ui">Votre avis compte</text>
        <g fill="#f5b400">{[0, 1, 2, 3, 4].map((i) => <path key={i} transform={`translate(${81 + i * 12} 113) scale(.42)`} d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" />)}</g>
      </g>
      <g transform="translate(168 70) rotate(14)">
        <rect x="0" y="0" width="38" height="68" rx="8" fill="#fff" stroke="#d9d8d3" />
        <rect x="4" y="8" width="30" height="50" rx="3" fill="#eef4f1" />
        <path d="M12 26h14M12 32h10M12 38h12" stroke="#1d5c4a" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}
