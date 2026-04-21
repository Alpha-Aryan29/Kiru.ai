# test_new_detectors.py
from app.detectors.brand_impersonation_detector import detect_brand_impersonation
from app.detectors.email_header_analyzer import analyze_email_headers
from app.detectors.sms_analyzer import analyze_sms

# ── Brand impersonation ───────────────────────────────────────────────────────

# Should score HIGH — spoofed domain
r = detect_brand_impersonation(
    'From: "PayPal Support" <support@paypa1-secure.com>\n'
    'Your PayPal account has been limited. Click http://paypa1-secure.com/verify'
)
assert r["verdict"] == "HIGH", f"Expected HIGH, got {r['verdict']}"
assert "paypal" in r["brands_detected"]
assert len(r["spoofed_domains"]) > 0
print("✅ Brand impersonation — HIGH verdict:", r["risk_score"])

# Should score SAFE — real domain
r2 = detect_brand_impersonation(
    'From: "PayPal" <service@paypal.com>\nYour payment was successful.'
)
assert r2["verdict"] == "SAFE", f"Expected SAFE, got {r2['verdict']}"
print("✅ Brand impersonation — SAFE verdict:", r2["risk_score"])

# ── Email header analyzer ─────────────────────────────────────────────────────

bad_headers = """
From: "HDFC Bank" <alert@gmail.com>
Reply-To: hacker@protonmail.com
Received-SPF: fail (domain of hdfc.com does not designate 1.2.3.4 as permitted)
Authentication-Results: mx.google.com; spf=fail; dkim=fail; dmarc=fail
"""
r3 = analyze_email_headers(bad_headers)
assert r3["risk_score"] >= 50, f"Expected >=50, got {r3['risk_score']}"
assert r3["verdict"] in ("MEDIUM", "HIGH")
print("✅ Email headers — bad headers score:", r3["risk_score"])

good_headers = """
From: "Google" <no-reply@accounts.google.com>
Authentication-Results: mx.google.com; spf=pass; dkim=pass; dmarc=pass
"""
r4 = analyze_email_headers(good_headers)
assert r4["risk_score"] < 25
print("✅ Email headers — good headers score:", r4["risk_score"])

# ── SMS analyzer ──────────────────────────────────────────────────────────────

r5 = analyze_sms(
    "SBI ALERT: Your KYC is expired. Share your OTP to verify immediately. "
    "Click http://bit.ly/sbi-kyc-update to avoid account suspension!"
)
assert r5["verdict"] == "HIGH"
assert r5["risk_score"] >= 75
print("✅ SMS analyzer — HIGH smishing:", r5["risk_score"], r5["signals"])

r6 = analyze_sms("Your OTP for login is 482910. Do not share this with anyone.")
# Legitimate OTP delivery — should be LOW/SAFE (no shortened URLs, no brand spoof)
assert r6["verdict"] in ("SAFE", "LOW")
print("✅ SMS analyzer — legitimate OTP:", r6["risk_score"])