import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSettings } from '../lib/settings';
import { disposeUiAudio, setAudioForeground, setSoundEffects, startUiAudio } from './player';

/** Mounted after ContentGate: the saved mute preference is known before the startup gong. */
export function AudioEffects() {
  const { soundEffects } = useSettings();
  useEffect(() => {
    startUiAudio(soundEffects, AppState.currentState == null || AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => setAudioForeground(state === 'active'));
    return () => { subscription.remove(); disposeUiAudio(); };
  }, []);
  useEffect(() => setSoundEffects(soundEffects), [soundEffects]);
  return null;
}
