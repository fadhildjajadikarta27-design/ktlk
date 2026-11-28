let context: AudioContext | undefined;

export function unlockAudio() {
  if (!globalThis.AudioContext) return;
  context ??= new AudioContext();
  void context.resume().catch(() => undefined);
}

export function sound(kind: 'step' | 'click' | 'done', enabled: boolean) {
  if (!enabled || !context || context.state !== 'running') return;
  const audio = context;
  const notes = kind === 'step' ? [112] : kind === 'click' ? [390] : [440, 554, 659];
  notes.forEach((frequency, index) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime + .08 * index;
    oscillator.type = kind === 'step' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, time);
    gain.gain.setValueAtTime(kind === 'step' ? .026 : .085, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + .095);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(time);
    oscillator.stop(time + .1);
  });
}
