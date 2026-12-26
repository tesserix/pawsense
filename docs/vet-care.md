# Vet AI and nearby veterinary care

The veterinary intake agent prepares owners for a consultation. It has no licensing, patient examination, prescription authority or clinical validation. A clinic’s Google category, rating and opening hours do not establish emergency capability, quality of care or species expertise. Call first.

## Data flow

1. A signed-in owner selects one pet. The Rust API resolves its species under PostgreSQL row-level security. Chat accepts up to four answers and one optional JPEG. An emergency phrase can trigger guidance directly on the device. This check cannot catch every emergency.
2. At task startup the PawSense runtime role lists one versioned S3 prefix and reads a reference pack. The API image contains the expected SHA-256 checksum. An unavailable or invalid pack disables reference enrichment. The ordinary safety guidance remains available. Check the startup log for the verification event after every rollout.
3. The ADK intake agent retrieves species-specific excerpts using symptom keywords, sends them with the current answers through Solo, and validates the resulting topic, urgency and question against an allowlist. The application selects follow-up wording, guidance and citations from reviewed data. A source link identifies relevant background, never a clinician’s endorsement or proof of diagnosis.
4. Clinic discovery uses a separate authenticated endpoint. Google Places receives location or area search parameters. The model receives neither through this endpoint. Google Maps handles directions. The app does not save conversations or locations in the product database. Provider retention policies still apply.

The API permits 24 chat turns and 12 clinic searches per owner per hour. The directory returns up to 20 results. Nearby search uses a 30 km circle. Emergency search uses an open-now text query with a location bias. Distance is measured directly from the device coordinates, without a route or traffic estimate. Manual area searches omit distances when coordinates are unavailable.

## Updating the reference library

Review the source, publication date, corrections, access rights, species and relevance. Prefer veterinary consensus papers, regulators and specialist organizations. Record original summaries and links in `api/references/library.json`. The initial release used public patient education material and research metadata or abstracts. It is a curated starting set. It does not include full copyrighted papers or a national prescribing formulary. Medication lists flag potential exposures and distinguish prescription questions. They are neither exhaustive nor prescribing instructions.

Run the Veterinary reference library workflow on the approved main revision. Its Terraform plan rejects deletions. The publisher writes one content-addressed object and compares the downloaded copy. Release the same reference pack in the API image after publication. Check both task startup messages and a signed-in example with the expected citation. Old releases remain addressable by their own digest. The API does not ingest arbitrary URLs, owner attachments or unverified updates into this library.

The reusable module in `infra/library/modules/reference_library` accepts an explicit bucket, reader role ARN and literal prefix. The root configuration pins the account and region. The bootstrap stack grants the existing GitHub OIDC deployment role scoped publishing and state-lock permissions. Use separate names, roles, state keys and permission boundaries for additional products or environments. The role that reads references needs no write permissions.

## Operational dependencies

The Google Places credential is held in AWS Secrets Manager and restricted to the Places API and the production egress IP. A NAT IP change must include an approved restriction update and a live clinic lookup. No secrets belong in the mobile bundle. Escalate missing Google results through the Maps fallback. An unavailable intake service should never delay an emergency call.

## Veterinary assessment v2

The intake agent can suggest up to three possible causes. Each requires a short phrase from an owner answer. The API matches that phrase to the selected topic, species and supported signs. The app shows application-authored explanations and safe next steps. It never displays the generated quote. A photo alone cannot establish a cause. The sign and negation rules are limited to English and can miss context. A veterinarian must confirm the assessment and any medication decision.

Deploy the matching Solo contract before the API. Keep the two copies of `pawsense-vet-v2.json` identical. The v2 text route defaults to Bedrock GPT-OSS 120B in Mumbai. Vertex Gemini 3.5 Flash in Mumbai handles attached photos and transient text failures (timeout, HTTP 503 or 504). Authorization and quota failures stop the call. The Sonnet 5.6 India inference profile requires verified account access. Its Terraform switch defaults to off. Confirm successful inference and review the IAM plan before enabling it.

In a direct synthetic comparison, both available providers passed eight structure and category checks covering ear irritation, grass exposure, dark debris, allergy, urinary and breathing emergencies, bloat and a medication request. This small check measures neither clinical accuracy nor live gateway reliability. Real Sonnet requests were denied despite an active inference profile. Verify the actual provider using gateway request metadata and repeat a signed-in multi-turn case after deployment. Never log owner answers or attachments.
