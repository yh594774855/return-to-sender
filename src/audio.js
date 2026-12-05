export function createAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let context = null;
  let master = null;
  let masterVolume = 0.65;
  let userMuted = false;
  let hostMuted = false;
  let disposed = false;
  let musicTimer = 0;
  let musicSequence = 0;

  const floorMelodies = [
    [110, 164.81, 196, 164.81, 146.83, 196, 220, 196],
    [98, 146.83, 185, 220, 185, 164.81, 220, 246.94],
    [82.41, 123.47, 146.83, 164.81, 146.83, 123.47, 185, 164.81],
    [92.5, 138.59, 185, 207.65, 185, 155.56, 207.65, 185],
    [123.47, 185, 220, 277.18, 246.94, 220, 185, 164.81],
  ];

  function applyVolume() {
    if (!master || !context) return;
    const target = userMuted || hostMuted ? 0 : masterVolume;
    master.gain.setTargetAtTime(target, context.currentTime, 0.025);
  }

  function ensureContext() {
    if (disposed || !AudioContextClass) return null;
    if (!context) {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      applyVolume();
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function onGesture() {
    ensureContext();
  }

  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture);

  function playTone({ frequency = 440, duration = 0.12, type = 'sine', volume = 0.08, slideTo } = {}) {
    const audioContext = context;
    if (!audioContext || userMuted || hostMuted) return;

    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const now = audioContext.currentTime;
    const end = now + Math.max(0.025, duration);

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), end);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(now);
    oscillator.stop(end + 0.01);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  function setMasterVolume(value) {
    masterVolume = Math.max(0, Math.min(1, Number(value) || 0));
    applyVolume();
  }

  function startMusic(floor, boss = false) {
    if (!context || disposed) return;
    stopMusic();
    const sequence = musicSequence;
    const melody = floorMelodies[(floor - 1) % floorMelodies.length];
    const interval = boss ? 260 : 430;
    const noteDuration = boss ? 0.23 : 0.38;
    let step = 0;

    function playStep() {
      if (disposed || sequence !== musicSequence) return;
      if (!userMuted && !hostMuted && masterVolume > 0) {
        const note = melody[step % melody.length];
        playMusicTone(note, noteDuration, 0.035, boss ? 'triangle' : 'sine');
        if (step % 4 === 0) playMusicTone(note * 0.5, noteDuration * 1.2, 0.025, 'triangle');
      }
      step += 1;
      musicTimer = window.setTimeout(playStep, interval);
    }

    playStep();
  }

  function playMusicTone(frequency, duration, volume, type) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;
    const end = now + duration;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(now);
    oscillator.stop(end + 0.01);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  function stopMusic() {
    musicSequence += 1;
    window.clearTimeout(musicTimer);
    musicTimer = 0;
  }

  function setMuted(muted) {
    userMuted = Boolean(muted);
    applyVolume();
  }

  function setHostMuted(muted) {
    hostMuted = Boolean(muted);
    applyVolume();
  }

  function toggleMuted() {
    setMuted(!userMuted);
    return userMuted;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('pointerdown', onGesture);
    window.removeEventListener('keydown', onGesture);
    stopMusic();
    if (context) context.close().catch(() => {});
  }

  return {
    playTone,
    startMusic,
    stopMusic,
    setMasterVolume,
    setMuted,
    setHostMuted,
    toggleMuted,
    get muted() { return userMuted || hostMuted; },
    dispose,
  };
}
