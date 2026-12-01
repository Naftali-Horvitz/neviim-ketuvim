import { describe, expect, it } from 'vitest';
import { parsePositiveInt } from '../src/controllers/params.ts';
import { HttpError } from '../src/types/errors.ts';

describe('parsePositiveInt', () => {
  it('accepts positive integers up to the PostgreSQL integer max', () => {
    expect(parsePositiveInt('1', 'id')).toBe(1);
    expect(parsePositiveInt('742', 'id')).toBe(742);
    expect(parsePositiveInt('2147483647', 'id')).toBe(2147483647);
  });

  it.each([undefined, '', '0', '-5', '3.0', '+3', '0x10', 'NaN', '2147483648'])(
    'rejects %j with a 400 HttpError',
    (value) => {
      const call = () => parsePositiveInt(value, 'id');
      expect(call).toThrow(HttpError);
      expect(call).toThrow('id must be a positive integer');
    },
  );
});
