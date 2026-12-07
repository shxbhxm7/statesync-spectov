import { useState } from "react";
import { Link } from "react-router-dom";
import { steps } from "../utils/demoSteps.js";
import "./demo-guide.css";

const guideIcons = [
  "M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 13h8v8h-8z",
  "M4 20l4-1 12-12-3-3L5 16z M14 7l3 3",
  "M20 7a9 9 0 1 0 1 8 M20 3v5h-5",
  "M3 3l18 18 M2 8a17 17 0 0 1 20 0 M5 12a11 11 0 0 1 14 0 M9 16a5 5 0 0 1 6 0 M12 20h.01",
  "M3 4h13v12H3z M6 20h7 M9 16v4 M18 10h4v10h-4z",
];

export default function DemoGuide({ onCreate, disabled }) {
  const [open, setOpen] = useState(true);
  if (!open) return <button type="button" className="secondary-button demo-walkthrough-toggle" onClick={() => setOpen(true)}>Show walkthrough</button>;
  return <section className="demo-walkthrough" aria-label="Explore StateSync">
    <header><h2>Explore StateSync</h2><button type="button" className="secondary-button" onClick={() => setOpen(false)}>Dismiss guide</button></header>
    <p>Try these five steps to experience operational state continuity.</p>
    <ol>{steps.map(([title, description], index) => <li key={title}><svg className="guide-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={guideIcons[index]}/></svg><strong>{title}</strong><span>{description}</span></li>)}</ol>
    <footer><Link to="/devices">Explore remote sessions</Link><button type="button" className="primary-button" disabled={disabled} onClick={onCreate}>Create a dashboard</button></footer>
  </section>;
}
