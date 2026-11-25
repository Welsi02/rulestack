// Countdown clock based on wall time (survives reloads, tab switches). Can be paused.
export class Clock {
  constructor(seconds) {
    this.ms = seconds * 1000;
    this.endsAt = null;
    this.stoppedAt = null;
    this.pausedAt = null;
  }
  get started() { return this.endsAt != null; }
  get stopped() { return this.stoppedAt != null; }
  get paused() { return this.pausedAt != null; }
  start(now = Date.now()) { this.endsAt = now + this.ms; }
  add(seconds) {
    if (this.endsAt == null) this.ms += seconds * 1000;
    else this.endsAt += seconds * 1000;
  }
  left(now = Date.now()) {
    if (this.endsAt == null) return this.ms;
    return Math.max(0, this.endsAt - (this.stoppedAt ?? this.pausedAt ?? now));
  }
  pause(now = Date.now()) {
    if (this.started && !this.paused && !this.stopped) this.pausedAt = now;
  }
  resume(now = Date.now()) {
    if (!this.paused) return;
    this.endsAt += now - this.pausedAt;
    this.pausedAt = null;
  }
  stop(now = Date.now()) {
    this.resume(now);
    if (this.stoppedAt == null && this.endsAt != null) this.stoppedAt = Math.min(now, this.endsAt);
  }
}
