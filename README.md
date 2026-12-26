# PawSense

PawSense is a research prototype for dog and cat owners. The local build supports Apple and Google demo accounts, unique username setup, multiple temporary pet profiles and a 5–30 second microphone test. It discards the clip on normal stop. It cannot infer emotion, diagnose illness or translate pet sounds.

[Pet communication roadmap and iOS/Android implementation plan](docs/pet-communication.md) · [Product review and release plan](docs/validation.md) · [Listen preview and AWS limits](docs/listen-preview.md) · [Hosted checks](https://github.com/tesserix/pawsense/actions/workflows/check.yml)

## Accounts

One signed-in account owns zero or more pets. Each profile has an independent UUID. Two pets can share a name. The iOS app stores only the refresh grant, provider and owner identifier in device-only Keychain storage accessible when unlocked. Access tokens stay in memory. On relaunch, the app requests a fresh token and verifies the same owner with Cognito. A temporary network failure offers a retry. Expired grants and sign-out clear the saved session. In development only, the two provider buttons select independent, in-memory demo accounts. Signing out preserves that account’s profiles until the JavaScript process reloads. Release builds require real sign-in and cannot enter a demo session.

The Expo app uses a subset of fe3dr customer design tokens. Configure EXPO_PUBLIC_API_URL, EXPO_PUBLIC_CLIENT_ID and EXPO_PUBLIC_COGNITO_DOMAIN in the EAS environment. Use HTTPS origins without a trailing slash. Register pawsense://callback for authorization code with PKCE on a dedicated Cognito public client. No mobile client secret. Enable Google and SignInWithApple as federated providers and request only openid. Without configuration release sign-in is disabled. Local sign-out clears the app state. Hosted browser SSO may still be active.

Profiles support an optional birthday, breed, personality, favorite things, color and a session-only local picture. Photo paths never enter the API. Each pet gets an illustration if no photo is selected.

## API

The Rust service binds port 8080. GET /health returns 204. POST /v1/recordings/preflight accepts only species and duration_ms and reports analysis unavailable. It never accepts audio. The mobile microphone test runs independently on device.

GET /v1/account returns 204 until PUT /v1/account saves a username. Usernames are case-insensitive and accept 3–24 ASCII letters, digits or underscores with an alphanumeric first character. A taken name returns 409. The first successful claim is permanent. Exact retries succeed and changes, including capitalization, return 403. Existing owners choose a username without changing pet ownership. PawSense stores no customer email, photo, phone or provider token in its database. GET and POST /v1/pets list and create profiles. PUT and DELETE /v1/pets/{id} replace or remove a profile. The API validates a Cognito access token against an operator-pinned JWKS and issuer, checks the client and token use, then sets transaction-local ownership from the subject. No caller-supplied owner is accepted. Unknown or inaccessible IDs return 404. Use one immutable pool per environment. A pool change needs an explicit identity migration.

Configure COGNITO_ISSUER, COGNITO_CLIENT_ID, COGNITO_JWKS and DATABASE_URL at runtime. Refresh the pinned public keys on signing-key changes. Use verified TLS and a dedicated non-owner runtime role without superuser, BYPASSRLS, schema creation or migration permissions. Grant only SELECT, INSERT, UPDATE, DELETE on pets and SELECT, INSERT, UPDATE on accounts. The SQL migration runs in a private task and never runs on service startup.

## Delivery

GitHub Actions checks mobile compatibility and types, compiles native targets, checks Rust, and tests tenant isolation on disposable PostgreSQL. Signed builds use the manual TestFlight workflow. Never put credentials, recordings, private design documents or production identifiers in this public repository.

## Community demo

The local iOS and Android builds use two isolated mock owners on the same device. Choose a pet, open Community and use Share. An empty price shares for friendship only. A whole-dollar AUD price adds a demo listing. Sign out, switch providers and share a second pet to request friendship or offer privately. Return to the first account and open Inbox to approve or decline. Acceptance enables private notes. Hiding a pet removes its connections and messages. Sample profiles are read-only participants and cannot reply.

This is an in-memory prototype. Reloading resets all accounts and conversations. No real listing, payment, ownership transfer or cross-device delivery occurs. Release builds exclude the community entry point. See [marketplace safeguards](docs/community.md).

The simulator flows share one temporary session. Run profiles first, then profile-layout, personalize and community in that order. The tests use fictional people and pets.

## Friends feed

In the local demo, Home opens a feed for the selected pet. Join friends feed makes a limited discovery profile visible, then use Community to connect two pets. Accepted friends see each other's feed and can reply with suggestions. A sale conversation grants no feed access. Use Photo, Tip or Blog to compose and run the feed flow after the community simulation.

Authors can open the native share sheet for their own post text or photo. Compatible destinations depend on the installed apps. The app never auto-publishes, exports replies or embeds social tokens. Friends can still take screenshots. Sharing outside the app can create permanent copies. The prototype stores post data in memory and processed images in the app cache. For public release, add a server-side friendship check on every media read, image cleanup and moderation, report and block tools, and explicit controls over sharing older posts.

## Body language
From Profile, select Body language and review six stills from a video up to 30 seconds. Demo sessions stop at preview. A connected owner can consent to send the stills for a tentative interpretation and share the written summary. Audio stays on the device. See the [production prerequisites and validation plan](docs/production.md).


Pet origin is optional. The API accepts a country code and a region name from the same country. The app bundles [country-region-data](https://github.com/country-regions/country-region-data/tree/1f21157a8d4e184fcfe0e85b3e9cd773d8a08053) under its [MIT license](mobile/locations/LICENSE.txt). Breed suggestions are curated and allow custom entries. The API image uses the named Docker build context `--build-context locations=mobile/locations` from the repository root.

### On-device drafts

The iOS app saves an unfinished username, one new pet form and separate edits per existing pet in its private documents directory. Reopen the same form after signing in with the same account on that device. A draft does not reserve a username. Drafts include incomplete birthdays and selected photos, exclude access tokens, and are cleared after a successful save or explicit discard. Uninstalling the app removes local drafts. Demo accounts have a separate local namespace.
