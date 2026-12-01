import { useEffect, useState } from "react";

export default function App() {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => {
        if (!res.ok) {
          throw new Error("Connection failed");
        }

        return res.json();
      })
      .then((data) => {
        setStatus(data.ok ? "Connected" : "Disconnected");
      })
      .catch(() => {
        setStatus("Disconnected");
      });
  }, []);

  return (
    <main className="container">
      <h1>StateSync</h1>
      <p>Application state management and synchronization</p>

      <div className="status">
        Backend status: {status}
      </div>
    </main>
  );
}