function trimTrailingSlashes(url) {
  return String(url || '').replace(/\/+$/, '');
}

export const API_ORIGIN = trimTrailingSlashes(
  import.meta.env.VITE_API_ORIGIN || 'http://localhost:8000'
);

export const API_BASE_URL = trimTrailingSlashes(
  import.meta.env.VITE_API_BASE_URL || `${API_ORIGIN}/api`
);
export const VITE_RAZORPAY_KEY_ID = 'rzp_test_SZ1BZE5v7YuLLh';