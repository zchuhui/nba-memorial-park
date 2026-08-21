export class AudioDirector {
  private context: AudioContext | undefined;
  private ambientGain: GainNode | undefined;
  private ambientOscillators: OscillatorNode[] = [];

  async enable(): Promise<void> {
    const AudioContextConstructor = window.AudioContext;
    if (!this.context) {
      this.context = new AudioContextConstructor();
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;

      this.ambientGain = this.context.createGain();
      this.ambientGain.gain.value = 0.018;
      this.ambientGain.connect(filter);
      filter.connect(this.context.destination);

      for (const frequency of [55, 82.5]) {
        const oscillator = this.context.createOscillator();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        oscillator.connect(this.ambientGain);
        oscillator.start();
        this.ambientOscillators.push(oscillator);
      }
    }
    if (this.context.state === "suspended") await this.context.resume();
  }

  speak(text: string, locale: "zh-CN" | "en-US"): void {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = 0.92;
    utterance.pitch = 0.92;
    window.speechSynthesis.speak(utterance);
  }

  stopNarration(): void {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  dispose(): void {
    this.stopNarration();
    this.ambientOscillators.forEach((oscillator) => oscillator.stop());
    this.ambientOscillators = [];
    void this.context?.close();
    this.context = undefined;
  }
}
