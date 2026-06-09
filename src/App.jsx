import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useCamera } from './hooks/useCamera'
import { useLandmarks } from './hooks/useLandmarks'
import { useClassifier } from './hooks/useClassifier'
import { useGemini } from './hooks/useGemini'
import CameraView from './components/CameraView'
import CaptionBoard from './components/CaptionBoard'
import StatusBar from './components/StatusBar'

const MAX_BUFFER_LENGTH = 20
const SIGN_COOLDOWN_MS = 400
const STABLE_HOLD_MS = 250
const CAPTION_CONFIDENCE_THRESHOLD = 0.92

function formatRelativeTime(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return `${hours} hr ago`
}

function ErrorScreen({ icon, heading, subtitle, overlay = false }) {
  return (
    <div
      style={{
        height: overlay ? '100vh' : '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0a0b',
        ...(overlay
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 200,
            }
          : {}),
      }}
    >
      <div style={{ fontSize: '40px', marginBottom: '16px' }}>{icon}</div>
      <h1
        style={{
          fontSize: '20px',
          fontWeight: 500,
          color: '#e8e6e0',
        }}
      >
        {heading}
      </h1>
      <p
        style={{
          fontSize: '14px',
          color: 'rgba(255,255,255,0.4)',
          marginTop: '8px',
          textAlign: 'center',
          maxWidth: '400px',
          padding: '0 20px',
        }}
      >
        {subtitle}
      </p>
    </div>
  )
}

function HistoryDrawer({ isOpen, onClose, captionHistory }) {
  const buttonStyle = {
    background: 'transparent',
    border: '0.5px solid rgba(255,255,255,0.1)',
    color: 'rgba(255,255,255,0.45)',
    padding: '6px 14px',
    borderRadius: '8px',
    fontSize: '13px',
    cursor: 'pointer',
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            height: '40vh',
            background: '#111113',
            borderTop: '0.5px solid rgba(255,255,255,0.08)',
            zIndex: 50,
            padding: '16px 20px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: '14px', fontWeight: 500 }}>Caption History</span>
            <button type="button" style={buttonStyle} onClick={onClose}>
              Close
            </button>
          </div>
          <div
            style={{
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              marginTop: '12px',
              height: 'calc(100% - 40px)',
            }}
          >
            {captionHistory.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  color: 'rgba(255,255,255,0.35)',
                  marginTop: '40px',
                }}
              >
                No captions yet
              </div>
            ) : (
              captionHistory.map((item, index) => (
                <div
                  key={`${item.timestamp}-${index}`}
                  style={{
                    padding: '10px 14px',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: '8px',
                    border: '0.5px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      color: 'rgba(255,255,255,0.25)',
                      marginBottom: '4px',
                    }}
                  >
                    {formatRelativeTime(item.timestamp)}
                  </div>
                  <div
                    style={{
                      fontSize: '14px',
                      color: 'rgba(255,255,255,0.7)',
                      fontFamily: "Georgia, 'Times New Roman', serif",
                    }}
                  >
                    {item.text}
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default function App() {
  const [signBuffer, setSignBuffer] = useState([])
  const [isPaused, setIsPaused] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const predictionHoldRef = useRef(null)
  const lastSignAcceptedAtRef = useRef(0)
  const predictionRef = useRef(null)
  const confidenceRef = useRef(0)

  const handleBufferFlush = useCallback(() => {
    setSignBuffer([])
  }, [])

  const { videoRef, canvasRef, isReady, error: cameraError, captureSize } = useCamera()
  const { frameDataRef, handsDetected, faceDetected } = useLandmarks(canvasRef, isReady)

  const {
    prediction,
    confidence,
    modelReady,
    loadingProgress,
    modelError,
  } = useClassifier(canvasRef, frameDataRef, isReady)

  predictionRef.current = prediction
  confidenceRef.current = confidence

  const {
    caption,
    isLoading: isGeminiLoading,
    error: geminiError,
    captionHistory,
    clearError,
    clearCaptions,
  } = useGemini(signBuffer, isPaused, handleBufferFlush)

  useEffect(() => {
    if (!modelReady) return

    const interval = setInterval(() => {
      if (isPaused) return

      const now = Date.now()
      const current = predictionRef.current

      if (now - lastSignAcceptedAtRef.current < SIGN_COOLDOWN_MS) return

      if (!current || current === 'NOTHING' || current === 'DELETE') {
        predictionHoldRef.current = null
        return
      }

      if (confidenceRef.current <= CAPTION_CONFIDENCE_THRESHOLD) {
        predictionHoldRef.current = null
        return
      }

      const hold = predictionHoldRef.current
      if (!hold || hold.label !== current) {
        predictionHoldRef.current = { label: current, since: now }
        return
      }

      if (now - hold.since < STABLE_HOLD_MS) return

      setSignBuffer((prev) => {
        const lastSign = prev[prev.length - 1]
        const isSpace = current === 'SPACE'
        if (!isSpace && lastSign === current) return prev

        const next = [...prev, current]
        if (next.length > MAX_BUFFER_LENGTH) {
          return next.slice(-MAX_BUFFER_LENGTH)
        }
        return next
      })

      lastSignAcceptedAtRef.current = now
      predictionHoldRef.current = null
    }, 50)

    return () => clearInterval(interval)
  }, [isPaused, modelReady])

  useEffect(() => {
    if (geminiError) {
      const timer = setTimeout(() => clearError(), 4000)
      return () => clearTimeout(timer)
    }
  }, [geminiError, clearError])

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev)
  }, [])

  const handleClearCaptions = useCallback(() => {
    setSignBuffer([])
    clearCaptions()
    predictionHoldRef.current = null
    lastSignAcceptedAtRef.current = 0
  }, [clearCaptions])

  const headerButtonStyle = {
    background: 'transparent',
    border: '0.5px solid rgba(255,255,255,0.1)',
    color: 'rgba(255,255,255,0.45)',
    padding: '6px 14px',
    borderRadius: '8px',
    fontSize: '13px',
    cursor: 'pointer',
    transition: 'background 0.15s',
  }

  const showLive = isReady && modelReady && !cameraError && !modelError
  const showCameraError = cameraError === 'permission_denied' || cameraError === 'no_camera' || cameraError === 'camera_busy'

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {showCameraError && (
        <ErrorScreen
          overlay
          icon="📷"
          heading={
            cameraError === 'permission_denied'
              ? 'Camera access required'
              : cameraError === 'camera_busy'
                ? 'Camera is in use'
                : 'No camera detected'
          }
          subtitle={
            cameraError === 'permission_denied'
              ? 'Please allow camera permission in your browser and refresh the page'
              : cameraError === 'camera_busy'
                ? 'Close other apps using your camera (Zoom, FaceTime, etc.) and refresh'
                : 'No camera detected. Please connect a webcam and refresh.'
          }
        />
      )}

      {modelError && (
        <ErrorScreen
          overlay
          icon="⚠️"
          heading="Model failed to load"
          subtitle="Model failed to load. Check your internet connection and refresh."
        />
      )}
      <header
        style={{
          height: '48px',
          padding: '0 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(255,255,255,0.03)',
          borderBottom: '0.5px solid rgba(255,255,255,0.08)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#4ade80',
              marginRight: '8px',
            }}
          />
          <span style={{ fontSize: '15px', fontWeight: 500, color: '#e8e6e0' }}>
            Gestura
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            style={headerButtonStyle}
            onClick={() => setHistoryOpen(true)}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.06)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
            }}
          >
            History
          </button>
          {showLive && (
            <span
              style={{
                background: 'rgba(74,222,128,0.1)',
                color: '#4ade80',
                fontSize: '11px',
                padding: '3px 10px',
                borderRadius: '20px',
                border: '0.5px solid rgba(74,222,128,0.2)',
              }}
            >
              LIVE
            </span>
          )}
        </div>
      </header>

      {!modelReady && (
        <div>
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '2px',
              background: 'rgba(255,255,255,0.05)',
            }}
          >
            <div
              style={{
                height: '100%',
                background: '#60a5fa',
                width: `${loadingProgress}%`,
                transition: 'width 0.3s',
              }}
            />
          </div>
          <div
            style={{
              textAlign: 'center',
              fontSize: '12px',
              color: 'rgba(255,255,255,0.35)',
              padding: '6px 0',
            }}
          >
            Loading ASL model... {loadingProgress}%
          </div>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ flex: 1, position: 'relative', minHeight: 0, display: 'flex' }}>
          <CameraView
            videoRef={videoRef}
            canvasRef={canvasRef}
            frameDataRef={frameDataRef}
            handsDetected={handsDetected}
            captureSize={captureSize}
            livePrediction={prediction}
            modelReady={modelReady}
          />
        </div>
        <CaptionBoard
          caption={caption}
          signBuffer={signBuffer}
          modelReady={modelReady}
          isGeminiLoading={isGeminiLoading}
        />
      </div>

      <StatusBar
        handsDetected={handsDetected}
        faceDetected={faceDetected}
        modelReady={modelReady}
        caption={caption}
        isPaused={isPaused}
        onTogglePause={togglePause}
        onClear={handleClearCaptions}
        prediction={prediction}
        confidence={confidence}
      />

      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        captionHistory={captionHistory}
      />

      <AnimatePresence>
        {geminiError && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            style={{
              position: 'fixed',
              bottom: '20px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(239,68,68,0.08)',
              border: '0.5px solid rgba(239,68,68,0.2)',
              color: '#fca5a5',
              padding: '10px 18px',
              borderRadius: '10px',
              fontSize: '13px',
              zIndex: 100,
            }}
          >
            Caption service unavailable — showing raw signs
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
