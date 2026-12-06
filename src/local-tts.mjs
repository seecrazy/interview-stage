const localOrigin = 'http://192.168.1.68:50001'
export const localEndpoints = {
  gradio: localOrigin + '/gradio_api/call/generate_audio',
  audio: localOrigin + '/tts',
}

/** @param {string} endpoint */
export function localUrl(endpoint) {
  const url = new URL(endpoint)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('请使用无账号信息的 HTTP 或 HTTPS 地址')
  }
  return url
}

/** @param {URL} url @param {'POST' | 'GET'} method */
export function localFetchOptions(url, method) {
  /** @type {RequestInit & { targetAddressSpace?: 'loopback' | 'local' }} */
  const options = {
    method, credentials: 'omit', redirect: 'error',
  }
  if (/^(localhost|127\.|\[::1\])/.test(url.hostname)) options.targetAddressSpace = 'loopback'
  else if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)|\.local$/.test(url.hostname)) {
    options.targetAddressSpace = 'local'
  }
  return options
}

/** @param {string} endpoint */
export function gradioUrl(endpoint) {
  const url = localUrl(endpoint)
  url.pathname = url.pathname.replace(/\/$/, '')
  if (!/\/gradio_api\/call\/[a-z0-9_-]+$/i.test(url.pathname)) {
    throw new Error('请输入 Gradio 合成接口地址，例如 /gradio_api/call/generate_audio')
  }
  return url
}

/** @param {string} events */
function gradioAudioPath(events) {
  for (const event of events.split(/\r?\n\r?\n/)) {
    const lines = event.split(/\r?\n/)
    if (lines.includes('event: error')) throw new Error('Gradio synthesis failed')
    if (!lines.includes('event: complete')) continue
    const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
    const result = JSON.parse(data)
    const path = result?.[0]?.path
    if (typeof path === 'string' && path.length) return path
    break
  }
  throw new Error('Gradio did not return an audio file')
}

/** @param {string} address @param {string} text @param {'interviewer' | 'candidate'} role @param {AbortSignal} signal */
export async function gradioAudio(address, text, role, signal) {
  const endpoint = gradioUrl(address)
  const submit = await fetch(endpoint, {
    ...localFetchOptions(endpoint, 'POST'),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [text, '预训练音色', role === 'interviewer' ? '中文男' : '中文女', '', null, null, '', 0, false, 1] }),
    signal,
  })
  if (!submit.ok) throw new Error('Gradio rejected the synthesis request')
  const { event_id: id } = await submit.json()
  if (typeof id !== 'string' || !/^[a-z0-9_-]+$/i.test(id)) throw new Error('Invalid Gradio event ID')
  const eventUrl = new URL(endpoint)
  eventUrl.pathname += '/' + id
  const events = await fetch(eventUrl, { ...localFetchOptions(eventUrl, 'GET'), signal })
  if (!events.ok) throw new Error('Gradio event request failed')
  const path = gradioAudioPath(await events.text())
  const audioUrl = new URL(endpoint)
  // Request the file under the same mount as the working API. Gradio may
  // advertise a reverse-proxy URL that cannot be used from the direct network.
  audioUrl.pathname = endpoint.pathname.replace(/\/call\/[^/]+$/, '/file=') + encodeURIComponent(path)
  return fetch(audioUrl, { ...localFetchOptions(audioUrl, 'GET'), signal })
}
