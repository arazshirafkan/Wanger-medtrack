# AI Architecture and Safety

## Goal
Provide informational assistance while keeping AI optional, replaceable, auditable, and isolated from clinical decision-making.

## Components
- AI Gateway: provider-neutral server-side interface.
- Authentication and authorization: verify user and resource access.
- Context Builder: retrieve only records selected and authorized for the current task.
- Data minimization: omit unnecessary identifiers.
- Retrieval: use approved, attributable sources with source dates. External retrieval is not enabled in the current release.
- Safety policy: reject diagnosis, prescribing, dose changes, and catch-up dosing instructions.
- Output validator: enforce response shape and required limitations.
- Audit: record provider/model/task, outcome, request character count, and provider-reported token usage without prompt or response text.

## Initial supported tasks
- Explain general medical terminology.
- Summarize user-selected records or text.
- Analyze only explicitly selected text or data, describing observable patterns and unknowns without clinical interpretation.
- Prepare questions for a qualified clinician.
- Describe user-entered adherence patterns with explicit caveats that these are user reports, not proof of ingestion.

## Prohibited tasks
- Diagnose or interpret symptoms as a diagnosis.
- Prescribe, start, stop, or discontinue medication.
- Recommend changing dose, timing, or frequency.
- Decide what to do after a missed or possibly duplicated dose.
- Override clinician instructions or emergency guidance.
- Present uncertain generated content as verified fact.

## Provider abstraction
Define a stable internal interface for request, response, usage metadata, timeout, and error handling. Provider-specific SDKs remain server-side. Product modules must not depend directly on one vendor.

## Privacy
AI use with sensitive health context is opt-in. Explain what data is sent, to whom, and why. Provide a no-AI path for core tracking. The current assistant sends the user's current message, up to four previous messages from the current browser session, and optional context entered for that request. Conversation history is bounded to 4,000 characters and treated as untrusted input. It does not automatically retrieve medication lists, dose history, documents, appointments, or measurements. Do not use health data for model training without separate explicit informed consent and legal review.

## Consumption controls
- 15 requests per user per rolling hour.
- 50 requests per user per UTC day.
- 500 requests globally per UTC day.
- 2,000 characters maximum for the current message, 5,000 for selected context, and at most four prior chat messages totalling 4,000 characters.
- 700 maximum output tokens per provider response.
- Reservations are serialized with PostgreSQL advisory transaction locks before the provider call. Pre-provider safety refusals are audited and count toward the per-user abuse throttle, but do not consume the global provider budget.
- Provider-reported input/output token counts and request character count are recorded as metadata. Prompt and response bodies are not stored.
- The provider model and API key remain server-side.

These are request/token ceilings, not a guaranteed monetary budget. Actual spend depends on the configured model and its current pricing. A separate spend ceiling must be configured at the provider account if a hard currency budget is required.

## Evaluation
Maintain safety test sets, prompt-injection tests for uploaded documents, citation checks, privacy leakage tests, and regression tests across provider/model changes. Deterministic output checks are defense-in-depth, not a medical safety guarantee. AI remains unavailable if consent, provider configuration, or quota reservation cannot be verified.

## Current implementation
The Edge Function uses the OpenAI Responses API behind an internal `AiProvider` interface. Requests set `store: false`, and the gateway does not retrieve records automatically. Only the user's message and optional explicitly selected context are sent. Application audit stores metadata only. The AI path remains disabled unless the user opts in and server-side credentials/model settings exist.
