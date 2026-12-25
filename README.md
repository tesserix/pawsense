# PawSense

PawSense is a research prototype for dog and cat owners. The device preview supports multiple temporary pet profiles and a 5–30 second microphone test. It discards the clip on normal stop. It cannot infer emotion, diagnose illness or translate pet sounds.

[Product review and release plan](docs/validation.md) · [Hosted checks](https://github.com/tesserix/pawsense/actions/workflows/check.yml)

## Accounts

One signed-in account owns zero or more pets. Each profile has an independent UUID. Two pets can share a name. The app starts with an empty in-memory session and keeps the access token only for that session. The preview uses no account or server. Ending it discards its profiles.

The Expo app uses a subset of fe3dr customer design tokens. Configure EXPO_PUBLIC_API_URL, EXPO_PUBLIC_CLIENT_ID and EXPO_PUBLIC_COGNITO_DOMAIN in the EAS environment. Use HTTPS origins without a trailing slash. Register pawsense://callback for authorization code with PKCE on a dedicated Cognito public client. No mobile client secret. Without configuration only preview is available. Local sign-out clears the app state. Hosted browser SSO may still be active.

## API

The Rust service binds port 8080. GET /health returns 204. POST /v1/recordings/preflight accepts only species and duration_ms and reports analysis unavailable. It never accepts audio. The mobile microphone test runs independently on device.

GET and POST /v1/pets list and create profiles. PUT and DELETE /v1/pets/{id} replace or remove a profile. The API validates a Cognito access token against an operator-pinned JWKS and issuer, checks the client and token use, then sets transaction-local ownership from the subject. No caller-supplied owner is accepted. Unknown or inaccessible IDs return 404. Use one immutable pool per environment. A pool change needs an explicit identity migration.

Configure COGNITO_ISSUER, COGNITO_CLIENT_ID, COGNITO_JWKS and DATABASE_URL at runtime. Refresh the pinned public keys on signing-key changes. Use verified TLS and a dedicated non-owner runtime role without superuser, BYPASSRLS, schema creation or migration permissions. Grant only SELECT, INSERT, UPDATE, DELETE on pets. The SQL file is a proposed migration and never runs on service startup.

## Delivery

GitHub Actions checks mobile compatibility and types, compiles native targets, checks Rust, and tests tenant isolation on disposable PostgreSQL. Signed builds use the manual TestFlight workflow. Never put credentials, recordings, private design documents or production identifiers in this public repository.
