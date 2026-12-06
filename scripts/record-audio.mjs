import { execFile, spawn } from 'node:child_process'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gradioAudio, gradioUrl, localEndpoints } from '../src/local-tts.mjs'

const generated = new URL('../src/data/generated/', import.meta.url)
const output = new URL('../public/audio/', import.meta.url)
const durationIndex = new URL('../src/data/recording-durations.json', import.meta.url)
const probe = promisify(execFile)
const plan = JSON.parse(await readFile(new URL('recording-plan.json', generated), 'utf8'))
const cached = new Set(await readdir(output).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return []
}))
const pending = plan.filter(({ id }) => !cached.has(id + '.mp3'))
console.log(`Recordings: ${plan.length - pending.length}/${plan.length} available (${pending.length} pending)`)

try {
  if (process.argv.includes('--check')) {
    if (pending.length) throw new Error('Some recordings are missing.')
    const durations = JSON.parse(await readFile(durationIndex, 'utf8'))
    if (!plan.every(({ id }) => Number.isFinite(durations[id]) && durations[id] > 0)) {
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
  const entries = Array(plan.length)
  let next = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < plan.length) {
      const index = next++
      const { id } = plan[index]
      const path = fileURLToPath(new URL(id + '.mp3', output))
      const { stdout } = await probe('ffprobe', [
        '-v', 'error', '-show_entries', 'format=duration:stream=codec_name', '-of', 'json', path,
      ])
      const audio = JSON.parse(stdout)
      const ms = Math.round(Number(audio.format.duration) * 1000)
      if (!audio.streams.some((track) => track.codec_name === 'mp3') || !Number.isFinite(ms) || ms <= 0) {
        throw new Error(`Invalid MP3 recording: ${id}`)
      }
      entries[index] = [id, ms]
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

async function recordAll() {
  const address = process.env.INTERVIEW_TTS_ENDPOINT || localEndpoints.gradio
  const jobs = Number(process.env.INTERVIEW_TTS_JOBS || 2)
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) {
    throw new Error('INTERVIEW_TTS_JOBS must be an integer from 1 to 4.')
  }
  const info = gradioUrl(address)
  info.pathname = info.pathname.replace(/\/call\/[^/]+$/, '/info')
  console.log(`Checking TTS server at ${info.origin}`)
  const response = await fetch(info, { signal: AbortSignal.timeout(6000) }).catch((error) => {
    throw new Error(`Cannot reach the TTS server at ${info.origin}: ${error.cause?.code ?? error.message}`)
  })
  if (!response.ok) throw new Error(`Gradio info returned HTTP ${response.status}.`)
  await mkdir(output, { recursive: true })

  let index = 0
  let done = plan.length - pending.length
  let stopped = false
  const failures = []
  await Promise.all(Array.from({ length: Math.min(jobs, pending.length) }, async () => {
    while (!stopped && index < pending.length) {
      const line = pending[index++]
      try {
        await recordLine(address, line)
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

async function recordLine(address, { id, role, text }) {
  let audio
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await gradioAudio(address, text, role, AbortSignal.timeout(120_000))
      if (!response.ok) throw new Error(`Audio download returned HTTP ${response.status}.`)
      audio = Buffer.from(await response.arrayBuffer())
      if (!audio.length) throw new Error('Empty audio response.')
      break
    } catch (error) {
      if (attempt === 1) throw error
      await delay(1500)
    }
  }
  const temporary = new URL(`${id}.${process.pid}.mp3`, generated)
  try {
    await encodeMp3(audio, fileURLToPath(temporary))
    await rename(temporary, new URL(id + '.mp3', output))
  } finally {
    await rm(temporary, { force: true })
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
