import { describe, expect, it } from 'vitest';
import {
  decodeLineupCompact,
  decodeMatchInvite,
  decodeTeamShare,
  encodeLineupCompact,
  encodeMatchInvite,
  encodeTeamCompact,
  encodeTeamShareUrl,
  exportTeamFileJson,
} from '../compactCodec';
import type { TeamRoster } from '../../types/volleyball';

describe('compactCodec offline QR serialization', () => {
  it('encodes and decodes a 6x6 lineup with teamName faithfully into a tiny string', () => {
    const encoded = encodeLineupCompact({
      matchCode: '8775K',
      mode: '6x6',
      setNumber: 2,
      side: 'A',
      teamName: 'CV Sierra|Sur Extra Largo',
      positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 },
      liberos: [1, 18],
      captainNumber: 7,
    });

    expect(encoded.length).toBeLessThan(72);
    const decoded = decodeLineupCompact(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.submission.matchCode).toBe('8775K');
      expect(decoded.submission.mode).toBe('6x6');
      expect(decoded.submission.setNumber).toBe(2);
      expect(decoded.submission.side).toBe('A');
      expect(decoded.submission.teamName).toBe('CV Sierra Sur Extra La');
      expect(decoded.submission.positions).toEqual({
        1: 7,
        2: 12,
        3: 4,
        4: 9,
        5: 15,
        6: 2,
      });
      expect(decoded.submission.liberos).toEqual([1, 18]);
      expect(decoded.submission.captainNumber).toBe(7);
    }
  });

  it('encodes and decodes a 4x4 Minivoley lineup without teamName or liberos', () => {
    const encoded = encodeLineupCompact({
      matchCode: '1037B',
      mode: '4x4',
      setNumber: 1,
      side: 'B',
      positions: { 1: 5, 2: 8, 3: 11, 4: 14 },
      liberos: [null, null],
      captainNumber: null,
    });

    const decoded = decodeLineupCompact(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.submission.mode).toBe('4x4');
      expect(decoded.submission.teamName).toBeUndefined();
      expect(decoded.submission.positions).toEqual({ 1: 5, 2: 8, 3: 11, 4: 14 });
      expect(decoded.submission.liberos).toEqual([null, null]);
      expect(decoded.submission.captainNumber).toBeNull();
    }
  });

  it('rejects tampered or corrupted lineup codes via checksum', () => {
    const encoded = encodeLineupCompact({
      matchCode: '8775K',
      mode: '6x6',
      setNumber: 1,
      side: 'A',
      positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 },
      liberos: [1, null],
      captainNumber: 7,
    });

    const tampered = encoded.replace('|7,12,', '|7,99,');
    const decoded = decodeLineupCompact(tampered);
    expect(decoded.ok).toBe(false);
  });

  it('encodes and decodes match invites from VM1, URL, or raw code', () => {
    const vm1 = encodeMatchInvite({
      code: '8775K',
      mode: '6x6',
      teamAName: 'CV Sierra Sur',
      teamBName: 'Atlético Levante',
    });
    expect(decodeMatchInvite(vm1)).toEqual({
      ok: true,
      code: '8775K',
      mode: '6x6',
      teamAName: 'CV Sierra Sur',
      teamBName: 'Atlético Levante',
    });

    expect(decodeMatchInvite('https://setboard.pages.dev/?join=4421m&mode=4x4')).toEqual({
      ok: true,
      code: '4421M',
      mode: '4x4',
    });

    expect(decodeMatchInvite('8775k')).toEqual({
      ok: true,
      code: '8775K',
    });
  });

  it('encodes and decodes team rosters with accents via VT1 QR and shareable URL', () => {
    const team: TeamRoster = {
      id: 't1',
      name: 'CV Sierra|Sur',
      category: '1ª División: A',
      mode: '6x6',
      color: '#2563eb',
      updatedAt: 1000,
      players: [
        { id: 'p1', number: 7, name: 'Lucía G.', role: 'COL', isCaptain: true },
        { id: 'p2', number: 1, name: 'Sofía;L.', role: 'LIB', isLibero: true },
        { id: 'p3', number: 12, name: 'Marta R.', role: 'REC' },
      ],
    };

    const compact = encodeTeamCompact(team);
    expect(compact.startsWith('VT1|')).toBe(true);

    const decodedQr = decodeTeamShare(compact);
    expect(decodedQr.ok).toBe(true);
    if (decodedQr.ok) {
      expect(decodedQr.team.name).toBe('CV Sierra Sur');
      expect(decodedQr.team.category).toBe('1ª División  A');
      expect(decodedQr.team.mode).toBe('6x6');
      expect(decodedQr.team.color).toBe('#2563eb');
      expect(decodedQr.team.players).toHaveLength(3);
      expect(decodedQr.team.players[0]).toMatchObject({
        number: 1,
        name: 'Sofía L.',
        role: 'LIB',
        isLibero: true,
        isCaptain: false,
      });
      expect(decodedQr.team.players[1]).toMatchObject({
        number: 7,
        name: 'Lucía G.',
        role: 'COL',
        isCaptain: true,
        isLibero: false,
      });
    }

    const url = encodeTeamShareUrl(team, 'https://setboard.pages.dev');
    expect(url.startsWith('https://setboard.pages.dev/?team=')).toBe(true);

    const decodedUrl = decodeTeamShare(url);
    expect(decodedUrl.ok).toBe(true);
    if (decodedUrl.ok) {
      expect(decodedUrl.team.name).toBe('CV Sierra Sur');
      expect(decodedUrl.team.players).toHaveLength(3);
    }

    const fileJson = exportTeamFileJson(team);
    const decodedFile = decodeTeamShare(fileJson);
    expect(decodedFile.ok).toBe(true);
    if (decodedFile.ok) {
      expect(decodedFile.team.name).toBe('CV Sierra|Sur');
      expect(decodedFile.team.players).toHaveLength(3);
    }

    // Tampered VT1 should be rejected
    const tampered = compact.replace('CV Sierra Sur', 'Otro Equipo');
    expect(decodeTeamShare(tampered).ok).toBe(false);
  });
});
