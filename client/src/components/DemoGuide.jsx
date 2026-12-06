import { useState } from "react";
import { Link } from "react-router-dom";
import { steps } from "../utils/demoSteps.js";
import "./demo-guide.css";

export default function DemoGuide({ onCreate, disabled }) {
  const [open, setOpen] = useState(true);
  if (!open) return <button type="button" className="secondary-button" onClick={() => setOpen(true)}>Show walkthrough</button>;
  return <section className="demo-walkthrough" aria-label="Explore StateSync">
    <header><h2>Explore StateSync</h2><button type="button" className="secondary-button" onClick={() => setOpen(false)}>Dismiss guide</button></header>
    <p>Try these five steps to experience operational state continuity.</p>
    <ol>{steps.map(([title, description]) => <li key={title}><strong>{title}</strong><span>{description}</span></li>)}</ol>
    <footer><Link to="/devices">Explore remote sessions</Link><button type="button" className="primary-button" disabled={disabled} onClick={onCreate}>Create a dashboard</button></footer>
  </section>;
}
