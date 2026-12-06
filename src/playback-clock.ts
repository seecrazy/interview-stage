type Timer = {
  due: number
  run: () => void
  handle?: ReturnType<typeof setTimeout>
}

export class PlaybackClock {
  private pausedAt: number | null = null
  private pausedTime = 0
  private timers = new Set<Timer>()
  private listeners = new Set<(paused: boolean) => void>()

  constructor(private readonly readTime = () => performance.now()) {}

  get paused() {
    return this.pausedAt !== null
  }

  now() {
    return (this.pausedAt ?? this.readTime()) - this.pausedTime
  }

  after(delay: number, run: () => void) {
    const timer = { due: this.now() + delay, run }
    this.timers.add(timer)
    this.schedule(timer)
    return () => {
      this.timers.delete(timer)
      this.clear(timer)
    }
  }

  subscribe(listener: (paused: boolean) => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  pause() {
    if (this.paused) return
    this.pausedAt = this.readTime()
    this.timers.forEach((timer) => this.clear(timer))
    this.listeners.forEach((listener) => listener(true))
  }

  resume() {
    if (this.pausedAt === null) return
    this.pausedTime += this.readTime() - this.pausedAt
    this.pausedAt = null
    this.timers.forEach((timer) => this.schedule(timer))
    this.listeners.forEach((listener) => listener(false))
  }

  private schedule(timer: Timer) {
    if (this.paused) return
    const handle = setTimeout(() => {
      if (timer.handle !== handle) return
      if (timer.due > this.now()) {
        this.schedule(timer)
        return
      }
      if (this.timers.delete(timer)) timer.run()
    }, Math.max(0, Math.ceil(timer.due - this.now())))
    timer.handle = handle
  }

  private clear(timer: Timer) {
    clearTimeout(timer.handle)
    timer.handle = undefined
  }
}
