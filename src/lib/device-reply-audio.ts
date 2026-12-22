import { speechSegments } from "./assistant-audio";

/** Use the browser's Arabic speech engine without requiring manual voice setup. */
export class DeviceReplyAudio {
  enabled = true;
  private epoch = 0;
  private release: (() => void) | null = null;
  constructor(private synth: SpeechSynthesis, private utterance: (text: string) => SpeechSynthesisUtterance,
    private onPlaying: (value: boolean) => void, private onError: (message: string) => void) {}
  stop() { this.epoch++; this.release?.(); this.release = null; this.synth.cancel(); this.onPlaying(false); }
  setEnabled(value: boolean) { this.enabled = value; if (!value) this.stop(); }
  dispose() { this.stop(); }
  private async voice(epoch: number): Promise<SpeechSynthesisVoice | undefined> {
    const select = () => {
      const arabic = this.synth.getVoices().filter((v) => /^ar(?:[-_]|$)/i.test(v.lang));
      return arabic.find((v) => v.localService) ?? arabic.find((v) => v.default) ?? arabic[0];
    };
    const current = select();
    if (current) return current;
    return new Promise((resolve) => {
      let finished = false;
      const finish = (voice?: SpeechSynthesisVoice) => {
        if (finished) return; finished = true; clearTimeout(timer);
        this.synth.removeEventListener("voiceschanged", changed);
        if (this.release === cancel) this.release = null;
        resolve(voice);
      };
      const changed = () => { const found = select(); if (found) finish(found); };
      const cancel = () => finish();
      const timer = setTimeout(() => finish(), 2000);
      this.release = cancel;
      this.synth.addEventListener("voiceschanged", changed);
      changed();
      if (epoch !== this.epoch) finish();
    });
  }
  async play(text: string): Promise<void> {
    this.stop();
    if (!this.enabled || !text.trim()) return;
    const epoch = this.epoch;
    const voice = await this.voice(epoch);
    if (epoch !== this.epoch || !this.enabled) return;
    try {
      for (const segment of speechSegments(text)) {
        if (epoch !== this.epoch || !this.enabled) return;
        await new Promise<void>((resolve, reject) => {
          const speech = this.utterance(segment);
          if (voice) speech.voice = voice;
          speech.lang = voice?.lang ?? "ar-SA"; speech.rate = 0.95;
          let finished = false;
          const finish = (error?: Error) => {
            if (finished) return; finished = true; clearTimeout(timer);
            speech.onstart = null; speech.onend = null; speech.onerror = null;
            if (this.release === cancel) this.release = null;
            if (error) reject(error); else resolve();
          };
          const cancel = () => finish();
          const timer = setTimeout(() => { finish(new Error("لم يبدأ صوت الجهاز أو توقف؛ اضغط تشغيل الصوت مجدداً. الإجابة المكتوبة متاحة.")); this.synth.cancel(); }, 90000);
          this.release = cancel;
          speech.onstart = () => { if (epoch === this.epoch) this.onPlaying(true); };
          speech.onend = () => finish();
          speech.onerror = () => finish(new Error("تعذر تشغيل صوت الجهاز؛ اضغط تشغيل الصوت مجدداً للسماح بالصوت. الإجابة المكتوبة متاحة."));
          try { this.synth.speak(speech); } catch { finish(new Error("تعذر تشغيل صوت الجهاز؛ الإجابة المكتوبة متاحة.")); }
        });
      }
    } catch (e) { if (epoch === this.epoch) this.onError(e instanceof Error ? e.message : "تعذر تشغيل الصوت."); }
    finally { if (epoch === this.epoch) this.onPlaying(false); }
  }
}
