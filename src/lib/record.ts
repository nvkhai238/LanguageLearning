import { useEffect, useRef } from 'react'

/** Records answers from the microphone. The sound stays in this tab and is dropped when the page is left. */
export function useRecorder() {
  const stream = useRef<MediaStream>(null)
  const recorder = useRef<MediaRecorder>(null)
  const urls = useRef<string[]>([])
  const mounted = useRef(true)

  function close() {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; close(); urls.current.forEach((url) => URL.revokeObjectURL(url)); urls.current = [] }
  }, [])

  return {
    /** Asks for the microphone once; false when it cannot be used. */
    async open(): Promise<boolean> {
      try {
        const opened = await navigator.mediaDevices.getUserMedia({ audio: true })
        close()
        stream.current = opened
        if (!mounted.current) close()
        return true
      } catch { return false }
    },
    start() {
      if (!stream.current) return
      recorder.current = new MediaRecorder(stream.current)
      recorder.current.start()
    },
    /** Ends the recording and returns its address, or '' when nothing was recorded. */
    stop: () => new Promise<string>((done) => {
      const rec = recorder.current
      recorder.current = null
      if (rec?.state !== 'recording') return done('')
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        if (!mounted.current) return done('')
        const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }))
        urls.current.push(url)
        done(url)
      }
      rec.stop()
    }),
    /** Turns the microphone off. */
    close,
  }
}
