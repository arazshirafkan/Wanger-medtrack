# AI Architecture and Safety

## Goal
Provide informational assistance while keeping AI optional, replaceable, auditable, and isolated from clinical decision-making.

## Components
- AI Gateway: provider-neutral server-side interface.
- Authentication and authorization: verify user and resource access.
- Context Builder: retrieve only records selected and authorized for the current task.
- Data minimization: omit unnecessary identifiers.
- Retrieval: use approved, attributable sources with source dates.
- Safety policy: reject diagnosis, prescribing, dose changes, and catch-up dosing instructions.
- Output validator: enforce response shape and required limitations.
- Audit: record provider/model/version, task category, timestamp, and outcome without unnecessary prompt content.

## Initial supported tasks
Explain terminology; summarize user-selected records; explain what a lab test generally measures without diagnosing; prepare clinician questions; find and summarize approved medication information with citations; describe user-entered adherence patterns without clinical conclusions.

## Prohibited tasks
Diagnose; prescribe or discontinue medication; recommend changing dose, timing, or frequency; decide what to do after a missed or possibly duplicated dose; override clinician instructions or emergency guidance; present uncertain generated content as verified fact.

## Provider abstraction
Define a stable internal interface for request, response, usage metadata, timeout, and error handling. Provider-specific SDKs remain server-side. Product modules must not depend directly on one vendor.

## Privacy
AI use with sensitive health context is opt-in. Explain what data is sent, to whom, and why. Provide a no-AI path for core tracking. Do not use health data for model training without separate explicit informed consent and legal review.

## Evaluation
Maintain safety test sets, prompt-injection tests for uploaded documents, citation checks, privacy leakage tests, and regression tests across provider/model changes. AI features remain disabled in production until evaluations pass.


## Current implementation
The first deployed-code candidate uses the OpenAI Responses API behind an internal `AiProvider` interface. Requests set `store: false`, and the gateway does not retrieve records automatically. Only the user's message and optional explicitly selected context are sent. Application audit stores metadata only. The AI path remains disabled unless the user opts in and server-side credentials/model settings exist.
