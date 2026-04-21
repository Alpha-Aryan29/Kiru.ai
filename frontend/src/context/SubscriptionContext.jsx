import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useNavigate } from 'react-router-dom';
import { db } from '../lib/firebase';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

const SubscriptionContext = createContext(null);

const FREE_TIER_SCANS = 20;
const PAID_TIER_SCANS = 200;

export function SubscriptionProvider({ children }) {
  const { currentUser } = useAuth();
  const [scanStatus, setScanStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processingPayment, setProcessingPayment] = useState(false);
  const navigate = useNavigate();

  /* Get or create user doc in Firestore */
  const getOrCreateUserDoc = useCallback(async (uid) => {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const initialData = {
        firebase_uid: uid,
        tier: 'free',
        scans_used: 0,
        scans_limit: FREE_TIER_SCANS,
        scans_remaining: FREE_TIER_SCANS,
        total_purchased: 0,
        payment_ids: [],
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };
      await setDoc(userRef, initialData);
      return { id: uid, ...initialData };
    }

    return { id: uid, ...snap.data() };
  }, []);

  /* Fetch scan status from Firestore */
  const fetchScanStatus = useCallback(async (uid) => {
    if (!uid) return;
    try {
      const userData = await getOrCreateUserDoc(uid);
      const scansUsed = userData.scans_used || 0;
      const scansLimit = userData.scans_limit || FREE_TIER_SCANS;
      const status = {
        firebase_uid: uid,
        tier: userData.tier || 'free',
        scans_used: scansUsed,
        scans_limit: scansLimit,
        scans_remaining: userData.scans_remaining ?? scansLimit - scansUsed,
        total_purchased: userData.total_purchased || 0,
      };
      setScanStatus(status);
    } catch (err) {
      console.error('Failed to fetch scan status from Firestore:', err);
    } finally {
      setLoading(false);
    }
  }, [getOrCreateUserDoc]);

  /* Refresh when user changes */
  useEffect(() => {
    if (currentUser) {
      fetchScanStatus(currentUser.uid);
    } else {
      setScanStatus(null);
      setLoading(false);
    }
  }, [currentUser, fetchScanStatus]);

  /* Consume a scan — update Firestore + local state */
  const consumeScan = useCallback(async () => {
    if (!currentUser || !scanStatus) return;
    const userRef = doc(db, 'users', currentUser.uid);
    const newUsed = (scanStatus.scans_used || 0) + 1;
    const newRemaining = Math.max(0, (scanStatus.scans_limit || FREE_TIER_SCANS) - newUsed);

    try {
      await updateDoc(userRef, {
        scans_used: newUsed,
        scans_remaining: newRemaining,
        updated_at: serverTimestamp(),
      });
      setScanStatus((prev) => ({
        ...prev,
        scans_used: newUsed,
        scans_remaining: newRemaining,
      }));
    } catch (err) {
      console.error('Failed to consume scan:', err);
    }
  }, [currentUser, scanStatus]);

  /* Check if user can scan */
  const userCanScan = useCallback(() => {
    if (!scanStatus) return true;
    return scanStatus.scans_remaining > 0;
  }, [scanStatus]);

  /* Add paid scans after successful payment */
  const addPaidScans = useCallback(async (paymentId) => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);

    try {
      const userData = await getOrCreateUserDoc(currentUser.uid);
      const currentLimit = userData.scans_limit || FREE_TIER_SCANS;
      const newLimit = currentLimit + PAID_TIER_SCANS;
      const scansUsed = userData.scans_used || 0;
      const newRemaining = newLimit - scansUsed;
      const paymentIds = userData.payment_ids || [];

      if (paymentIds.includes(paymentId)) return;

      await updateDoc(userRef, {
        scans_limit: newLimit,
        scans_remaining: newRemaining,
        total_purchased: (userData.total_purchased || 0) + PAID_TIER_SCANS,
        tier: 'paid',
        payment_ids: [...paymentIds, paymentId],
        updated_at: serverTimestamp(),
      });

      setScanStatus({
        firebase_uid: currentUser.uid,
        tier: 'paid',
        scans_used: scansUsed,
        scans_limit: newLimit,
        scans_remaining: newRemaining,
        total_purchased: (userData.total_purchased || 0) + PAID_TIER_SCANS,
      });
    } catch (err) {
      console.error('Failed to add paid scans:', err);
    }
  }, [currentUser, getOrCreateUserDoc]);

  /* Open Razorpay checkout */
  const openRazorpayCheckout = useCallback(async () => {
    if (!currentUser) {
      navigate('/login');
      return;
    }

    setProcessingPayment(true);
    try {
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_vbVaF9v',
        amount: 99 * 100,
        currency: 'INR',
        name: 'FishNet',
        description: `${PAID_TIER_SCANS} Scans Subscription`,
        handler: async function (response) {
          try {
            await addPaidScans(response.razorpay_payment_id);
            navigate('/analyze');
          } catch (err) {
            console.error('Failed to add scans after payment:', err);
            alert('Payment received but scan update failed. Contact support with payment ID: ' + response.razorpay_payment_id);
          }
        },
        prefill: {
          name: currentUser.displayName || '',
          email: currentUser.email || '',
        },
        theme: {
          color: '#7C3AED',
        },
        modal: {
          ondismiss: function () {
            setProcessingPayment(false);
          },
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (err) {
      console.error('Failed to open Razorpay checkout:', err);
      alert('Failed to initiate payment. Please try again.');
    } finally {
      setProcessingPayment(false);
    }
  }, [currentUser, navigate, addPaidScans]);

  const value = {
    scanStatus,
    loading,
    processingPayment,
    userCanScan,
    consumeScan,
    openRazorpayCheckout,
    refreshScanStatus: () => currentUser && fetchScanStatus(currentUser.uid),
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within <SubscriptionProvider>');
  return ctx;
}
