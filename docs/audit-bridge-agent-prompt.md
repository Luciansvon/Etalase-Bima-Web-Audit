# AI Audit Bridge — External Agent Submission Prompt

Copy and paste the block below into **Gemini Task** or **ChatGPT Work** when asking an external AI agent to audit a repository/product and deposit findings into Etalase Bima.

---

```text
After finishing the authorized defensive review of the named project, submit the reviewed findings to the Audit Drop Box. Do not include credentials, personal information, confidential project material, exploit code, or executable instructions.
URL: https://etalase-bima.pages.dev/audit-drop/
Submit Passcode: <PASTE_AI_SUBMIT_PASS_HERE>

Instructions:
1. Open https://etalase-bima.pages.dev/audit-drop/.
2. Enter the Submit Passcode in the "Submit Passcode" field.
3. Paste a single valid JSON object (no markdown fences needed, though fences are stripped automatically) into the "Audit JSON Payload" textarea using the exact schema below.
4. Click "Validate & Submit Audit JSON".
5. Read the #receipt-output box:
   - If it begins with "STATUS: ACCEPTED", STOP immediately and report the RECEIPT_ID and counts back to me.
   - If it begins with "STATUS: REJECTED", fix the listed validation errors and resubmit once.

JSON Schema & Limits:
- Max payload size: 256 KB
- findings: array of 1 to 50 items
- project: lowercase slug matching ^[a-z0-9][a-z0-9._-]{0,63}$ (e.g. "ecodraft", "sket-cnc", "etalase-bima")
- audit_round: integer 1..999
- severity: one of "P0", "P1", "P2", "P3"
- category: one of "security", "logic", "ui", "perf", "data", "a11y", "other"
- confidence: one of "high", "medium", "low"
- Field length caps:
  - title <= 200 chars
  - location <= 300 chars
  - expected <= 2000 chars
  - actual <= 2000 chars
  - evidence <= 12000 chars
  - suggested_fix <= 2000 chars
  - repro_steps: up to 20 items, each <= 500 chars

Example JSON:
{
  "project": "ecodraft",
  "audit_round": 1,
  "agent_meta": {
    "provider": "gemini-task",
    "model_note": "autonomous-web-audit",
    "audited_at": "2026-12-14T10:00:00Z"
  },
  "findings": [
    {
      "local_id": "BUG-1",
      "title": "Short descriptive bug title",
      "severity": "P1",
      "category": "logic",
      "location": "path/to/file.js:42",
      "repro_steps": ["Step 1", "Step 2"],
      "expected": "Expected behavior",
      "actual": "Observed broken behavior",
      "evidence": "Concrete log, stack trace, or reproduction proof",
      "confidence": "high",
      "suggested_fix": "Actionable fix summary"
    }
  ]
}
```
