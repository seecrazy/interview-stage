import { useEffect, useId, useState, type CSSProperties } from 'react'
import type { readingDemos } from './data/reading-demos.mjs'

type Steps = (typeof readingDemos)[string]

export function TechnicalAnimation({ steps, title = '技术演示', preview = false }: {
  steps: Steps
  title?: string
  preview?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const captionId = useId()
  const last = steps.length - 1
  const [, , explanation] = steps[index]

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === last) setPlaying(false)
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [playing, index, last])

  function selectStep(step: number) {
    setPlaying(false)
    setIndex(step)
  }

  function togglePlayback() {
    if (!playing && index === last) setIndex(0)
    setPlaying(!playing)
  }

  return (
    <figure className={`tech-demo${preview ? ' tech-demo-preview' : ''}`} aria-labelledby={captionId}>
      <figcaption id={captionId}>{title}</figcaption>
      <ol className="demo-steps" style={{ '--step-position': `${(index + 0.5) / steps.length * 100}%` } as CSSProperties}>
        {steps.map(([label, value], step) => (
          <li key={label}>
            <button type="button" aria-current={index === step ? 'step' : undefined} onClick={() => selectStep(step)}>
              <span className="demo-node">{step + 1}</span>
              <span className="demo-step-copy"><strong>{label}</strong><span>{value}</span></span>
            </button>
          </li>
        ))}
      </ol>
      <div className="demo-detail" aria-live="polite">
        <p key={index}>{explanation}</p>
      </div>
      <div className="demo-controls">
        <button type="button" className="demo-play" onClick={togglePlayback}>
          <span aria-hidden="true">{playing ? 'Ⅱ' : index === last ? '↻' : '▶'}</span>
          {playing ? '暂停' : index === last ? '重播演示' : index === 0 ? '播放演示' : '继续播放'}
        </button>
        <button type="button" onClick={() => selectStep(index - 1)} disabled={index === 0}>上一步</button>
        <button type="button" onClick={() => selectStep(index + 1)} disabled={index === last}>下一步</button>
      </div>
      <ol className="demo-print-steps">
        {steps.map(([label, value, detail]) => <li key={label}><strong>{label} · {value}</strong><p>{detail}</p></li>)}
      </ol>
    </figure>
  )
}
