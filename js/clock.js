// Countdown clock based on wall time (survives reloads, tab switches).
export class Clock {
  constructor(seconds) {
    this.ms = seconds * 1000;
    this.endsAt = null;
    this.stoppedAt = null;
  }
  get started() { return this.endsAt != null; }
  get stopped() { return this.stoppedAt != null; }
  start(now = Date.now()) { this.endsAt = now + this.ms; }
  add(seconds) {
    if (this.endsAt == null) this.ms += seconds * 1000;
    else this.endsAt += seconds * 1000;
  }
  left(now = Date.now()) {
    if (this.endsAt == null) return this.ms;
    return Math.max(0, this.endsAt - (this.stoppedAt ?? now));
  }
  stop(now = Date.now()) {
    if (this.stoppedAt == null && this.endsAt != null) this.stoppedAt = Math.min(now, this.endsAt);
  }
}
