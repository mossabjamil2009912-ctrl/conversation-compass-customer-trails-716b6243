import { speechSegments } from "./assistant-audio";

type Playback = { done: Promise<void>; stop: () => void };
type Dependencies = {
  generate: (text: string) => Promise<Blob>;
  playback: (blob: Blob) => Playback;
  onPlaying: (playing: boolean) => void;
  onError: (message: string) => void;
};
/** Browser-owned serial queue: no concurrent replay, and late results cannot play a stale turn. */
export class ReplyAudioPlayer {
  enabled = true;
  private epoch = 0;
  private queue: Promise<void> = Promise.resolve();
  private active: Playback | null = null;
  private cache = new Map<string, Blob>();
  private blocked = false;
  constructor(private deps: Dependencies) {}
  stop() { this.epoch++; this.active?.stop(); this.active = null; this.deps.onPlaying(false); }
  setEnabled(value: boolean) { this.enabled = value; this.blocked = false; if (!value) this.stop(); }
  dispose() { this.stop(); this.cache.clear(); }
  play(text: string): Promise<void> {
    this.stop();
    if (!this.enabled || this.blocked) return Promise.resolve();
    const epoch = this.epoch;
    this.queue = this.queue.catch(() => {}).then(async () => {
      if (epoch !== this.epoch || !this.enabled) return;
      this.deps.onPlaying(true);
      try {
        for (const segment of speechSegments(text)) {
          if (epoch !== this.epoch || !this.enabled) return;
          let blob = this.cache.get(segment);
          if (!blob) {
            blob = await this.deps.generate(segment);
            if (epoch !== this.epoch || !this.enabled) return;
            if (this.cache.size >= 12) this.cache.delete(this.cache.keys().next().value ?? "");
            this.cache.set(segment, blob);
          }
          const playback = this.deps.playback(blob);
          this.active = playback;
          await playback.done;
          if (this.active === playback) this.active = null;
        }
      } catch (e) {
        if (epoch === this.epoch) {
          this.blocked = true; // no automatic provider replay on following answers
          this.deps.onError(e instanceof Error ? e.message : "تعذر تشغيل الصوت؛ الإجابة المكتوبة متاحة.");
        }
      } finally { if (epoch === this.epoch) this.deps.onPlaying(false); }
    });
    return this.queue;
  }
}
