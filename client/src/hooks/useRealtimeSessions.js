import { workspace } from "../state/workspaceScope.js";
import { useEffect, useState } from 'react';
import { getDeviceId } from '../state/deviceId.js';

export function useRealtimeSessions(online, onChange) {
  const [connected, setConnected] = useState(false);
  const [deviceIds, setDeviceIds] = useState([]);
  useEffect(() => {
    if (online !== true) return;
    let stopped = false;
    let socket;
    let retry;
    let refresh;
    let delay = 1000;
    function connect() {
      const url = new URL('/ws', window.location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('deviceId', getDeviceId());
      url.searchParams.set('workspaceId', workspace.id);
      socket = new WebSocket(url);
      socket.onopen = () => {
        if (stopped) return;
        delay = 1000;
        setConnected(true);
        onChange();
      };
      socket.onmessage = ({ data }) => {
        if (stopped) return;
        try {
          const event = JSON.parse(data);
          if (event.type === 'presence' && Array.isArray(event.deviceIds)) setDeviceIds(event.deviceIds);
          if (event.type === 'sessions.changed' && !refresh) {
            refresh = setTimeout(() => { refresh = undefined; onChange(); }, 500);
          }
        } catch { /* Ignore invalid messages. */ }
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnected(false);
        setDeviceIds([]);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(refresh);
      socket?.close();
    };
  }, [online, onChange]);
  return { connected: online === true && connected, deviceIds: online === true && connected ? deviceIds : [] };
}
