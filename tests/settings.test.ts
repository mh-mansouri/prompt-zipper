import { describe, expect, it } from 'vitest';
import { DEFAULTS, normalize } from '../src/extension/shared/settings';
import { DEFAULT_METHOD, METHODS } from '../src/methods';

describe('settings', () => {
  it('start from the defaults', () => {
    expect(normalize({})).toEqual(DEFAULTS);
    expect(DEFAULTS.method).toBe(DEFAULT_METHOD.id);
  });

  it('keep valid values', () => {
    const stored = { level: 'aggressive', method: 'rules', offSites: ['chatgpt.com'] };
    expect(normalize(stored)).toEqual(stored);
  });

  it('replace values that are not valid', () => {
    expect(normalize({ level: 'extreme', method: 7, offSites: 'chatgpt.com' })).toEqual(DEFAULTS);
    expect(normalize({ offSites: ['chatgpt.com', 'example.com', 3, null] }).offSites).toEqual([
      'chatgpt.com',
    ]);
  });

  it('describe every method for the settings page', () => {
    for (const method of METHODS) expect(method.description, method.id).toBeTruthy();
  });
});
