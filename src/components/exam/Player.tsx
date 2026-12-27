import { useEffect, useState, type RefObject } from 'react'
import { Select } from '../ui.tsx'

type Props = {
  audio: RefObject<HTMLAudioElement | null>
  src: string | null
  /** Exam rules: starts by itself, no controls except the volume. */
  strict: boolean
  start: number
  label: string
  onTime?: (seconds: number) => void
  onEnd?: () => void
  onSkip?: () => void
}

/** One audio element for all sections: Safari only lets an element play on after the learner has started that same element. */
export function Player({ audio, src, strict, start, label, onTime, onEnd, onSkip }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>()
  const [stopped, setStopped] = useState(false)
  const [volume, setVolume] = useState(1)
  const [speed, setSpeed] = useState('1')
  const failed = !src || failedSrc === src
  const play = () => audio.current!.play().catch(() => setStopped(true))
  function begin() {
    const el = audio.current!
    el.currentTime = start
    el.playbackRate = Number(speed)
    if (strict) play()
  }
  // A cached file can be ready before React has mounted the element, and then its event is lost.
  useEffect(() => { if (audio.current!.readyState >= HTMLMediaElement.HAVE_METADATA) begin() }, [src])

  return (
    <div className="ex-player">
      <audio
        ref={audio} src={src ?? undefined} preload="auto" controls={!strict && !failed} aria-label={label}
        onLoadedMetadata={begin}
        onPlaying={() => setStopped(false)} onPause={(e) => { if (!e.currentTarget.ended) setStopped(true) }}
        onTimeUpdate={(e) => onTime?.(Math.floor(e.currentTarget.currentTime))} onEnded={onEnd} onError={() => setFailedSrc(src)}
      />
      {failed ? (
        <div className="ex-alert" role="alert">
          <p>Không tải được audio {label}.</p>
          <button type="button" className="btn" onClick={() => { setFailedSrc(undefined); audio.current?.load() }}>Tải lại</button>
          {onSkip && <button type="button" className="link" onClick={onSkip}>Bỏ qua audio phần này</button>}
        </div>
      ) : strict ? (
        <>
          {stopped
            ? <div className="ex-alert" role="alert"><p>Audio đang dừng. Đồng hồ cũng dừng theo.</p><button type="button" className="btn primary" onClick={play}>Nghe tiếp</button></div>
            : <p role="status">Đang phát {label}. Audio chỉ phát một lần.</p>}
          <label className="ex-volume">Âm lượng <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => { setVolume(Number(e.target.value)); audio.current!.volume = Number(e.target.value) }} /></label>
        </>
      ) : (
        <Select label="Tốc độ" value={speed} onChange={(v) => { setSpeed(v); audio.current!.playbackRate = Number(v) }} options={['0.75', '0.9', '1', '1.25', '1.5'].map((s) => [s, `${s.replace('.', ',')}x`] as const)} />
      )}
    </div>
  )
}
