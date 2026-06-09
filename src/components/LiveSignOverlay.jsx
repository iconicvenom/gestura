import { motion, AnimatePresence } from 'framer-motion'

export default function LiveSignOverlay({ livePrediction, handsDetected, modelReady }) {
  const show =
    modelReady &&
    handsDetected &&
    livePrediction &&
    livePrediction !== 'NOTHING' &&
    livePrediction !== 'DELETE'

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={livePrediction}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.15 }}
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          <div
            style={{
              background: 'rgba(0,0,0,0.78)',
              color: '#ffffff',
              fontSize: '48px',
              fontWeight: 700,
              padding: '12px 28px',
              borderRadius: '6px',
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              textShadow: '0 2px 8px rgba(0,0,0,0.8)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            {livePrediction}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
