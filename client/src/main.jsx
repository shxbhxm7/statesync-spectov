import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/monochrome.css';
import './styles/production-polish.css';
import './styles/ivory-theme.css';
import { discoverEntry } from './workspaceEntry.js';
import Welcome from './pages/Welcome.jsx';
const root = createRoot(document.getElementById('root'));
async function start() {
  root.render(<p role="status" style={{padding:24}}>Opening StateSync…</p>);
  try {
    const entry = await discoverEntry();
    if (!entry.workspaceId) { document.title = "Live Demo | StateSync"; root.render(<Welcome enabled={entry.enabled}/>); return; }
    globalThis.__STATESYNC_WORKSPACE_ID__ = entry.workspaceId;
    globalThis.__STATESYNC_ENTRY_KIND__ = entry.kind;
    const [{default:App},{default:AppUpdate}] = await Promise.all([import('./App.jsx'),import('./components/AppUpdate.jsx')]);
    root.render(<StrictMode><App/><AppUpdate/></StrictMode>);
  } catch { root.render(<main style={{padding:24}}><h1>Unable to open StateSync</h1><p>Check your connection and retry.</p><button onClick={()=>location.reload()}>Retry</button></main>); }
}
start();
