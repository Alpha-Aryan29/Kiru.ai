import asyncio
import os
import sys

# Ensure backend path is in sys.path
sys.path.append(os.path.abspath(os.getcwd()))

from app.agent.threat_agent import analyze

async def main():
    content = """
    Subject: Urgent: Action Required on Your Account
    Dear Customer,
    We noticed a suspicious login attempt on your account from Lagos, Nigeria.
    Please click the link below to verify your identity:
    http://secure-bank-login-942.com/verify
    If you don't act within 24 hours, your account will be suspended.
    """
    try:
        res = await analyze("email", content)
        print("--- SCAN RESULT ---")
        print(f"Risk Score: {res['risk_score']}")
        print(f"Verdict: {res['verdict']}")
        print(f"Explanation: {res['explanation']}")
        print(f"Human Summary: {res.get('is_human_summary')}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
