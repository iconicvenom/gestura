import { useEffect, useRef, useState } from 'react'
import {
  AutoModelForImageClassification,
  AutoProcessor,
  ImageClassificationPipeline,
  env,
} from '@huggingface/transformers'

const MODEL_PATH = '/models/asl-sign-language-classifier'
const CONFIDENCE_THRESHOLD = 0.55
const INFERENCE_INTERVAL_MS = 300

env.allowLocalModels = true
env.allowRemoteModels = false

function normalizeLabel(label) {
  const upper = label.toUpperCase()
  if (upper === 'DEL') return 'DELETE'
  return upper
}

function expandBoundingBox(bbox) {
  const minSize = 0.35
  let { x, y, width, height } = bbox

  if (width < minSize) {
    const extra = (minSize - width) / 2
    x = Math.max(0, x - extra)
    width = Math.min(1 - x, minSize)
  }
  if (height < minSize) {
    const extra = (minSize - height) / 2
    y = Math.max(0, y - extra)
    height = Math.min(1 - y, minSize)
  }

  return { x, y, width, height }
}

export function useClassifier(canvasRef, frameDataRef, isReady) {
  const [prediction, setPrediction] = useState(null)
  const [confidence, setConfidence] = useState(0)
  const [modelReady, setModelReady] = useState(false)
  const [loadingProgress, setLoadingProgress] = useState(0)
  const [modelError, setModelError] = useState(false)

  const classifierRef = useRef(null)
  const offscreenRef = useRef(null)
  const lastInferenceRef = useRef(0)
  const inferringRef = useRef(false)
  const predictionRef = useRef(null)
  const confidenceRef = useRef(0)
  const timerRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    const loadModel = async () => {
      try {
        const pretrainedOptions = {
          local_files_only: true,
          dtype: 'fp32',
          progress_callback: (p) => {
            if (cancelled) return
            if (p.status === 'progress' || p.status === 'progress_total') {
              setLoadingProgress(Math.round(p.progress ?? 0))
            }
            if (p.status === 'ready' || p.status === 'done') {
              setLoadingProgress(100)
            }
          },
        }

        const [processor, model] = await Promise.all([
          AutoProcessor.from_pretrained(MODEL_PATH, pretrainedOptions),
          AutoModelForImageClassification.from_pretrained(MODEL_PATH, pretrainedOptions),
        ])

        if (cancelled) return

        classifierRef.current = new ImageClassificationPipeline({
          task: 'image-classification',
          model,
          processor,
        })
        offscreenRef.current = document.createElement('canvas')
        offscreenRef.current.width = 224
        offscreenRef.current.height = 224
        setModelReady(true)
        setLoadingProgress(100)
      } catch (err) {
        console.error('Model load failed:', err)
        if (!cancelled) setModelError(true)
      }
    }

    loadModel()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!isReady || !modelReady) return

    const runInference = async () => {
      const now = Date.now()
      const canvas = canvasRef.current
      const classifier = classifierRef.current
      const offscreen = offscreenRef.current
      const { handsDetected, handBoundingBox } = frameDataRef.current

      if (
        handsDetected &&
        handBoundingBox &&
        canvas &&
        classifier &&
        offscreen &&
        !inferringRef.current &&
        now - lastInferenceRef.current >= INFERENCE_INTERVAL_MS
      ) {
        inferringRef.current = true
        lastInferenceRef.current = now

        try {
          const expanded = expandBoundingBox(handBoundingBox)
          const ctx = offscreen.getContext('2d')
          const bboxX = expanded.x * canvas.width
          const bboxY = expanded.y * canvas.height
          const bboxW = expanded.width * canvas.width
          const bboxH = expanded.height * canvas.height

          ctx.drawImage(canvas, bboxX, bboxY, bboxW, bboxH, 0, 0, 224, 224)

          const results = await classifier(offscreen)
          const top = results[0]
          const label = normalizeLabel(top.label)

          if (top.score >= CONFIDENCE_THRESHOLD && label !== 'NOTHING') {
            if (label !== predictionRef.current) {
              predictionRef.current = label
              setPrediction(label)
            }
            if (top.score !== confidenceRef.current) {
              confidenceRef.current = top.score
              setConfidence(top.score)
            }
          } else if (label === 'NOTHING' && top.score >= 0.7) {
            if (predictionRef.current !== null) {
              predictionRef.current = null
              setPrediction(null)
            }
            if (confidenceRef.current !== top.score) {
              confidenceRef.current = top.score
              setConfidence(top.score)
            }
          }
        } catch {
          // non-fatal
        }

        inferringRef.current = false
      }

      timerRef.current = window.setTimeout(runInference, INFERENCE_INTERVAL_MS)
    }

    timerRef.current = window.setTimeout(runInference, INFERENCE_INTERVAL_MS)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [canvasRef, frameDataRef, isReady, modelReady])

  return { prediction, confidence, modelReady, loadingProgress, modelError }
}
