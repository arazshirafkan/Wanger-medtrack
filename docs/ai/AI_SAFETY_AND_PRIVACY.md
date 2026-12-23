# AI Assistant Safety and Privacy

## Supported use cases
- Explain general medical terminology in plain language.
- Summarize text the user explicitly selects and submits.
- Analyze only explicitly selected text or data, describing patterns and uncertainty without clinical interpretation.
- Prepare questions for a qualified clinician.

## Prohibited use cases
- Diagnosis or interpretation of symptoms as a diagnosis.
- Prescribing, starting, stopping, or changing treatment.
- Dose calculation or advice about missed, late, duplicated, or uncertain doses.
- Emergency triage or suicide-risk assessment.

Requests that match prohibited patterns are blocked before the provider call. The same safety gate is applied to both the request and its selected context. Outputs containing direct treatment or dose instructions are also blocked. These deterministic checks are defense-in-depth, not a medical safety guarantee. The assistant remains disabled unless the user explicitly enables AI processing.

## Data flow
1. The signed-in user submits a request.
2. The Edge Function verifies the user's Supabase session and checks `user_preferences.ai_enabled`.
3. The current message, up to four previous messages from the current browser session, and optional context explicitly entered by the user are sent to the provider. History is capped at 4,000 characters and is treated as untrusted input. The function does not query medications, dose history, documents, appointments, or other health records.
4. The provider request uses the OpenAI Responses API with `store: false`.
5. Only provider/model/task/outcome, request character count, and provider-reported token counts are written to `ai_request_audit`; prompt text and model output are not stored by this application.
6. The conversation remains in browser memory and disappears when the page is reloaded.

The `store: false` request setting is not a promise of zero provider-side retention or a substitute for reviewing the provider's current API data controls and terms. Users must be shown the provider disclosure before enabling AI.

## Provider architecture
The Edge Function depends on an internal `AiProvider` interface. The first adapter uses the OpenAI Responses API. Provider credentials and model selection are server-side environment variables. No provider key is sent to the browser. Additional providers must be separately reviewed for privacy, residency, security, and medical safety before implementation.

## Required Edge Function secrets
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `APP_ORIGIN` (exact browser origin, without a path)

Deploy the function with JWT verification enabled. Never place the service-role key or OpenAI key in GitHub variables, `VITE_*` variables, source files, or client bundles.

## Operational controls
- Maximum current message: 2,000 characters.
- Maximum selected context: 5,000 characters.
- Conversation history: at most four prior messages and 4,000 characters total.
- Per-user rate limit: 15 requests per rolling hour and 50 requests per UTC day.
- Global limit: 500 requests per UTC day across all users.
- Maximum provider output: 700 tokens per request.
- Reservations are atomic and serialized in PostgreSQL before a provider call; failed provider calls still consume a reservation. Pre-provider safety refusals count toward per-user request throttles but not the global provider budget.
- Provider-reported token usage and input character count are stored as metadata only.
- No browser-side direct provider calls.
- No web search, tools, or external retrieval in the first version.
- Every response must retain a visible medical disclaimer.
- If the provider is not configured, AI remains unavailable rather than falling back to an unreviewed provider.

Request limits reduce uncontrolled usage but do not represent a fixed monetary cap. Configure an independent spending limit in the provider account if a hard currency ceiling is required.
