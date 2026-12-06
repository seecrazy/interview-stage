import type { Role } from './data'
import { readLocal, writeLocal } from './storage'

export type Source = 'browser' | 'local' | 'silent'
export type Settings = {
  source: Source
  endpoint: string
  method: 'POST' | 'GET'
  textField: string
  extra: string
  speed: number
  readAnswer: boolean
}
export const defaultSettings: Settings = {
  source: 'browser', endpoint: 'http://192.168.1.68:50001/tts', method: 'POST',
  textField: 'text', extra: '', speed: 1, readAnswer: false,
}
const key = 'interview-stage.audio.v1'

export function readSettings(): Settings {
  return { ...defaultSettings, ...readLocal<Partial<Settings>>(key, {}) }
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

const styles = {
  interviewer: { pitch: 0.86, rate: 1.13 },
  candidate: { pitch: 1.04, rate: 0.95 },
}
const chineseVoices = () => speechSynthesis.getVoices().filter((v) => v.localService && /^zh(?:[-_]|$)/i.test(v.lang))

function chooseVoice(role: Role): SpeechSynthesisVoice | undefined {
  const chinese = chineseVoices().sort((a, b) => Number(/^zh[-_]cn$/i.test(b.lang)) - Number(/^zh[-_]cn$/i.test(a.lang)))
  return role === 'candidate' ? chinese.find((voice) => voice.voiceURI !== chinese[0]?.voiceURI) ?? chinese[0] : chinese[0]
}

function estimatedMs(text: string, rate: number) {
  return Math.round(Array.from(text).length / (12 * rate) * 1000)
}

function watchdogMs(text: string, rate: number) {
  return Math.max(4000, estimatedMs(text, rate) + 10_000)
}

type Callbacks = {
  start: (source: Source) => void
  end: () => void
  failure: (source: 'local' | 'browser') => void
}

function nativeSpeech(text: string, role: Role, rate: number, callbacks: Callbacks): () => void {
  let disposed = false
  let utterance: SpeechSynthesisUtterance | undefined
  let watchdog = 0
  let keepAlive = 0
  let voiceWait = 0
  let startWatchdog = 0

  const dispose = () => {
    if (disposed) return
    disposed = true
    window.clearTimeout(watchdog)
    window.clearTimeout(voiceWait)
    window.clearTimeout(startWatchdog)
    window.clearInterval(keepAlive)
    if (hasNativeSpeech()) speechSynthesis.removeEventListener('voiceschanged', voicesChanged)
    if (!utterance) return
    utterance.onstart = utterance.onend = utterance.onerror = null
    speechSynthesis.cancel()
    utterance = undefined
  }
  const finish = (callback: () => void) => {
    if (disposed) return
    dispose()
    callback()
  }
  const fail = () => finish(() => callbacks.failure('browser'))
  const speak = (voice: SpeechSynthesisVoice) => {
    if (disposed || utterance) return
    window.clearTimeout(voiceWait)
    speechSynthesis.removeEventListener('voiceschanged', voicesChanged)
    try {
      utterance = new SpeechSynthesisUtterance(text)
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.pitch = styles[role].pitch
      utterance.rate = rate
      utterance.onstart = () => {
        if (disposed) return
        window.clearTimeout(startWatchdog)
        callbacks.start('browser')
      }
      utterance.onend = () => finish(callbacks.end)
      utterance.onerror = fail
      keepAlive = window.setInterval(() => {
        if (speechSynthesis.speaking && !speechSynthesis.paused) {
          speechSynthesis.pause()
          speechSynthesis.resume()
        }
      }, 12_000)
      watchdog = window.setTimeout(() => finish(callbacks.end), watchdogMs(text, rate))
      startWatchdog = window.setTimeout(fail, 2300)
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
    voiceWait = window.setTimeout(fail, 0)
    return dispose
  }
  const voice = chooseVoice(role)
  if (voice) speak(voice)
  else {
    speechSynthesis.addEventListener('voiceschanged', voicesChanged)
    voiceWait = window.setTimeout(fail, 500)
  }
  return dispose
}

export function localRequest(settings: Settings, text: string) {
  const url = new URL(settings.endpoint)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('请使用无账号信息的 HTTP 或 HTTPS 地址')
  }
  const field = settings.textField.trim()
  if (!field) throw new Error('文本字段不能为空')
  const extra = settings.extra.trim() ? JSON.parse(settings.extra) : {}
  if (extra === null || Array.isArray(extra) || typeof extra !== 'object') {
    throw new Error('附加参数必须是 JSON 对象')
  }
  const payload = { ...extra, [field]: text }
  const options: RequestInit & { targetAddressSpace?: 'loopback' | 'local' } = {
    method: settings.method, credentials: 'omit', redirect: 'error',
  }
  if (/^(localhost|127\.|\[::1\])/.test(url.hostname)) options.targetAddressSpace = 'loopback'
  else if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)|\.local$/.test(url.hostname)) {
    options.targetAddressSpace = 'local'
  }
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

function localSpeech(text: string, settings: Settings, rate: number, callbacks: Callbacks): () => void {
  const controller = new AbortController()
  const audio = new Audio()
  let objectUrl: string | undefined
  let disposed = false
  let timer = window.setTimeout(fail, 4500)
  function dispose() {
    if (disposed) return
    disposed = true
    window.clearTimeout(timer)
    controller.abort()
    audio.onended = audio.onerror = audio.onplaying = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
  function fail() {
    if (disposed) return
    dispose()
    callbacks.failure('local')
  }
  async function play() {
    try {
      const { url, options } = localRequest(settings, text)
      const response = await fetch(url, { ...options, signal: controller.signal })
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
        if (disposed) return
        window.clearTimeout(timer)
        const duration = Number.isFinite(audio.duration) ? audio.duration * 1000 / rate : 0
        timer = window.setTimeout(() => {
          if (disposed) return
          dispose()
          callbacks.end()
        }, Math.max(watchdogMs(text, rate), duration + 3000))
        callbacks.start('local')
      }
      audio.onended = () => {
        if (disposed) return
        dispose()
        callbacks.end()
      }
      audio.onerror = fail
      await audio.play()
    } catch {
      fail()
    }
  }
  void play()
  return dispose
}

export function playLine(
  text: string, role: Role, settings: Settings, callbacks: Callbacks, useLocal = true,
): () => void {
  const rate = Math.min(2, Math.max(0.5, styles[role].rate * settings.speed))
  let canceled = false
  let cleanup = () => {}
  const silent = () => {
    if (canceled) return
    const timer = window.setTimeout(callbacks.end, Math.max(650, estimatedMs(text, rate)))
    cleanup = () => window.clearTimeout(timer)
    callbacks.start('silent')
  }
  const useBrowser = () => {
    if (canceled) return
    cleanup = nativeSpeech(text, role, rate, {
      ...callbacks,
      failure: (source) => {
        callbacks.failure(source)
        silent()
      },
    })
  }
  if (settings.source === 'silent') silent()
  else if (settings.source === 'local' && useLocal) {
    cleanup = localSpeech(text, settings, rate, {
      ...callbacks,
      failure: (source) => {
        callbacks.failure(source)
        useBrowser()
      },
    })
  } else useBrowser()
  return () => {
    canceled = true
    cleanup()
  }
}
