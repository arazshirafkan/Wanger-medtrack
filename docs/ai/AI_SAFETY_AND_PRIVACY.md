# AI Assistant Safety and Privacy

## Supported use cases
- Explain general medical terminology in plain language.
- Summarize text the user explicitly selects and submits.
- Prepare questions for a qualified clinician.

## Prohibited use cases
- Diagnosis or interpretation of symptoms as a diagnosis.
- Prescribing, starting, stopping, or changing treatment.
- Dose calculation or advice about missed, late, duplicated, or uncertain doses.
- Emergency triage or suicide-risk assessment.

Requests that match prohibited patterns are blocked before the provider call. Outputs containing a narrow set of direct dose instructions are also blocked. These deterministic checks are defense-in-depth, not a medical safety guarantee. The assistant remains disabled unless the user explicitly enables AI processing.

## Data flow
1. The signed-in user submits a request.
2. The Edge Function verifies the user's Supabase session and checks `user_preferences.ai_enabled`.
3. Only the message and optional context explicitly entered by the user are sent to the provider. The function does not query medications, dose history, documents, or other health records.
4. The provider request uses the OpenAI Responses API with `store: false`.
5. Only provider/model/task/outcome metadata is written to `ai_request_audit`; prompt text and model output are not stored by this application.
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
- Maximum request size: 5,000 characters.
- Maximum selected context: 5,000 characters.
- Per-user rate limit: 15 requests per rolling hour.
- No browser-side direct provider calls.
- No web search, tools, or external retrieval in the first version.
- Every response must retain a visible medical disclaimer.
- If the provider is not configured, AI remains unavailable rather than falling back to an unreviewed provider.
