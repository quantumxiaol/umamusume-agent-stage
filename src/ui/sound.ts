// Original pentatonic music-box loop, scheduled only after a user gesture.
export class Sound {
  private audio?: AudioContext;
  private next = 0;
  private index = 0;
  private theme = [
    76, 79, 81, 84, 83, 79, 76, 0, 74, 76, 79, 81, 76, 74, 72, 0, 69, 72, 76, 79, 76, 81, 79, 0, 74, 71, 74,
    79, 76, 74, 72, 0,
  ];
  unlock() {
    if (!window.AudioContext) return;
    this.audio ??= new AudioContext();
    if (this.audio.state === "suspended") void this.audio.resume();
  }
  private note(pitch: number, volume: number, duration: number, delay = 0) {
    const a = this.audio;
    if (!a || !pitch) return;
    const osc = a.createOscillator(),
      level = a.createGain();
    osc.type = "sine";
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    const time = a.currentTime + delay;
    level.gain.setValueAtTime(0.0001, time);
    level.gain.exponentialRampToValueAtTime(volume, time + 0.012);
    level.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(level).connect(a.destination);
    osc.start(time);
    osc.stop(time + duration);
  }
  cue(cue: "reward" | "click" | "travel") {
    if (cue === "click") this.note(81, 0.035, 0.09);
    else (cue === "reward" ? [76, 79, 84] : [69, 76]).forEach((n, i) => this.note(n, 0.055, 0.47, 0.08 * i));
  }
  tick(play: boolean) {
    if (!this.audio || !play || this.audio.currentTime < this.next) return;
    this.next = this.audio.currentTime + 0.31;
    this.note(this.theme[this.index]!, 0.048, 0.92);
    if (this.index % 4 === 0) this.note([48, 55, 53, 48, 45, 53, 55, 48][this.index / 4]!, 0.034, 1.75);
    this.index = (this.index + 1) % this.theme.length;
  }
}
