# Contributing

## Local development
1. Install Node.js 22 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` only when a feature requires public client configuration.
4. Run `npm run dev`.

## Required checks
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

## Safety and privacy
Never commit credentials, real health records, screenshots containing personal information, or production data. Do not implement medication dosing advice. Changes to security boundaries or health-data handling require tests and documentation.
