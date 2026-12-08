import { execFile, spawn } from 'node:child_process'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gradioAudio, gradioUrl, localEndpoints } from '../src/local-tts.mjs'
import { availableRecordingId, edgeVoices } from './recording-ids.mjs'

const generated = new URL('../src/data/generated/', import.meta.url)
const output = new URL('../public/audio/', import.meta.url)
const durationIndex = new URL('../src/data/recording-durations.json', import.meta.url)
const run = promisify(execFile)
const useEdge = process.argv.includes('--edge')
const plan = JSON.parse(await readFile(new URL('recording-plan.json', generated), 'utf8'))
const cached = new Set(await readdir(output).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return []
}))
const targets = plan.map((line) => ({
  ...line,
  id: useEdge ? line.edgeId : availableRecordingId(line, cached) ?? line.id,
}))
const pending = targets.filter(({ id }) => !cached.has(id + '.mp3'))
console.log(`Recordings: ${plan.length - pending.length}/${plan.length} available (${pending.length} pending)`)

try {
  if (process.argv.includes('--check')) {
    if (pending.length) throw new Error('Some recordings are missing.')
    const durations = JSON.parse(await readFile(durationIndex, 'utf8'))
    if (!targets.every(({ id }) => Number.isFinite(durations[id]) && durations[id] > 0)) {
      throw new Error('Some recordings have no measured duration. Run npm run record:audio.')
    }
    console.log('Measured duration coverage is complete.')
  } else {
    if (pending.length) await recordAll()
    await measureRecordings()
  }
} catch (error) {
  console.error(error.cause?.message ?? error.message)
  process.exitCode = 1
}

async function measureRecordings() {
  const files = new Set(await readdir(output))
  const ids = plan.flatMap(({ id, edgeId }) => [id, edgeId].filter((clip) => files.has(clip + '.mp3')))
  const entries = Array(ids.length)
  let next = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < ids.length) {
      const index = next++
      const id = ids[index]
      entries[index] = [id, await mp3Duration(new URL(id + '.mp3', output))]
    }
  }))
  const temporary = new URL(`recording-durations.${process.pid}.json`, generated)
  try {
    await writeFile(temporary, JSON.stringify(Object.fromEntries(entries), null, 2) + '\n')
    await rename(temporary, durationIndex)
  } finally {
    await rm(temporary, { force: true })
  }
  console.log(`Measured ${entries.length} MP3 durations.`)
}

async function mp3Duration(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_name', '-of', 'json', fileURLToPath(file),
  ])
  const audio = JSON.parse(stdout)
  const ms = Math.round(Number(audio.format.duration) * 1000)
  if (!audio.streams.some((track) => track.codec_name === 'mp3') || !Number.isFinite(ms) || ms <= 0) {
    throw new Error(`Invalid MP3 recording: ${file.pathname}`)
  }
  return ms
}

async function recordAll() {
  const jobs = Number(process.env.INTERVIEW_TTS_JOBS || (useEdge ? 1 : 2))
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) {
    throw new Error('INTERVIEW_TTS_JOBS must be an integer from 1 to 4.')
  }
  const render = useEdge ? await prepareEdge() : await prepareGradio()
  await mkdir(output, { recursive: true })

  let index = 0
  let done = plan.length - pending.length
  let stopped = false
  const failures = []
  await Promise.all(Array.from({ length: Math.min(jobs, pending.length) }, async () => {
    while (!stopped && index < pending.length) {
      const line = pending[index++]
      try {
        await recordLine(line, render)
        console.log(`[${++done}/${plan.length}] ${line.role} ${line.id}`)
      } catch (error) {
        failures.push(`${line.id}: ${error.cause?.code ?? error.message}`)
        stopped = true
      }
    }
  }))
  if (failures.length) {
    throw new Error(`Stopped with ${done}/${plan.length} clips. Rerun to resume.\n${failures.join('\n')}`)
  }
}

async function prepareEdge() {
  const { stdout } = await run('edge-tts', ['--version'], { timeout: 10_000 }).catch((error) => {
    if (error.code === 'ENOENT') throw new Error('Install the edge-tts command and add it to PATH.')
    throw error
  })
  console.log(`Using ${stdout.trim() || 'edge-tts'}`)
  return async ({ role, text }, destination) => {
    const input = new URL(destination.href + '.txt')
    try {
      await writeFile(input, text)
      await run('edge-tts', [
        '--voice', edgeVoices[role], '--file', fileURLToPath(input), '--write-media', fileURLToPath(destination),
      ], { timeout: 90_000 }).catch((error) => {
        if (error.killed) throw new Error('Edge TTS timed out.')
        const detail = error.stderr?.trim().split('\n').at(-1)
        throw new Error(detail || error.message)
      })
    } finally {
      await rm(input, { force: true })
    }
  }
}

async function prepareGradio() {
  const address = process.env.INTERVIEW_TTS_ENDPOINT || localEndpoints.gradio
  const info = gradioUrl(address)
  info.pathname = info.pathname.replace(/\/call\/[^/]+$/, '/info')
  console.log(`Checking TTS server at ${info.origin}`)
  const response = await fetch(info, { signal: AbortSignal.timeout(6000) }).catch((error) => {
    throw new Error(`Cannot reach the TTS server at ${info.origin}: ${error.cause?.code ?? error.message}`)
  })
  if (!response.ok) throw new Error(`Gradio info returned HTTP ${response.status}.`)
  return async ({ text, role }, destination) => {
    const response = await gradioAudio(address, text, role, AbortSignal.timeout(180_000))
    if (!response.ok) throw new Error(`Audio download returned HTTP ${response.status}.`)
    const audio = Buffer.from(await response.arrayBuffer())
    if (!audio.length) throw new Error('Empty audio response.')
    await encodeMp3(audio, fileURLToPath(destination))
  }
}

async function recordLine(line, render) {
  const temporary = new URL(`${line.id}.${process.pid}.mp3`, generated)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await render(line, temporary)
      await mp3Duration(temporary)
      await rename(temporary, new URL(line.id + '.mp3', output))
      return
    } catch (error) {
      if (attempt === 1) throw error
    } finally {
      await rm(temporary, { force: true })
    }
    await delay(1500)
  }
}

async function encodeMp3(input, path) {
  return new Promise((resolve, reject) => {
    const encoder = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', 'pipe:0',
      '-map_metadata', '-1', '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', path,
    ], { stdio: ['pipe', 'ignore', 'pipe'] })
    let errors = ''
    encoder.stderr.setEncoding('utf8')
    encoder.stderr.on('data', (chunk) => { errors += chunk })
    encoder.once('error', reject)
    encoder.once('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(errors.trim() || `ffmpeg exited with code ${code}`))
    })
    encoder.stdin.on('error', reject)
    encoder.stdin.end(input)
  })
}
