import { readFile } from 'node:fs/promises';
import pool from '../db.js';

try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(74192061)');
    const { rows: [existing] } = await client.query("SELECT to_regclass('public.statesync_cloud_schema') AS marker, to_regclass('public.dashboards') AS dashboards, to_regclass('public.state_snapshots') AS snapshots, to_regclass('public.snapshot_history') AS history");
    if (existing.marker) {
      if (!existing.dashboards || !existing.snapshots || !existing.history) throw new Error('Cloud schema incomplete');
      console.log('Cloud schema already initialized');
    } else {
      if (existing.dashboards || existing.snapshots || existing.history) throw new Error('Existing database detected; use a fresh dedicated database');
      const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
      await client.query(schema.replace(/^\s*(BEGIN|COMMIT);\s*$/gm, ''));
      await client.query('CREATE TABLE public.statesync_cloud_schema (version integer PRIMARY KEY); INSERT INTO public.statesync_cloud_schema VALUES (1)');
      console.log('Cloud schema initialized');
    }
    const { rows: versions } = await client.query('SELECT version FROM public.statesync_cloud_schema');
    const applied = new Set(versions.map(row => row.version));
    for (const [version, filename] of [[7, '007_workspace_foundation.sql'], [8, '008_workspace_pairing.sql'], [9, '009_demo_limits.sql']]) {
      if (applied.has(version)) continue;
      const sql = await readFile(new URL(`../migrations/${filename}`, import.meta.url), 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO public.statesync_cloud_schema(version) VALUES($1)', [version]);
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
} catch (error) { console.error('Database initialization failed:', error.message); process.exitCode = 1; }
finally { await pool.end(); }
