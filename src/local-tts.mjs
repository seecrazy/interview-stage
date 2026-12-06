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
function gradioAudioPaths(events) {
  const paths = []
  for (const event of events.split(/\r?\n\r?\n/)) {
    const lines = event.split(/\r?\n/)
    if (lines.includes('event: error')) throw new Error('Gradio synthesis failed')
    const completed = lines.includes('event: complete')
    if (!completed && !lines.includes('event: generating')) continue
    const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
    const result = JSON.parse(data)
    const path = result?.[0]?.path
    if (typeof path === 'string' && path.length && (!completed || path !== paths.at(-1))) paths.push(path)
    if (completed && paths.length) return paths
  }
  throw new Error('Gradio did not complete an audio file')
}

const wavTag = new TextDecoder('ascii')

/** @param {ArrayBuffer} buffer */
function wavParts(buffer) {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const tag = (/** @type {number} */ offset) => wavTag.decode(bytes.subarray(offset, offset + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Expected a WAV segment')
  let format
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const length = view.getUint32(offset + 4, true)
    const start = offset + 8
    if (start + length > bytes.length) throw new Error('Incomplete WAV segment')
    if (tag(offset) === 'fmt ') format = bytes.subarray(start, start + length)
    if (tag(offset) === 'data' && format) return { format, data: bytes.subarray(start, start + length) }
    offset = start + length + length % 2
  }
  throw new Error('Missing WAV format or data')
}

/** @param {ArrayBuffer[]} buffers */
function joinWav(buffers) {
  const segments = buffers.map(wavParts)
  const { format } = segments[0]
  if (segments.some((segment) =>
    segment.format.length !== format.length || segment.format.some((byte, index) => byte !== format[index]))) {
    throw new Error('Gradio returned different WAV formats')
  }
  const dataLength = segments.reduce((length, { data }) => length + data.length, 0)
  const dataOffset = 28 + format.length + format.length % 2
  const bytes = new Uint8Array(dataOffset + dataLength + dataLength % 2)
  const view = new DataView(bytes.buffer)
  const encoder = new TextEncoder()
  bytes.set(encoder.encode('RIFF'))
  view.setUint32(4, bytes.length - 8, true)
  bytes.set(encoder.encode('WAVEfmt '), 8)
  view.setUint32(16, format.length, true)
  bytes.set(format, 20)
  bytes.set(encoder.encode('data'), dataOffset - 8)
  view.setUint32(dataOffset - 4, dataLength, true)
  let offset = dataOffset
  for (const { data } of segments) {
    bytes.set(data, offset)
    offset += data.length
  }
  return bytes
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
  const paths = gradioAudioPaths(await events.text())
  const audioPath = endpoint.pathname.replace(/\/call\/[^/]+$/, '/file=')
  // Use the same mount as the working API rather than Gradio's advertised proxy URL.
  const download = (/** @type {string} */ path) => {
    const audioUrl = new URL(endpoint)
    audioUrl.pathname = audioPath + encodeURIComponent(path)
    return fetch(audioUrl, { ...localFetchOptions(audioUrl, 'GET'), signal })
  }
  if (paths.length === 1) return download(paths[0])
  const buffers = await Promise.all(paths.map(async (path) => {
    const response = await download(path)
    if (!response.ok) throw new Error('Could not download a Gradio audio segment')
    return response.arrayBuffer()
  }))
  return new Response(joinWav(buffers), { headers: { 'Content-Type': 'audio/wav' } })
}
