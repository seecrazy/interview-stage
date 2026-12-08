import { createHash } from 'node:crypto'

export const edgeVoices = {
  interviewer: 'zh-CN-YunxiNeural',
  candidate: 'zh-CN-XiaoxiaoNeural',
}

function hash(parts) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
}

export function recordingEntry(role, text) {
  return {
    id: hash(['gradio-v2', role, text]),
    edgeId: hash(['edge-v1', edgeVoices[role], role, text]),
    role,
    text,
  }
}

export function availableRecordingId({ id, edgeId }, files) {
  if (files.has(edgeId + '.mp3')) return edgeId
  if (files.has(id + '.mp3')) return id
}
