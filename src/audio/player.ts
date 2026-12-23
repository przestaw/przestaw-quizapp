// Efekty dźwiękowe interfejsu: kolejka odtwarzania, każde zdarzenie najwyżej raz, tylko gdy dźwięki są włączone i aplikacja jest na pierwszym planie.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { UI_VOLUMES, type UiSound } from './policy';

// Static Metro sources supplied by the app.
const sources: Record<UiSound, number> = {
  appOpen: require('@quiz/assets/audio/ui/appOpen.wav'),
  correct: require('@quiz/assets/audio/ui/correct.wav'),
  incorrect: require('@quiz/assets/audio/ui/incorrect.wav'),
  complete: require('@quiz/assets/audio/ui/complete.wav'),
  perfect: require('@quiz/assets/audio/ui/perfect.wav'),
  levelup: require('@quiz/assets/audio/ui/levelup.wav'),
};

export type AudioScope = { active: boolean };
type Job = { key: string; sounds: UiSound[]; scope?: AudioScope };
const players = new Map<UiSound, AudioPlayer>();
const playedEvents = new Set<string>();
let queue: Job[] = [];
let draining = false;
let enabled = false;
let foreground = false;
let generation = 0;
let ready: Promise<void> | null = null;
let active: { scope?: AudioScope; stop: () => void } | null = null;

const allowed = (job: Job, epoch: number) => enabled && foreground && epoch === generation && job.scope?.active !== false;
const warn = (error: unknown) => console.warn('audio: effect skipped', error);

function prepare(): Promise<void> {
  ready ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false })
    .catch((error) => { ready = null; throw error; });
  return ready;
}

function playerFor(sound: UiSound): AudioPlayer {
  let player = players.get(sound);
  if (!player) {
    player = createAudioPlayer(sources[sound], { updateInterval: 50, downloadFirst: true });
    player.volume = UI_VOLUMES[sound];
    player.loop = false;
    players.set(sound, player);
  }
  return player;
}

function playClip(sound: UiSound, job: Job, epoch: number): Promise<void> {
  const player = playerFor(sound);
  return new Promise((resolve) => {
    let done = false;
    let starting = false;
    let started = false;
    let subscription: { remove(): void } | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      if (timeout) clearTimeout(timeout);
      subscription?.remove();
      try { player.pause(); } catch (error) { warn(error); }
      if (active?.stop === finish) active = null;
      resolve();
    };
    const start = () => {
      if (starting || done) return;
      starting = true;
      void player.seekTo(0).then(() => {
        if (done) return;
        if (!allowed(job, epoch)) { finish(); return; }
        started = true;
        player.play();
      }).catch((error) => { warn(error); finish(); });
    };
    active = { scope: job.scope, stop: finish };
    try {
      subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (started && status.didJustFinish) finish();
        else if (status.isLoaded && !starting) start();
      });
      // A broken asset must not hang the queue. No application workflow awaits audio.
      timeout = setTimeout(finish, 8000);
      if (!allowed(job, epoch)) finish();
      else if (player.isLoaded) start();
    } catch (error) { warn(error); finish(); }
  });
}

async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length > 0) {
      const job = queue.shift()!;
      const epoch = generation;
      if (!allowed(job, epoch)) continue;
      try {
        await prepare();
        for (const sound of job.sounds) {
          if (!allowed(job, epoch)) break;
          await playClip(sound, job, epoch);
        }
      } catch (error) { warn(error); }
    }
  } finally { draining = false; }
}

/** A committed event is handled once, even when disabled; unmuting never replays history. */
export function playUiEvent(key: string, sounds: UiSound[], scope?: AudioScope) {
  if (playedEvents.has(key)) return;
  playedEvents.add(key);
  if (playedEvents.size > 1024) playedEvents.delete(playedEvents.values().next().value!);
  if (!enabled || !foreground || scope?.active === false || sounds.length === 0) return;
  queue.push({ key, sounds, scope });
  void drain();
}

function stopAll() {
  generation++;
  queue = [];
  active?.stop();
}

/** Włącza/wyłącza efekty; wyłączenie przerywa bieżący i czyści kolejkę. */
export function setSoundEffects(value: boolean) {
  enabled = value;
  if (!value) stopAll();
}

/** Ustawia stan pierwszego planu; przejście w tło przerywa bieżący i czyści kolejkę. */
export function setAudioForeground(value: boolean) {
  foreground = value;
  if (!value) stopAll();
}

/** Start: ustawia stan, zgłasza dźwięk otwarcia aplikacji i (gdy dozwolone) wstępnie tworzy odtwarzacze. */
export function startUiAudio(value: boolean, isForeground: boolean) {
  setSoundEffects(value);
  setAudioForeground(isForeground);
  playUiEvent('process:appOpen', ['appOpen']);
  if (value && isForeground) {
    const epoch = generation;
    void prepare().then(() => {
      if (epoch === generation && enabled && foreground) for (const sound of Object.keys(sources) as UiSound[]) playerFor(sound);
    }).catch(warn);
  }
}

/** Dezaktywuje zakres: usuwa jego zadania z kolejki i przerywa jego bieżący dźwięk. */
export function cancelAudioScope(scope: AudioScope) {
  scope.active = false;
  queue = queue.filter((job) => job.scope !== scope);
  if (active?.scope === scope) active.stop();
}

/** Zatrzymuje wszystko i zwalnia odtwarzacze. */
export function disposeUiAudio() {
  stopAll();
  for (const player of players.values()) {
    try { player.remove(); } catch (error) { warn(error); }
  }
  players.clear();
  ready = null;
  foreground = false;
}
