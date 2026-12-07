import { useRef, useState } from 'react';
import { authRequest, enterWorkspace } from '../workspaceEntry.js';
import { normalizePairingCode, describeEntryError } from '../utils/entryFeedback.js';
import { steps } from '../utils/demoSteps.js';
import './welcome.css';

const features = [
  ['recovery', 'State recovery', 'Restore captured work and continue.'],
  ['offline', 'Offline-first', 'Keep working, then sync when you’re back online.'],
  ['devices', 'Cross-device', 'Continue your work on another device.'],
];
const paths = {
  recovery: <><path d="M20 8a9 9 0 0 0-16-2L2 9m0-6v6h6M4 16a9 9 0 0 0 16 2l2-3m0 6v-6h-6"/></>,
  offline: <><path d="m3 3 18 18M2 8a16 16 0 0 1 4-2m4-1a16 16 0 0 1 12 3M5 12a11 11 0 0 1 5-2m5 0 4 2M8 16a6 6 0 0 1 4-2"/><circle cx="12" cy="20" r=".8"/></>,
  devices: <><rect x="2" y="3" width="15" height="12" rx="2"/><path d="M9 15v5m-4 0h8"/><rect x="17" y="10" width="5" height="11" rx="1"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
};
function EntryIcon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
export default function Welcome({enabled}) {
  const [code,setCode] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [guide,setGuide] = useState(true);
  const pending = useRef(false);
  async function run(action,body) {
    if (pending.current || (action !== 'private' && !enabled)) return;
    if (action === 'join' && !normalizePairingCode(body.code)) {
      setError('Enter a valid 12-character pairing code (0–9 and a–f).'); return;
    }
    pending.current = true; setBusy(action); setError('');
    try { enterWorkspace(await authRequest(action,body)); }
    catch(e) { setError(describeEntryError(action,e,navigator.onLine)); pending.current=false; setBusy(''); }
  }
  function showGuide() { setGuide(true); }
  const launch = () => run('demo',{});
  const demoDisabled = Boolean(busy) || !enabled;
  return <div className="entry-page">
    <header className="entry-header"><a className="entry-logo" href="/" aria-label="StateSync home"><img src="/favicon.svg?v=2" alt="" width={28} height={28} className="brand-logo" />StateSync</a><nav aria-label="Demo navigation"><a href="#live-demo">Live Demo</a><a href="#explore" onClick={showGuide}>How It Works</a><a href="https://github.com/shxbhxm7/statesync-spectov#system-architecture">Architecture</a><a href="https://github.com/shxbhxm7/statesync-spectov">GitHub ↗</a></nav></header>
    <main className="entry-card" id="live-demo">
      <div className="entry-launch"><div className="entry-hero"><p className="entry-brand">STATESYNC / LIVE DEMO</p><h1>Pick up exactly where you left off.</h1><p>Try StateSync in a live workspace. Recover unsaved work, continue across devices and keep editing offline.</p></div>
      <div className="entry-features">{features.map(([icon,title,description])=><div className="entry-feature" key={icon}><EntryIcon name={icon}/><div><strong>{title}</strong><p>{description}</p></div></div>)}</div>
      <div className="entry-cta"><button type="button" disabled={demoDisabled} onClick={launch}>{busy==='demo'?'Opening workspace…':'Launch Live Demo →'}</button>
      <small className="entry-note">{enabled?'No registration required. Demo workspaces expire after 48 hours.':'Public demo is not enabled yet.'}</small></div>
      </div><div className="entry-access"><section className="entry-pair" aria-labelledby="entry-pair-title"><div className="entry-pair-heading"><EntryIcon name="devices"/><div><h2 id="entry-pair-title">Join another device</h2><p>Continue the same workspace on a different device using your pairing code.</p></div></div><form onSubmit={e=>{e.preventDefault();run('join',{code:normalizePairingCode(code)||code});}}><label htmlFor="pair-code">Pairing code</label><input id="pair-code" value={code} onChange={e=>setCode(e.target.value)} required maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="pair-help" placeholder="Enter 12-character pairing code"/><button disabled={demoDisabled}>{busy==='join'?'Joining…':'Join workspace'}</button></form><small id="pair-help" className="entry-note">Generate a code in Settings on your original device. Codes are single-use and valid for 15 minutes.</small></section>
      <details className="entry-private"><summary><EntryIcon name="lock"/><span>Private access</span><span className="entry-chevron" aria-hidden="true"/></summary><form onSubmit={e=>{e.preventDefault();run('private',{password});}}><label htmlFor="private-password">Password</label><input id="private-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/><button disabled={Boolean(busy)}>{busy==='private'?'Signing in…':'Sign in'}</button></form></details>
      {error&&<p className="entry-error" role="alert">{error}</p>}</div>
      <section id="explore" className="entry-guide">{guide?<><div className="entry-guide-intro"><h2>Explore StateSync</h2><p>A quick walkthrough to get you started.</p><span className="entry-guide-duration">2-minute walkthrough</span></div><button className="entry-dismiss" type="button" aria-label="Dismiss walkthrough" onClick={()=>setGuide(false)}>×</button><ol>{steps.map(([title,description],i)=><li key={title}><span className="entry-step">{i+1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol><div className="entry-guide-footer"><a href="https://github.com/shxbhxm7/statesync-spectov#try-the-live-demo">See how it works ↗</a><button type="button" disabled={demoDisabled} onClick={launch}>Start exploring →</button></div></>:<button className="entry-guide-toggle" type="button" onClick={showGuide}>Show walkthrough</button>}</section>
    </main>
  </div>;
}
