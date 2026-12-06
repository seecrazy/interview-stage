import { recordingUrl } from './data'
import { recordingSample } from './data/dialogue.mjs'
import { useEffect, useRef, useState } from 'react'
import { localEndpoints, playLine, unlockSpeech, validateLocalSettings, type Settings, type Source } from './speech'

export const sourceLabels: Record<Source, string> = { recorded: '预合成语音', browser: '浏览器语音', local: '本地 TTS', silent: '静音字幕' }

export function AudioSettings({
  settings, onSave, onClose,
}: {
  settings: Settings
  onSave: (settings: Settings) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancelTest = useRef<() => void>(() => {})
  const [draft, setDraft] = useState(settings)
  const [notice, setNotice] = useState('')
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      cancelTest.current()
      element?.close()
    }
  }, [])

  function change<K extends keyof Settings>(name: K, value: Settings[K]) {
    cancelTest.current()
    setDraft((previous) => {
      const next = { ...previous, [name]: value }
      if (name === 'localProtocol' && previous.endpoint === localEndpoints[previous.localProtocol]) {
        next.endpoint = localEndpoints[next.localProtocol]
      }
      return next
    })
    setTesting(false)
    setNotice('')
  }

  function validate() {
    try {
      if (draft.source === 'local') validateLocalSettings(draft)
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '请检查本地 TTS 设置')
      return false
    }
  }

  function test() {
    if (!validate()) return
    unlockSpeech(draft)
    setTesting(true)
    setNotice('正在准备试听…')
    const text = draft.source === 'recorded' ? recordingSample : '语音测试。欢迎来到面试现场。'
    cancelTest.current = playLine(text, 'interviewer', draft, {
      start: (source) => setNotice(source === draft.source
        ? `正在使用${sourceLabels[source]}` : `所选音源不可用，已切换到${sourceLabels[source]}`),
      failure: (source) => setNotice(`${sourceLabels[source]}不可用，正在降级…`),
      end: () => setTesting(false),
    }, { recording: draft.source === 'recorded' ? recordingUrl('interviewer', text) : undefined })
  }

  return (
    <dialog ref={dialog} className="modal" onCancel={onClose} aria-labelledby="speech-title">
      <form onSubmit={(event) => {
        event.preventDefault()
        if (validate()) onSave(draft)
      }}>
        <div className="modal-header">
          <h2 id="speech-title">语音设置</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭语音设置">×</button>
        </div>
        <div className="field">
          <label htmlFor="speech-source">音源</label>
          <select id="speech-source" value={draft.source} onChange={(e) => change('source', e.target.value as Source)}>
            {Object.entries(sourceLabels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </div>
        {draft.source === 'local' && (
          <>
            <div className="field">
              <label htmlFor="local-protocol">本地接口类型</label>
              <select id="local-protocol" value={draft.localProtocol}
                onChange={(e) => change('localProtocol', e.target.value as Settings['localProtocol'])}>
                <option value="gradio">Gradio 语音合成</option>
                <option value="audio">直接返回音频</option>
              </select>
            </div>
            <label className="field">TTS 请求地址
              <input required type="url" value={draft.endpoint} onChange={(e) => change('endpoint', e.target.value)} />
            </label>
            {draft.localProtocol === 'audio' && (
              <>
                <div className="settings-columns">
                  <label className="field">请求方式
                    <select value={draft.method} onChange={(e) => change('method', e.target.value as Settings['method'])}>
                      <option>POST</option><option>GET</option>
                    </select>
                  </label>
                  <label className="field">文本字段
                    <input required value={draft.textField} onChange={(e) => change('textField', e.target.value)} />
                  </label>
                </div>
                <label className="field">附加参数（可选 JSON）
                  <textarea rows={2} value={draft.extra} onChange={(e) => change('extra', e.target.value)} placeholder={'{"voice":"…"}'} />
                </label>
              </>
            )}
            <p className="hint">使用时，朗读文本会发送到此地址。服务需允许当前站点跨域访问。</p>
          </>
        )}
        <label className="checkbox"><input type="checkbox" checked={draft.readAnswer} onChange={(e) => change('readAnswer', e.target.checked)} />朗读我的回答</label>
        <p className="hint audio-notice" role="status">{notice}</p>
        <div className="modal-actions">
          <button className="button outline" type="button" disabled={testing} onClick={test}>试听</button>
          <button className="button primary" type="submit">保存设置</button>
        </div>
      </form>
    </dialog>
  )
}
