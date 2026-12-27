import { buildQuery, buildYouTubeMusicUrl, getExternalTrackUrl } from './musicService';

test('buildQuery adds genre term and supports uplift mode', () => {
  const q1 = buildQuery('angry', 'uplift', 'lofi');
  expect(q1.toLowerCase()).toContain('lofi');

  const q2 = buildQuery('happy', 'match', 'electronic');
  expect(q2.toLowerCase()).toContain('electronic');

  const q3 = buildQuery('sad', 'match', 'all');
  expect(typeof q3).toBe('string');
  expect(q3.length).toBeGreaterThan(0);
});

test('builds YouTube Music links and upgrades legacy Apple Music links', () => {
  const ytUrl = buildYouTubeMusicUrl('Blinding Lights', 'The Weeknd');
  expect(ytUrl).toBe('https://music.youtube.com/search?q=Blinding%20Lights%20The%20Weeknd');

  expect(
    getExternalTrackUrl({
      title: 'Shape of You',
      artist: 'Ed Sheeran',
      songUrl: 'https://music.apple.com/us/album/shape-of-you/123',
    })
  ).toBe('https://music.youtube.com/search?q=Shape%20of%20You%20Ed%20Sheeran');
});
