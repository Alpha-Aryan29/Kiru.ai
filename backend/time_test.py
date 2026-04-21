import requests, time, json

payload = {"input": "URGENT: Your SBI account is suspended. Verify now at http://sbi-secure-verify.xyz/login or lose access!"}

print("Sending scan request...")
t0 = time.time()
try:
    r = requests.post("http://127.0.0.1:8000/api/scan", json=payload, timeout=60)
    elapsed = time.time() - t0
    if r.status_code == 200:
        d = r.json()
        print(f"\n SUCCESS in {elapsed:.2f}s")
        print(f"  Verdict  : {d.get('verdict')}")
        print(f"  Score    : {d.get('risk_score')}")
        print(f"  Type     : {d.get('threat_type')}")
        print(f"  Modules  : {d.get('modules_triggered')}")
    else:
        print(f"\n HTTP {r.status_code}: {r.text[:200]}")
except Exception as e:
    print(f"\n ERROR after {time.time()-t0:.2f}s: {e}")
