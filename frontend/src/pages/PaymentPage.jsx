import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSubscription } from '../context/SubscriptionContext';
import { useAuth } from '../context/AuthContext';
import { LuCheck, LuZap, LuArrowLeft } from 'react-icons/lu';

function PaymentPage() {
  const { currentUser } = useAuth();
  const { scanStatus, openRazorpayCheckout, processingPayment } = useSubscription();
  const navigate = useNavigate();
  const [isProcessing, setIsProcessing] = useState(false);

  const handleBuySubscription = async () => {
    if (!currentUser) {
      navigate('/login');
      return;
    }
    setIsProcessing(true);
    await openRazorpayCheckout();
    setIsProcessing(false);
  };

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center px-4 py-12">
      <div className="max-w-4xl w-full">
        {/* Back button */}
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-text mb-8 transition-colors"
        >
          <LuArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-text mb-3">Choose Your Plan</h1>
          <p className="text-muted text-lg">Unlock more scans and supercharge your threat analysis</p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto">
          {/* Free Tier */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-panel border border-border rounded-2xl p-8 flex flex-col"
          >
            <div className="mb-6">
              <h3 className="text-xl font-semibold text-text mb-1">Free Tier</h3>
              <div className="flex items-baseline gap-1 mt-3">
                <span className="text-4xl font-bold text-text">₹0</span>
              </div>
              <p className="text-sm text-muted mt-2">Perfect for getting started</p>
            </div>

            <ul className="space-y-3 mb-8 flex-1">
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>20 free scans</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Email, URL & text analysis</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Basic threat detection</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Evidence reports</span>
              </li>
            </ul>

            <div className="text-center py-3 px-4 bg-muted/10 rounded-lg">
              <span className="text-sm text-muted">
                {scanStatus ? `${scanStatus.scans_used} / ${scanStatus.scans_limit} scans used` : '20 scans included'}
              </span>
            </div>
          </motion.div>

          {/* Pro Tier */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="relative bg-panel border-2 border-accent rounded-2xl p-8 flex flex-col shadow-lg shadow-accent/10"
          >
            {/* Popular badge */}
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-white bg-accent">
                <LuZap className="w-3 h-3" />
                Most Popular
              </span>
            </div>

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-text mb-1">Pro Plan</h3>
              <div className="flex items-baseline gap-1 mt-3">
                <span className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-accent to-purple-400">₹99</span>
                <span className="text-sm text-muted">/one-time</span>
              </div>
              <p className="text-sm text-muted mt-2">200 additional scans</p>
            </div>

            <ul className="space-y-3 mb-8 flex-1">
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span><strong>200 scans</strong> — 10x more analysis</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>All analysis modes (email, URL, image, video, audio)</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Advanced threat detection with MITRE ATT&CK mapping</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Detailed evidence reports & playbooks</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-text">
                <LuCheck className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                <span>Priority processing</span>
              </li>
            </ul>

            <button
              onClick={handleBuySubscription}
              disabled={isProcessing || processingPayment}
              className="w-full py-3.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: 'linear-gradient(135deg, #7C3AED, #22D3EE)',
                boxShadow: '0 4px 15px rgba(124, 58, 237, 0.3)',
              }}
            >
              {isProcessing || processingPayment ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Processing...
                </span>
              ) : (
                'Buy Now — ₹99'
              )}
            </button>
          </motion.div>
        </div>

        {/* Trust indicators */}
        <div className="mt-12 text-center">
          <p className="text-xs text-muted">
            Secure payment powered by Razorpay • Instant scan activation • No recurring charges
          </p>
        </div>
      </div>
    </div>
  );
}

export default PaymentPage;
