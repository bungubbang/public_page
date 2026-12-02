"use strict";

const GameAudio = (() => {
  const settings = { effects: true, music: true };
  const levels = { effects: .42, music: .105 };
  const channels = {};
  let audio;
  let breath;
  let nextBeat = 0;
  let beat = 0;
  let chapter = 0;
  const measures = [
    [50, 57, 62, 65, 69, 65, 62, 57],
    [46, 53, 58, 62, 65, 62, 58, 53],
    [48, 55, 60, 64, 67, 64, 60, 55],
    [45, 52, 57, 60, 64, 60, 57, 52],
  ];
  const frequency = note => 440 * 2 ** ((note - 69) / 12);

  function tone({ hz, end = hz, at, length, level, wave = "sine", bus = "effects" }) {
    if (!audio) return;
    const source = audio.createOscillator();
    const amp = audio.createGain();
    source.type = wave;
    source.frequency.setValueAtTime(hz, at);
    source.frequency.exponentialRampToValueAtTime(end, at + length);
    amp.gain.setValueAtTime(.0001, at);
    amp.gain.linearRampToValueAtTime(level, at + Math.min(.025, length * .29));
    amp.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(amp).connect(channels[bus]);
    source.start(at);
    source.stop(at + length + .01);
  }

  function hush(at, length, level, cutoff) {
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = breath;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter).connect(gain).connect(channels.effects);
    source.start(at);
    source.stop(at + length);
  }

  function musicSchedule() {
    if (audio.state !== "running") return;
    if (nextBeat < audio.currentTime - .25) nextBeat = audio.currentTime + .12;
    while (nextBeat < audio.currentTime + .33) {
      const pattern = measures[Math.floor(beat / 8) % measures.length];
      const step = beat % 8;
      const pitch = chapter % 3 === 1 ? 5 : chapter % 3 === 2 ? -5 : 0;
      const note = pattern[step] + pitch;
      if (settings.music) {
        const bus = "music";
        tone({ hz: frequency(note), at: nextBeat, length: .95, level: step === 0 ? .16 : .095, bus, wave: "triangle" });
        if (step % 4 === 0) {
          tone({ hz: frequency(pattern[0] - 12), at: nextBeat, length: 1.7, level: .115, bus });
        }
        if ([2, 6].includes(step)) {
          tone({ hz: frequency(note + 12), at: nextBeat + .11, length: .85, level: .046, bus });
        }
      }
      nextBeat += .39;
      beat += 1;
    }
  }

  function begin() {
    if (!audio) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Context) return;
      audio = new Context();
      for (const [key, level] of Object.entries(levels)) {
        const gain = audio.createGain();
        gain.gain.value = settings[key] ? level : 0;
        gain.connect(audio.destination);
        channels[key] = gain;
      }
      breath = audio.createBuffer(1, Math.ceil(audio.sampleRate * .25), audio.sampleRate);
      const samples = breath.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
      setInterval(musicSchedule, 160);
    }
    return audio.resume().catch(() => {});
  }

  function toggle(key) {
    settings[key] = !settings[key];
    if (audio) channels[key].gain.setTargetAtTime(settings[key] ? levels[key] : 0, audio.currentTime, .045);
    return settings[key];
  }

  function play(kind) {
    if (!audio || audio.state !== "running" || !settings.effects) return;
    const start = audio.currentTime + .006;
    const cue = (hz, end, offset, length, level, wave) => tone({ hz, end, at: start + offset, length, level, wave });
    const arpeggio = (notes, length = .21) => notes.forEach((note, i) => cue(frequency(note), frequency(note), i * .085, length, .13, "triangle"));
    switch (kind) {
      case "step":
        hush(start, .065, .09, 460);
        cue(130, 80, 0, .075, .038, "triangle");
        break;
      case "arrow":
      case "seed":
        hush(start, .11, .065, kind === "arrow" ? 2700 : 1250);
        cue(560, 235, .015, .12, .085, "sine");
        break;
      case "powershot":
        hush(start, .19, .13, 2900);
        cue(350, 1050, 0, .24, .11, "triangle");
        cue(1260, 660, .105, .21, .065, "sine");
        break;
      case "heal": arpeggio([69, 74, 77, 81], .31); break;
      case "jump":
        cue(190, 450, 0, .23, .1, "sine");
        break;
      case "leap":
      case "sword":
        hush(start, .17, .12, 2000);
        cue(375, 110, 0, .22, .13, "triangle");
        cue(840, 290, .055, .15, .075, "sine");
        break;
      case "impact":
      case "enemy":
        hush(start, .085, .09, 850);
        cue(170, 58, 0, .13, .14, "triangle");
        break;
      case "enemyWindup":
        hush(start, .20, .06, 620);
        cue(112, 216, 0, .26, .095, "triangle");
        break;
      case "boss":
        hush(start, .21, .12, 430);
        cue(108, 47, 0, .39, .19, "triangle");
        break;
      case "lantern": arpeggio([64, 69, 74, 81]); break;
      case "clear": arpeggio([62, 65, 69, 74, 77], .32); break;
      case "loss": arpeggio([65, 62, 57], .36); break;
      case "start": arpeggio([57, 62, 69]); break;
    }
  }

  return { begin, toggle, play, setChapter: index => { chapter = index; } };
})();
