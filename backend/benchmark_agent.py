import asyncio
import time
import logging
import sys
import os

# Mock the settings and logger for standalone test
sys.path.insert(0, '.')
from app.agent.threat_agent import _run_detectors, _build_prompt, _call_llm_once, _parse_output, compute_fusion

logging.basicConfig(level=logging.INFO)

async def benchmark():
    content = "URGENT: Your SBI account is suspended. Verify now at http://sbi-secure-verify.xyz/login or lose access!"
    input_type = "email"
    
    print(f"\n--- BENCHMARK START ---")
    print(f"Input: {content[:50]}...")
    
    # Phase 1: Detectors
    t1 = time.perf_counter()
    detectors = await _run_detectors(input_type, content)
    d_time = time.perf_counter() - t1
    print(f"Phase 1 (Detectors): {d_time:.2f}s")
    for d in detectors:
        print(f"  - {d['threat_type']}: {d.get('risk_score')}")
        
    # Phase 1.5: Fusion
    fusion = compute_fusion(detectors)
    print(f"Phase 1.5 (Local Fusion): {fusion['fusion_score']} / {fusion['fusion_verdict']}")

    # Phase 2: LLM
    print(f"\nPhase 2 (LLM Synthesis)...")
    prompt = _build_prompt(input_type, content, detectors, fusion)
    t2 = time.perf_counter()
    raw = await _call_llm_once(prompt)
    l_time = time.perf_counter() - t2
    print(f"Phase 2 (LLM synthesis): {l_time:.2f}s")
    
    # Phase 3: Parse
    t3 = time.perf_counter()
    parsed = _parse_output(raw, detectors)
    p_time = time.perf_counter() - t3
    print(f"Phase 3 (Parse/Update): {p_time:.2f}s")
    
    print(f"\n--- TOTAL TIME: {time.perf_counter() - t1:.2f}s ---")
    print(f"Verdict: {parsed.get('verdict')} (Score: {parsed.get('risk_score')})")

if __name__ == "__main__":
    asyncio.run(benchmark())
