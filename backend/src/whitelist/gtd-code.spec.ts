import { newGtdCode, normalizeGtdCode } from './gtd-code';

describe('GTD codes', () => {
  it('makes codes that survive normalizing', () => {
    for (let i = 0; i < 200; i++) {
      const code = newGtdCode();
      expect(code).toMatch(/^GTD-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
      expect(normalizeGtdCode(code)).toBe(code);
    }
  });

  it('reads a code however it was typed', () => {
    for (const typed of [' gtd-7k2m-x9qd ', 'GTD7K2MX9QD', 'gtd 7K2M x9qd']) {
      expect(normalizeGtdCode(typed)).toBe('GTD-7K2M-X9QD');
    }
  });

  it("rejects what can't be a code", () => {
    // Empty, too short, too long, no prefix, letters never used in codes.
    for (const typed of [
      '',
      'GTD-7K2M',
      'GTD-7K2M-X9QDD',
      '7K2M-X9QD',
      'GTD-0OIL-X9QD',
    ]) {
      expect(normalizeGtdCode(typed)).toBeNull();
    }
  });
});
