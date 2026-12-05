// Lightweight vector previews; illustrative data, not live dashboard metrics.
export default function WidgetThumbnail({ type }) {
  return (
    <svg className="widget-thumbnail" viewBox="0 0 240 128" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="238" height="126" rx="5" fill="#171717" />
      {type === "kpi" ? <>
        <text x="18" y="29" fontSize="11" fill="#a1a1aa">TOTAL REVENUE</text>
        <text x="18" y="62" fontSize="27" fontWeight="700" fill="#f5f5f5">$48,250</text>
        <rect x="18" y="76" width="65" height="22" rx="11" fill="#143b2b" />
        <text x="27" y="91" fontSize="11" fontWeight="600" fill="#4ade80">+12.8%</text>
        <path d="M147 94 L160 82 L173 87 L187 66 L200 73 L221 48" fill="none" stroke="#10b981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </> : <>
        {[25, 50, 75, 100].map(y => <path key={y} d={`M22 ${y}H220`} stroke="#303030" />)}
        {type === "bar" ? [38, 63, 48, 82, 69, 91].map((h,i) => <rect key={i} x={30+i*32} y={106-h} width="21" height={h} rx="2" fill={["#6366f1","#818cf8","#0ea5e9","#14b8a6","#8b5cf6","#4f46e5"][i]} />) : <>
          <path d="M22 89 L55 67 L88 78 L121 40 L154 55 L187 28 L220 17 V106 H22Z" fill="#172b40" />
          <path d="M22 89 L55 67 L88 78 L121 40 L154 55 L187 28 L220 17" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 96 L55 90 L88 61 L121 72 L154 46 L187 57 L220 37" fill="none" stroke="#14b8a6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>}
        <path d="M22 106H220" stroke="#404040" />
      </>}
    </svg>
  );
}
