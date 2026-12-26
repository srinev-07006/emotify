import { buildQuery } from './musicService';

test('buildQuery adds genre term and supports uplift mode', () => {
  const q1 = buildQuery('angry', 'uplift', 'lofi');
  expect(q1.toLowerCase()).toContain('lofi');

  const q2 = buildQuery('happy', 'match', 'electronic');
  expect(q2.toLowerCase()).toContain('electronic');

  const q3 = buildQuery('sad', 'match', 'all');
  expect(typeof q3).toBe('string');
  expect(q3.length).toBeGreaterThan(0);
});
