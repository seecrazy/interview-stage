import { speechRate, spokenLineMs } from './data/dialogue.mjs'
import { PlaybackClock } from './playback-clock'
import type { Role } from './data'
import { readLocal, writeLocal } from './storage'
import { gradioAudio, gradioUrl, localEndpoints, localFetchOptions, localUrl } from './local-tts.mjs'

export { localEndpoints } from './local-tts.mjs'

export type Source = 'recorded' | 'browser' | 'local' | 'silent'
export type Settings = {
  source: Source
  endpoint: string
  localProtocol: 'gradio' | 'audio'
  method: 'POST' | 'GET'
  textField: string
  extra: string
  speed: number
  readAnswer: boolean
}

export const defaultSettings: Settings = {
  source: 'recorded', endpoint: localEndpoints.gradio, localProtocol: 'gradio', method: 'POST',
  textField: 'text', extra: '', speed: 1, readAnswer: false,
}
const key = 'interview-stage.audio.v1'

export function readSettings(): Settings {
  const saved = readLocal<Partial<Settings>>(key, {})
  if (saved.localProtocol || !saved.endpoint) return { ...defaultSettings, ...saved }
  const legacyDefault = saved.endpoint === localEndpoints.audio && (saved.method ?? 'POST') === 'POST'
    && (saved.textField ?? 'text') === 'text' && !saved.extra?.trim()
  return legacyDefault
    ? { ...defaultSettings, ...saved, endpoint: localEndpoints.gradio }
    : { ...defaultSettings, ...saved, localProtocol: 'audio' }
}
export function writeSettings(settings: Settings) {
  writeLocal(key, settings)
}

function hasNativeSpeech() {
  return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function unlockSpeech(settings: Settings) {
  if (settings.source === 'silent' || !hasNativeSpeech()) return
  try {
    // Keep this in the trusted event handler for browsers that gate synthesis.
    const utterance = new SpeechSynthesisUtterance('开始')
    utterance.lang = 'zh-CN'
    utterance.volume = 0
    speechSynthesis.speak(utterance)
  } catch {
    // The playback layer will use timed captions if synthesis is unavailable.
  }
}

const pitches = { interviewer: 0.86, candidate: 1.04 }
const chineseVoices = () => speechSynthesis.getVoices().filter((v) => v.localService && /^zh(?:[-_]|$)/i.test(v.lang))

function chooseVoice(role: Role): SpeechSynthesisVoice | undefined {
  const chinese = chineseVoices().sort((a, b) => Number(/^zh[-_]cn$/i.test(b.lang)) - Number(/^zh[-_]cn$/i.test(a.lang)))
  return role === 'candidate' ? chinese.find((voice) => voice.voiceURI !== chinese[0]?.voiceURI) ?? chinese[0] : chinese[0]
}

function watchdogMs(text: string, rate: number) {
  return Math.max(4000, spokenLineMs(text, rate) + 10_000)
}

type Callbacks = {
  start: (source: Source) => void
  end: () => void
  failure: (source: Exclude<Source, 'silent'>) => void
}

function nativeSpeech(text: string, role: Role, rate: number, callbacks: Callbacks, clock: PlaybackClock): () => void {
  let disposed = false
  let ownsPause = false
  let utterance: SpeechSynthesisUtterance | undefined
  let keepAlive = 0
  let cancelWatchdog = () => {}
  let cancelVoiceWait = () => {}
  let cancelStartWatchdog = () => {}
  const unsubscribe = clock.subscribe((paused) => {
    if (!utterance) {
      if (!paused && hasNativeSpeech()) voicesChanged()
      return
    }
    if (paused) {
      ownsPause = !speechSynthesis.paused
      if (ownsPause) speechSynthesis.pause()
    } else if (ownsPause) {
      ownsPause = false
      speechSynthesis.resume()
    }
  })

  const dispose = () => {
    if (disposed) return
    disposed = true
    unsubscribe()
    cancelWatchdog()
    cancelVoiceWait()
    cancelStartWatchdog()
    window.clearInterval(keepAlive)
    if (hasNativeSpeech()) speechSynthesis.removeEventListener('voiceschanged', voicesChanged)
    if (!utterance) return
    utterance.onstart = utterance.onend = utterance.onerror = null
    speechSynthesis.cancel()
    if (ownsPause && speechSynthesis.paused) speechSynthesis.resume()
    utterance = undefined
  }
  const finish = (callback: () => void) => {
    if (disposed) return
    dispose()
    callback()
  }
  const fail = () => finish(() => callbacks.failure('browser'))
  const speak = (voice: SpeechSynthesisVoice) => {
    if (disposed || utterance || clock.paused) return
    cancelVoiceWait()
    speechSynthesis.removeEventListener('voiceschanged', voicesChanged)
    try {
      utterance = new SpeechSynthesisUtterance(text)
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.pitch = pitches[role]
      utterance.rate = rate
      utterance.onstart = () => {
        if (disposed) return
        cancelStartWatchdog()
        callbacks.start('browser')
      }
      utterance.onend = () => finish(callbacks.end)
      utterance.onerror = fail
      keepAlive = window.setInterval(() => {
        if (!clock.paused && speechSynthesis.speaking && !speechSynthesis.paused) {
          speechSynthesis.pause()
          speechSynthesis.resume()
        }
      }, 12_000)
      cancelWatchdog = clock.after(watchdogMs(text, rate), () => finish(callbacks.end))
      cancelStartWatchdog = clock.after(2300, fail)
      speechSynthesis.speak(utterance)
    } catch {
      fail()
    }
  }
  function voicesChanged() {
    const voice = chooseVoice(role)
    if (voice) speak(voice)
  }
  if (!hasNativeSpeech()) {
    cancelVoiceWait = clock.after(0, fail)
    return dispose
  }
  const voice = chooseVoice(role)
  if (voice) speak(voice)
  else {
    speechSynthesis.addEventListener('voiceschanged', voicesChanged)
    cancelVoiceWait = clock.after(500, fail)
  }
  return dispose
}

export function localRequest(settings: Settings, text: string) {
  const url = localUrl(settings.endpoint)
  const field = settings.textField.trim()
  if (!field) throw new Error('文本字段不能为空')
  const extra = settings.extra.trim() ? JSON.parse(settings.extra) : {}
  if (extra === null || Array.isArray(extra) || typeof extra !== 'object') {
    throw new Error('附加参数必须是 JSON 对象')
  }
  const payload = { ...extra, [field]: text }
  const options = localFetchOptions(url, settings.method)
  if (settings.method === 'POST') {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(payload)
  } else {
    for (const [name, value] of Object.entries(payload)) {
      url.searchParams.set(name, typeof value === 'string' ? value : JSON.stringify(value))
    }
  }
  return { url, options }
}

export function validateLocalSettings(settings: Settings) {
  if (settings.localProtocol === 'gradio') gradioUrl(settings.endpoint)
  else localRequest(settings, '测试')
}

export function requestLocalAudio(settings: Settings, text: string, role: Role, signal: AbortSignal) {
  if (settings.localProtocol === 'gradio') return gradioAudio(settings.endpoint, text, role, signal)
  const { url, options } = localRequest(settings, text)
  return fetch(url, { ...options, signal })
}

function audioSpeech(
  text: string, rate: number, source: 'local' | 'recorded', timeout: number,
  load: (signal: AbortSignal) => Promise<Response>, callbacks: Callbacks, clock: PlaybackClock,
): () => void {
  const controller = new AbortController()
  const audio = new Audio()
  let objectUrl: string | undefined
  let disposed = false
  let started = false
  let attempt = 0
  let cancelTimer = clock.after(timeout, fail)
  const unsubscribe = clock.subscribe((paused) => {
    if (paused) {
      attempt++
      audio.pause()
    } else {
      void startPlayback()
    }
  })

  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe()
    cancelTimer()
    controller.abort()
    audio.onended = audio.onerror = audio.onplaying = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
  function finish() {
    if (disposed) return
    dispose()
    callbacks.end()
  }
  function fail() {
    if (disposed) return
    dispose()
    callbacks.failure(source)
  }
  async function startPlayback() {
    if (!objectUrl || disposed || clock.paused) return
    const currentAttempt = ++attempt
    try {
      await audio.play()
    } catch {
      // Pausing an element can reject its pending play promise.
      if (attempt === currentAttempt) fail()
    }
  }
  async function prepare() {
    try {
      const response = await load(controller.signal)
      if (!response.ok) throw new Error('TTS endpoint returned an error')
      const blob = await response.blob()
      if (disposed) return
      if (!blob.size || !/^(audio\/|application\/octet-stream\b|$)/i.test(blob.type)) {
        throw new Error('TTS endpoint did not return audio')
      }
      objectUrl = URL.createObjectURL(blob)
      audio.src = objectUrl
      audio.playbackRate = rate
      audio.onplaying = () => {
        if (disposed || started || clock.paused) return
        started = true
        cancelTimer()
        const duration = Number.isFinite(audio.duration) ? audio.duration * 1000 / rate : 0
        cancelTimer = clock.after(Math.max(watchdogMs(text, rate), duration + 3000), finish)
        callbacks.start(source)
      }
      audio.onended = finish
      audio.onerror = fail
      void startPlayback()
    } catch {
      fail()
    }
  }
  void prepare()
  return dispose
}

export function playLine(
  text: string, role: Role, settings: Settings, callbacks: Callbacks,
  { useLocal = true, recording, clock = new PlaybackClock() }: {
    useLocal?: boolean; recording?: string; clock?: PlaybackClock
  } = {},
): () => void {
  const rate = speechRate(role, settings.speed)
  let canceled = false
  let cleanup = () => {}
  const pending: (() => void)[] = []
  function notify(run: () => void) {
    if (canceled) return
    if (clock.paused) pending.push(clock.after(0, run))
    else run()
  }
  const events: Callbacks = {
    start: (source) => notify(() => callbacks.start(source)),
    end: () => notify(callbacks.end),
    failure: (source) => notify(() => callbacks.failure(source)),
  }
  const silent = () => {
    if (canceled) return
    cleanup = clock.after(spokenLineMs(text, rate), events.end)
    events.start('silent')
  }
  const useBrowser = () => {
    if (canceled) return
    cleanup = nativeSpeech(text, role, rate, {
      ...events,
      failure: (source) => {
        events.failure(source)
        silent()
      },
    }, clock)
  }
  const useLive = () => {
    if (canceled) return
    if (settings.source !== 'local' || !useLocal) {
      useBrowser()
      return
    }
    cleanup = audioSpeech(text, rate, 'local', settings.localProtocol === 'gradio' ? 25_000 : 4500,
      (signal) => requestLocalAudio(settings, text, role, signal), {
        ...events,
        failure: (source) => {
          events.failure(source)
          useBrowser()
        },
      }, clock)
  }
  if (settings.source === 'silent') silent()
  else if (recording && (settings.source === 'recorded' || settings.source === 'local')) {
    cleanup = audioSpeech(text, rate, 'recorded', 4500, (signal) => fetch(recording, { signal }), {
      ...events,
      failure: (source) => {
        events.failure(source)
        useLive()
      },
    }, clock)
  } else useLive()
  return () => {
    canceled = true
    cleanup()
    pending.forEach((cancel) => cancel())
  }
}
