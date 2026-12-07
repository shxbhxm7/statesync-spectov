// Lightweight vector previews; illustrative data, not live dashboard metrics.
export default function WidgetThumbnail({ type }) {
  return (
    <svg className="widget-thumbnail" viewBox="0 0 240 128" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="238" height="126" rx="5" fill="#EFEEE8" />
      {type === "kpi" ? <>
        <text x="18" y="29" fontSize="11" fill="#575D56">TOTAL REVENUE</text>
        <text x="18" y="62" fontSize="27" fontWeight="700" fill="#252825">$48,250</text>
        <rect x="18" y="76" width="65" height="22" rx="11" fill="#E0E7DE" />
        <text x="27" y="91" fontSize="11" fontWeight="600" fill="#35634A">+12.8%</text>
        <path d="M147 94 L160 82 L173 87 L187 66 L200 73 L221 48" fill="none" stroke="#35634A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </> : <>
        {[25, 50, 75, 100].map(y => <path key={y} d={`M22 ${y}H220`} stroke="#D3D5CE" />)}
        {type === "bar" ? [38, 63, 48, 82, 69, 91].map((h,i) => <rect key={i} x={30+i*32} y={106-h} width="21" height={h} rx="2" fill={["#35634A","#648871","#4B745A","#789681","#52785D","#35634A"][i]} />) : <>
          <path d="M22 89 L55 67 L88 78 L121 40 L154 55 L187 28 L220 17 V106 H22Z" fill="#E0E7DE" />
          <path d="M22 89 L55 67 L88 78 L121 40 L154 55 L187 28 L220 17" fill="none" stroke="#35634A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 96 L55 90 L88 61 L121 72 L154 46 L187 57 L220 37" fill="none" stroke="#789681" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>}
        <path d="M22 106H220" stroke="#92998F" />
      </>}
    </svg>
  );
}
