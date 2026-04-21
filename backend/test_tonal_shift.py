import asyncio
import os
import sys

# Ensure backend path is in sys.path
sys.path.append(os.path.abspath(os.getcwd()))

from app.agent.threat_agent import analyze

async def test_tonal_shift():
    # ── Test 1: Safe Email ──
    safe_content = """
    Subject: Your weekly internship update from Unstop
    Hi there, here are some new opportunities for you:
    - AI Developer at Google
    - Data Intern at Microsoft
    Check them out at https://unstop.com/internships
    """
    print("\n--- TESTING SAFE EMAIL ---")
    res_safe = await analyze("email", safe_content)
    print(f"Risk Score: {res_safe['risk_score']}")
    print(f"Explanation: {res_safe['explanation']}")

    # ── Test 2: Malicious Email ──
    malicious_content = """
    Subject: URGENT: Your account will be suspended
    DEAR CUSTOMER, WE DETECTED SUSPICIOUS ACTIVITY.
    CLICK HERE TO VERIFY: http://secure-login-bank-99.com/verify
    ACT NOW OR YOUR FUNDS WILL BE FROZEN.
    """
    print("\n--- TESTING MALICIOUS EMAIL ---")
    res_mal = await analyze("email", malicious_content)
    print(f"Risk Score: {res_mal['risk_score']}")
    print(f"Explanation: {res_mal['explanation']}")

if __name__ == "__main__":
    asyncio.run(test_tonal_shift())
