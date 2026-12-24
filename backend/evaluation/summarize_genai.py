
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent


def summarize(filename):
    results = json.loads(
        (BASE / filename).read_text(encoding="utf-8")
    )

    total = len(results)

    successful = sum(
        item.get("execution_status") == "success"
        for item in results
    )

    failed = sum(
        item.get("execution_status") == "error"
        for item in results
    )

    scored = sum(
        item.get("score") is not None
        for item in results
    )

    return {
        "total_tests": total,
        "successful_tests": successful,
        "failed_tests": failed,
        "scored_tests": scored,
        "execution_success_rate": round(
            100 * successful / total, 2
        ) if total else 0
    }


agent = summarize("agent_results.json")
receipt = summarize("receipt_results.json")

total = agent["total_tests"] + receipt["total_tests"]
success = (
    agent["successful_tests"]
    + receipt["successful_tests"]
)

summary = {
    "agent": agent,
    "receipt": receipt,
    "total_tests": total,
    "successful_tests": success,
    "execution_success_rate": round(
        100 * success / total, 2
    ) if total else 0,
    "note": (
        "Execution success does not represent "
        "answer correctness or extraction accuracy."
    )
}

output = BASE / "genai_verified_summary.json"

output.write_text(
    json.dumps(summary, indent=4),
    encoding="utf-8"
)

print(json.dumps(summary, indent=4))
