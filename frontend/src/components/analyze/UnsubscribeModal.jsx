import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, AlertCircle, Loader2, X } from 'lucide-react';

export default function UnsubscribeModal({ open, onClose, unsubscribeUrl }) {
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');

  async function handleUnsubscribe() {
    if (!unsubscribeUrl) return;
    setStatus('loading');
    setMessage('');

    try {
      const response = await fetch(unsubscribeUrl, {
        method: 'GET',
        mode: 'no-cors',
        redirect: 'follow',
      });

      setStatus('success');
      setMessage('You have been successfully unsubscribed!');
    } catch {
      setStatus('error');
      setMessage('Failed to unsubscribe. Please try again or visit the link manually.');
    }
  }

  function handleClose() {
    setStatus('idle');
    setMessage('');
    onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-panel border border-border rounded-2xl p-8 max-w-md w-full text-center shadow-2xl relative"
          >
            <button
              onClick={handleClose}
              className="absolute top-4 right-4 p-1 rounded-lg text-muted hover:text-text hover:bg-panel/80 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {status === 'idle' && (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <svg className="w-8 h-8 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-text mb-2">Unsubscribe from this sender?</h3>
                <p className="text-muted text-sm mb-6">
                  You will be redirected to the sender's unsubscribe page to opt out of future emails.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={handleClose}
                    className="flex-1 py-3 rounded-xl text-sm font-medium text-muted border border-border hover:text-text hover:border-text/30 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUnsubscribe}
                    className="flex-1 py-3 rounded-xl text-sm font-semibold text-white transition-all"
                    style={{
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    Unsubscribe
                  </button>
                </div>
              </>
            )}

            {status === 'loading' && (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-accent/10 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-accent animate-spin" />
                </div>
                <h3 className="text-xl font-bold text-text mb-2">Processing...</h3>
                <p className="text-muted text-sm mb-6">
                  Sending unsubscribe request...
                </p>
              </>
            )}

            {status === 'success' && (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-success/10 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-success" />
                </div>
                <h3 className="text-xl font-bold text-text mb-2">Unsubscribed!</h3>
                <p className="text-muted text-sm mb-6">{message}</p>
                <button
                  onClick={handleClose}
                  className="w-full py-3 rounded-xl text-sm font-semibold text-white transition-all"
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)',
                  }}
                >
                  Done
                </button>
              </>
            )}

            {status === 'error' && (
              <>
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-danger/10 flex items-center justify-center">
                  <AlertCircle className="w-8 h-8 text-danger" />
                </div>
                <h3 className="text-xl font-bold text-text mb-2">Something went wrong</h3>
                <p className="text-muted text-sm mb-6">{message}</p>
                <div className="flex gap-3">
                  <button
                    onClick={handleClose}
                    className="flex-1 py-3 rounded-xl text-sm font-medium text-muted border border-border hover:text-text hover:border-text/30 transition-colors"
                  >
                    Close
                  </button>
                  <a
                    href={unsubscribeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 rounded-xl text-sm font-semibold text-white transition-all inline-block"
                    style={{
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    Open Link
                  </a>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
