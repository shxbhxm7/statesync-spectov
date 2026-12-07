import { describe, it, expect } from 'vitest';
import { normalizePairingCode, describeEntryError } from './entryFeedback.js';
describe('workspace entry feedback',()=>{
  it('normalizes valid pasted codes',()=>expect(normalizePairingCode(' ABCDEF123456 ')).toBe('abcdef123456'));
  it('rejects invalid codes',()=>{for(const value of ['',null,'123','abcdef12345z','abcdef 123456'])expect(normalizePairingCode(value)).toBeNull();});
  it('explains rejected pairing without claiming a specific cause',()=>expect(describeEntryError('join',{status:400})).toMatch(/invalid, expired or already used/));
  it('handles rate limits, private rejection and offline state',()=>{expect(describeEntryError('join',{status:429})).toMatch(/Too many/);expect(describeEntryError('private',{status:401})).toMatch(/Incorrect password/);expect(describeEntryError('demo',{},false)).toMatch(/offline/);});
});
