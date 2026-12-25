import { render, screen, fireEvent } from '@testing-library/react';
import AudioPlayerBar from './components/AudioPlayerBar';

test('renders audio player bar and triggers controls', () => {
  const onTogglePlay = jest.fn();
  const onClose = jest.fn();
  const track = {
    title: 'Preview Song',
    artist: 'Deezer Artist',
    previewUrl: 'https://example.com/preview.mp3',
    spotifyUrl: 'https://www.deezer.com/track/1',
  };

  render(
    <AudioPlayerBar
      track={track}
      isPlaying={false}
      currentTime={5}
      duration={30}
      onTogglePlay={onTogglePlay}
      onSeek={jest.fn()}
      onClose={onClose}
    />
  );

  expect(screen.getByText('Preview Song')).toBeInTheDocument();
  expect(screen.getByText(/Deezer Artist · 0:05 \/ 0:30/)).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText('Play preview'));
  expect(onTogglePlay).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByLabelText('Close player'));
  expect(onClose).toHaveBeenCalledTimes(1);
});
