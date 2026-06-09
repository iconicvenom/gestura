import { useEffect, useRef, useState } from 'react'

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

export { HAND_CONNECTIONS }

const MEDIAPIPE_INTERVAL_MS = 66
const UI_UPDATE_INTERVAL_MS = 120
const FACE_INTERVAL_MS = 500

function computeBoundingBox(landmarks) {
  if (!landmarks || landmarks.length === 0) return null

  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0

  for (const lm of landmarks) {
    minX = Math.min(minX, lm.x)
    minY = Math.min(minY, lm.y)
    maxX = Math.max(maxX, lm.x)
    maxY = Math.max(maxY, lm.y)
  }

  const width = maxX - minX
  const height = maxY - minY
  const padX = width * 0.35
  const padY = height * 0.35

  const x = Math.max(0, minX - padX)
  const y = Math.max(0, minY - padY)
  const w = Math.min(1 - x, width + padX * 2)
  const h = Math.min(1 - y, height + padY * 2)

  return { x, y, width: w, height: h }
}

function waitForMediaPipe() {
  return new Promise((resolve) => {
    const check = () => {
      if (window.Hands && window.FaceMesh) {
        resolve()
      } else {
        requestAnimationFrame(check)
      }
    }
    check()
  })
}

export function useLandmarks(canvasRef, isReady) {
  const [handsDetected, setHandsDetected] = useState(false)
  const [faceDetected, setFaceDetected] = useState(false)

  const frameDataRef = useRef({
    handLandmarks: [],
    handBoundingBox: null,
    handsDetected: false,
  })

  useEffect(() => {
    if (!isReady) return

    let hands = null
    let faceMesh = null
    let cancelled = false
    let rafRef = null
    let lastHandsRun = 0
    let lastFaceRun = 0
    let lastUiUpdate = 0
    let processing = false

    let lastDetectedUi = false

    const pushUiState = (now) => {
      if (now - lastUiUpdate < UI_UPDATE_INTERVAL_MS) return
      lastUiUpdate = now

      const detected = frameDataRef.current.handsDetected
      if (detected !== lastDetectedUi) {
        lastDetectedUi = detected
        setHandsDetected(detected)
      }
    }

    const init = async () => {
      await waitForMediaPipe()
      if (cancelled) return

      hands = new window.Hands({
        locateFile: (file) => `/mediapipe/hands/${file}`,
      })
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5,
        selfieMode: false,
      })

      faceMesh = new window.FaceMesh({
        locateFile: (file) => `/mediapipe/face_mesh/${file}`,
      })
      faceMesh.setOptions({
        maxNumFaces: 1,
        minDetectionConfidence: 0.5,
      })

      await hands.initialize()
      await faceMesh.initialize()

      hands.onResults((results) => {
        const multiHand = results.multiHandLandmarks || []
        const detected = multiHand.length > 0
        frameDataRef.current.handLandmarks = multiHand
        frameDataRef.current.handsDetected = detected
        frameDataRef.current.handBoundingBox = detected
          ? computeBoundingBox(multiHand[0])
          : null
      })

      faceMesh.onResults((results) => {
        const detected = (results.multiFaceLandmarks || []).length > 0
        setFaceDetected(detected)
      })

      const tick = async (now) => {
        if (cancelled) return

        const canvas = canvasRef.current
        if (canvas && !processing && hands) {
          if (now - lastHandsRun >= MEDIAPIPE_INTERVAL_MS) {
            lastHandsRun = now
            processing = true
            try {
              await hands.send({ image: canvas })
              pushUiState(now)
            } catch {
              // non-fatal
            }
            processing = false
          }

          if (faceMesh && now - lastFaceRun >= FACE_INTERVAL_MS) {
            lastFaceRun = now
            faceMesh.send({ image: canvas }).catch(() => {})
          }
        }

        rafRef = requestAnimationFrame(tick)
      }

      rafRef = requestAnimationFrame(tick)
    }

    init()

    return () => {
      cancelled = true
      if (rafRef) cancelAnimationFrame(rafRef)
      if (hands) hands.close()
      if (faceMesh) faceMesh.close()
    }
  }, [canvasRef, isReady])

  return { frameDataRef, handsDetected, faceDetected }
}
