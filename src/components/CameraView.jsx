import { useEffect, useRef, useState } from 'react'
import { HAND_CONNECTIONS } from '../hooks/useLandmarks'
import LiveSignOverlay from './LiveSignOverlay'

function fitDisplaySize(containerW, containerH, mediaW, mediaH) {
  if (!containerW || !containerH || !mediaW || !mediaH) {
    return { width: 0, height: 0 }
  }
  const scale = Math.min(containerW / mediaW, containerH / mediaH)
  return {
    width: Math.round(mediaW * scale),
    height: Math.round(mediaH * scale),
  }
}

export default function CameraView({
  videoRef,
  canvasRef,
  frameDataRef,
  handsDetected,
  captureSize,
  livePrediction,
  modelReady,
}) {
  const containerRef = useRef(null)
  const feedRef = useRef(null)
  const overlayRef = useRef(null)
  const [showNoHands, setShowNoHands] = useState(false)
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 })
  const noHandsTimerRef = useRef(null)
  const overlaySizeRef = useRef({ width: 0, height: 0 })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const updateDisplaySize = () => {
      const rect = container.getBoundingClientRect()
      const mediaW = captureSize.width || 4
      const mediaH = captureSize.height || 3
      setDisplaySize(fitDisplaySize(rect.width, rect.height, mediaW, mediaH))
    }

    const observer = new ResizeObserver(updateDisplaySize)
    observer.observe(container)
    updateDisplaySize()

    return () => observer.disconnect()
  }, [captureSize.width, captureSize.height])

  useEffect(() => {
    if (handsDetected) {
      setShowNoHands(false)
      if (noHandsTimerRef.current) {
        clearTimeout(noHandsTimerRef.current)
        noHandsTimerRef.current = null
      }
    } else if (!noHandsTimerRef.current) {
      noHandsTimerRef.current = setTimeout(() => setShowNoHands(true), 2000)
    }

    return () => {
      if (noHandsTimerRef.current) clearTimeout(noHandsTimerRef.current)
    }
  }, [handsDetected])

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return

    const ctx = overlay.getContext('2d')
    let rafId

    const syncOverlaySize = () => {
      const rect = overlay.getBoundingClientRect()
      const w = Math.round(rect.width)
      const h = Math.round(rect.height)
      if (w !== overlaySizeRef.current.width || h !== overlaySizeRef.current.height) {
        overlaySizeRef.current = { width: w, height: h }
        overlay.width = w
        overlay.height = h
      }
    }

    const draw = () => {
      syncOverlaySize()
      const { width, height } = overlaySizeRef.current
      ctx.clearRect(0, 0, width, height)

      drawCornerBrackets(ctx, width, height)

      const { handLandmarks, handBoundingBox } = frameDataRef.current

      if (handLandmarks?.length > 0) {
        for (const hand of handLandmarks) {
          ctx.strokeStyle = 'rgba(255,255,255,0.2)'
          ctx.lineWidth = 0.5
          for (const [start, end] of HAND_CONNECTIONS) {
            const s = hand[start]
            const e = hand[end]
            ctx.beginPath()
            ctx.moveTo(s.x * width, s.y * height)
            ctx.lineTo(e.x * width, e.y * height)
            ctx.stroke()
          }

          ctx.fillStyle = 'rgba(255,255,255,0.5)'
          for (const lm of hand) {
            ctx.beginPath()
            ctx.arc(lm.x * width, lm.y * height, 3, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      if (handBoundingBox) {
        const bx = handBoundingBox.x * width
        const by = handBoundingBox.y * height
        const bw = handBoundingBox.width * width
        const bh = handBoundingBox.height * height
        ctx.setLineDash([4, 4])
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'
        ctx.lineWidth = 1
        ctx.strokeRect(bx, by, bw, bh)
        ctx.setLineDash([])
      }

      rafId = requestAnimationFrame(draw)
    }

    const observer = new ResizeObserver(syncOverlaySize)
    if (feedRef.current) observer.observe(feedRef.current)
    draw()

    return () => {
      observer.disconnect()
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [frameDataRef, displaySize.width, displaySize.height])

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#050506',
        overflow: 'hidden',
      }}
    >
      {displaySize.width > 0 && displaySize.height > 0 && (
        <div
          ref={feedRef}
          style={{
            position: 'relative',
            width: `${displaySize.width}px`,
            height: `${displaySize.height}px`,
            flexShrink: 0,
          }}
        >
          <video
            ref={videoRef}
            style={{
              position: 'absolute',
              width: 0,
              height: 0,
              opacity: 0,
              pointerEvents: 'none',
            }}
            playsInline
            muted
          />
          <canvas
            ref={canvasRef}
            style={{
              display: 'block',
              width: `${displaySize.width}px`,
              height: `${displaySize.height}px`,
            }}
          />
          <canvas
            ref={overlayRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          />
          {showNoHands && (
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                fontSize: '13px',
                color: 'rgba(255,255,255,0.35)',
              }}
            >
              Show your hands to the camera
            </div>
          )}
          {captureSize.width > 0 && (
            <div
              style={{
                position: 'absolute',
                bottom: '8px',
                right: '10px',
                fontSize: '10px',
                fontFamily: 'monospace',
                color: 'rgba(255,255,255,0.25)',
              }}
            >
              {captureSize.width} × {captureSize.height} · native
            </div>
          )}
          <LiveSignOverlay
            livePrediction={livePrediction}
            handsDetected={handsDetected}
            modelReady={modelReady}
          />
        </div>
      )}
    </div>
  )
}

function drawCornerBrackets(ctx, width, height) {
  const len = 16
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 1.5

  ctx.beginPath()
  ctx.moveTo(0, len)
  ctx.lineTo(0, 0)
  ctx.lineTo(len, 0)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(width - len, 0)
  ctx.lineTo(width, 0)
  ctx.lineTo(width, len)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, height - len)
  ctx.lineTo(0, height)
  ctx.lineTo(len, height)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(width - len, height)
  ctx.lineTo(width, height)
  ctx.lineTo(width, height - len)
  ctx.stroke()
}
