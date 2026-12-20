
import { useEffect } from 'react';
import { router } from 'expo-router';
import { InputManager } from '@/utils/tv/InputManager';
import { useChannelNumberInput } from '@/utils/tv/useChannelNumberInput';

type Params = {
  isLive: boolean;
  onZap: (direction: 'up' | 'down') => void;
  onJumpToChannelNumber: (value: number) => void;
  onPlayPause?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onStop?: () => void;
  onSeek?: (deltaSeconds: number) => void;
  onExit?: () => boolean;
};

export function usePlayerInput({
  isLive,
  onZap,
  onJumpToChannelNumber,
  onPlayPause,
  onPlay,
  onPause,
  onStop,
  onSeek,
  onExit,
}: Params) {
  useEffect(
    () =>
      InputManager.pushBackHandler(() => {
        if (onExit?.()) return true;
        router.back();
        return true;
      }),
    [onExit]
  );

  useEffect(
    () =>
      InputManager.onMediaKey((action) => {
        switch (action) {
          case 'play_pause':
            onPlayPause?.();
            break;

          case 'play':
            onPlay?.();
            break;

          case 'pause':
            onPause?.();
            break;

          case 'stop':
            if (!isLive) onStop?.();
            break;

          case 'rewind':
            if (!isLive) onSeek?.(-10);
            break;

          case 'fast_forward':
            if (!isLive) onSeek?.(10);
            break;

          case 'next':
            if (isLive) onZap('up');
            break;

          case 'previous':
            if (isLive) onZap('down');
            break;
        }
      }),
    [
      isLive,
      onPlayPause,
      onPlay,
      onPause,
      onSeek,
      onStop,
      onZap,
    ]
  );

  useEffect(() => {
    if (!isLive) return;

    return InputManager.onChannelKey((direction) =>
      onZap(direction === 'up' ? 'up' : 'down')
    );
  }, [isLive, onZap]);

  useEffect(() => {
    if (!isLive) return;

    return InputManager.onGuideKey(() =>
      router.push('/guide')
    );
  }, [isLive]);

  const { pendingDigits } = useChannelNumberInput({
    enabled: isLive,
    onComplete: onJumpToChannelNumber,
  });

  return { pendingDigits };
}

export default usePlayerInput;
