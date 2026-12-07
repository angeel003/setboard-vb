import { describe, expect, it } from 'vitest';
import {
  applyRotationSteps,
  detectRedesignatedLiberos,
  generateMatchCode,
  getCourtGridRows,
  rotatePositions,
  validateLineup,
} from '../volleyball';
import type { TeamRoster } from '../../types/volleyball';

describe('volleyball rotation & rules', () => {
  it('rotates 6x6 clockwise (Z2->Z1, ..., Z1->Z6) and counter-clockwise back', () => {
    const initial = { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 };
    const rotatedCw = rotatePositions(initial, '6x6', 'cw');
    expect(rotatedCw).toEqual({
      1: 12,
      2: 4,
      3: 9,
      4: 15,
      5: 2,
      6: 7,
    });

    const backCcw = rotatePositions(rotatedCw, '6x6', 'ccw');
    expect(backCcw).toEqual(initial);
  });

  it('rotates 4x4 (Minivoley) clockwise and full-circle returns to initial', () => {
    const initial = { 1: 10, 2: 20, 3: 30, 4: 40 };
    const step1 = rotatePositions(initial, '4x4', 'cw');
    expect(step1).toEqual({ 1: 20, 2: 30, 3: 40, 4: 10 });

    const fullCircle = applyRotationSteps(initial, '4x4', 4);
    expect(fullCircle).toEqual(initial);
  });

  it('computes authentic court grid rows for normal and mirrored views', () => {
    expect(getCourtGridRows('6x6', false)).toEqual([
      [4, 3, 2],
      [5, 6, 1],
    ]);
    expect(getCourtGridRows('6x6', true)).toEqual([
      [1, 6, 5],
      [2, 3, 4],
    ]);
    expect(getCourtGridRows('4x4', false)).toEqual([
      [3],
      [4, 2],
      [1],
    ]);
    expect(getCourtGridRows('4x4', true)).toEqual([
      [1],
      [2, 4],
      [3],
    ]);
  });

  it('validates missing zones, duplicate jerseys, libero conflict, and captain warning', () => {
    const incomplete = validateLineup(
      { 1: 7, 2: 12, 3: null, 4: 9, 5: 15, 6: 2 },
      [1, null],
      7,
      '6x6'
    );
    expect(incomplete.valid).toBe(false);
    expect(incomplete.errors.some((e) => e.includes('Zona III'))).toBe(true);

    const dupCourt = validateLineup(
      { 1: 7, 2: 7, 3: 4, 4: 9, 5: 15, 6: 2 },
      [1, 18],
      7,
      '6x6'
    );
    expect(dupCourt.valid).toBe(false);
    expect(dupCourt.errors.some((e) => e.includes('#7'))).toBe(true);

    const liberoOnCourt = validateLineup(
      { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 1 },
      [1, 18],
      7,
      '6x6'
    );
    expect(liberoOnCourt.valid).toBe(false);
    expect(liberoOnCourt.errors.some((e) => e.includes('líbero'))).toBe(true);

    const roster: TeamRoster = {
      id: 't1',
      name: 'Test',
      mode: '6x6',
      color: '#dc2626',
      updatedAt: 0,
      players: [{ id: 'p1', number: 1, name: 'Ana', role: 'LIB', isLibero: true }],
    };
    const rosterLiberoPlayingField = validateLineup(
      { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 1 },
      [18, null],
      null,
      '6x6',
      roster
    );
    expect(rosterLiberoPlayingField.valid).toBe(true);
    expect(
      rosterLiberoPlayingField.warnings.some((w) => w.includes('Líbero habitual'))
    ).toBe(true);

    // Rule 19.1.3: A libero from Set 1 cannot move to court in Set 2
    const prevLiberoToCourt = validateLineup(
      { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 1 },
      [18, null],
      7,
      '6x6',
      undefined,
      [{ positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 }, liberos: [1, 18] }]
    );
    expect(prevLiberoToCourt.valid).toBe(false);
    expect(prevLiberoToCourt.errors.some((e) => e.includes('19.1.3'))).toBe(true);

    // Rule 19.4: A court player from Set 1 can be re-designated as Libero in Set 2
    const prevSet = [{ positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 }, liberos: [1, null] as [number | null, number | null] }];
    expect(detectRedesignatedLiberos([2, null], prevSet, '6x6')).toEqual([2]);
    const redesignatedLibero = validateLineup(
      { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 11 },
      [2, null],
      7,
      '6x6',
      undefined,
      prevSet
    );
    expect(redesignatedLibero.valid).toBe(true);
    expect(
      redesignatedLibero.warnings.some(
        (w) => w.includes('Re-designación de líbero') && !w.toLowerCase().includes('lesión')
      )
    ).toBe(true);

    const clean = validateLineup(
      { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 },
      [1, 18],
      7,
      '6x6'
    );
    expect(clean.valid).toBe(true);
    expect(clean.errors).toHaveLength(0);
    expect(clean.warnings).toHaveLength(0);
  });

  it('generates 6-char unambiguous crypto match codes and avoids existing collisions', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const code = generateMatchCode(seen);
      expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
      expect(code).not.toMatch(/[0O1IL]/);
      expect(seen.has(code)).toBe(false);
      seen.add(code);
    }
  });
});
