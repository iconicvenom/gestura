import { useEffect, useRef, useState } from 'react'

const MAX_RETRIES = 4
const REF_WAIT_MS = 5000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForRefs(videoRef, canvasRef) {
  const deadline = Date.now() + REF_WAIT_MS
  while (Date.now() < deadline) {
    if (videoRef.current && canvasRef.current) return true
    await sleep(50)
  }
  return false
}

function classifyCameraError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'permission_denied'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'no_camera'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'camera_busy'
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'retry'
  }
  if (name === 'AbortError') {
    return 'retry'
  }
  return 'retry'
}

async function getVideoStream() {
  const attempts = [
    { video: { facingMode: 'user' } },
    { video: true },
  ]

  let lastError = null
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints)
    } catch (err) {
      lastError = err
      const kind = classifyCameraError(err)
      if (kind === 'permission_denied' || kind === 'no_camera') {
        throw err
      }
    }
  }
  throw lastError ?? new Error('Could not open camera')
}

export function useCamera() {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const captureSizeRef = useRef({ width: 0, height: 0 })
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState(null)
  const [captureSize, setCaptureSize] = useState({ width: 0, height: 0 })
  const rafRef = useRef(null)
  const streamRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    const stopStream = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('no_camera')
        return
      }

      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        if (cancelled) return

        try {
          const refsReady = await waitForRefs(videoRef, canvasRef)
          if (!refsReady) {
            await sleep(200 * (attempt + 1))
            continue
          }

          const stream = await getVideoStream()
          if (cancelled) {
            stream.getTracks().forEach((track) => track.stop())
            return
          }

          stopStream()
          streamRef.current = stream

          const video = videoRef.current
          const canvas = canvasRef.current

          video.srcObject = stream
          video.setAttribute('playsinline', 'true')
          video.muted = true

          try {
            await video.play()
          } catch (playErr) {
            if (cancelled || playErr?.name === 'AbortError') return
            throw playErr
          }

          const ctx = canvas.getContext('2d')

          const syncCaptureSize = () => {
            const w = video.videoWidth
            const h = video.videoHeight
            if (!w || !h) return false

            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w
              canvas.height = h
            }

            if (
              captureSizeRef.current.width !== w ||
              captureSizeRef.current.height !== h
            ) {
              captureSizeRef.current = { width: w, height: h }
              setCaptureSize({ width: w, height: h })
            }
            return true
          }

          const draw = () => {
            if (cancelled) return
            if (video.readyState >= video.HAVE_ENOUGH_DATA && syncCaptureSize()) {
              const w = canvas.width
              const h = canvas.height
              ctx.save()
              ctx.translate(w, 0)
              ctx.scale(-1, 1)
              ctx.drawImage(video, 0, 0, w, h)
              ctx.restore()
            }
            rafRef.current = requestAnimationFrame(draw)
          }

          draw()
          setError(null)
          setIsReady(true)
          return
        } catch (err) {
          if (cancelled) return

          const kind = classifyCameraError(err)
          if (kind === 'permission_denied') {
            setError('permission_denied')
            return
          }
          if (kind === 'no_camera') {
            setError('no_camera')
            return
          }
          if (kind === 'camera_busy') {
            setError('camera_busy')
            return
          }

          await sleep(300 * (attempt + 1))
        }
      }

      if (!cancelled) {
        setError('no_camera')
      }
    }

    startCamera()

    return () => {
      cancelled = true
      stopStream()
      setIsReady(false)
    }
  }, [])

  return { videoRef, canvasRef, isReady, error, captureSize, captureSizeRef }
}
