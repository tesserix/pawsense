# Feasibility and rollout

Review of PawSense v1.0, 25 December 2026, sections 1–10 and appendix.

## Decision

Proceed with recording usability and research. Hold interpretation claims, paid subscriptions and production capture. An owner can test a microphone today. Establishing what a sound implies about an animal needs independently labelled observations. A bark when a visitor arrives can correlate with a doorbell or a particular household. Classifying that recording correctly does not prove the model recognises fear, play or intent.

The requested Expo, Rust and AWS stack replaces the proposed Flutter, Go and GKE stack. Keep one API and a separate worker when inference is validated. The first experiment needs neither a streaming platform nor an LLM.

A [peer-reviewed dog bark study](https://doi.org/10.1007/s10071-007-0129-9) used more than 6,000 barks across six situations. It reported 43% situation classification and 52% individual identification. These results support testing for an acoustic signal and warn that identity can confound context. Neither number is a PawSense benchmark or directly comparable with the proposed macro F1 gates.

## Evidence to collect

1. Recruit consenting dog and cat households with rights for the intended commercial use. Record multiple sessions per animal across rooms, devices, ages and breeds. Include speech, silence, TV, mixed animals, unfamiliar species and microphone clipping as negatives. Do not include identifiable bystanders. Record device and environment separately so nuisance cues can be tested.
2. Define observable events first. Two independent reviewers label sound type, visible behaviour and context separately. Allow unknown, record agreement and adjudicate disagreement. An owner's later observation is feedback with provenance. Keep it out of the gold labels until reviewed.
3. Freeze a household-disjoint test set before feature selection. Keep all overlapping windows, duplicates and augmented copies together. Compare majority, context-only, background-only, audio-only and audio plus context on identical splits. Use an embedding baseline such as [YAMNet](https://www.tensorflow.org/hub/tutorials/yamnet) after rights review. Its event classes alone cannot establish behavioural state.
4. Predefine the smallest useful lift with reviewers. Estimate sample size from a pilot using between-household variance. Bootstrap paired differences by household. Require the lower confidence bound to beat context-only by the agreed margin. Report per-species results, worst cohorts, confusion, abstention coverage, calibration curves, false rejects and latency. Stop if gain disappears after removing background cues.
5. The PDF proposes macro F1 ≥0.85 for vocalisations and ≥0.75 for behaviour, unknown recall ≥95%, valid responses ≥99.9%, grounded explanations ≥95% and p95 analysis within five seconds after upload. None has been demonstrated. Measure total owner wait separately. Even 59 independent negatives with zero misses only just support a one-sided 95% lower recall bound of 95%. Multiple clips from one pet cannot be counted as independent.

[CatMeows](https://zenodo.org/records/4008297) lists CC BY-NC 4.0 and 440 clips from 21 cats in two breeds and three elicited contexts. Exclude from commercial development without additional permission. It provides no dog evidence and cannot establish general emotional validity.

## Delivery gates

| Scope | Acceptance evidence still needed |
| --- | --- |
| Accounts and profiles, FR-001–004 | Exercise real sign-in, recovery, Apple, Google and passkey settings, session expiry, account switching and concurrent edits. Add routines, age and characteristics to the UI. Verify owner isolation through HTTP as well as SQL. |
| Audio, FR-005–012 | Test on physical iPhone and Android hardware with revoked permission, interrupted calls and noisy rooms. Support import, explicit recording consent and separate revocable training consent. Validate decoded duration, type, checksum and size server-side. Confirm cleanup on crash and restart. |
| Analysis, FR-015–021 | Persist owner-scoped jobs and a transactional outbox. Use an owner plus idempotency key and request hash. Queue only validated uploads. Bound retries and deadlines, support cancellation and restart. Show evidence, alternatives and uncertainty only after calibration. Return inconclusive on unknown signals or invalid output. |
| Commercial and operational, FR-028 and FR-032 onward | Verify store receipts server-side, quotas, administrator separation, model registry, evaluation reports, incident response, export and erasure. Test unsafe-result reporting, accessibility, offline recovery and retention before release. |
| Later phases | Add video only after measured lift. Evaluate personalisation prospectively and separate family grants from ownership. Defer continuous recording and connected hardware. |

## AWS production design

Reuse the existing production VPC with dedicated private subnets across two zones. The database gets its own subnet group, security group, encrypted multi-AZ PostgreSQL instance and pawsense database. Never share a database user with another product. Keep production values in the private infrastructure owner. Reserve CIDRs there and check routes before applying. No public database endpoint. Restore a backup into an isolated environment and exercise a single-owner export before customer data.

Run the Rust image behind a TLS load balancer with bounded traffic, health probes and an API-only security group. Scope an OpenBao reader to the PawSense production path. Separate migration authority. Do not inject secrets into mobile builds. Monitor denial rates, connection saturation, queue age and p95 without logging access tokens, profile content or audio.

For a future upload, authorize the pet before issuing a short-lived object URL. Use private encrypted storage, an opaque object key and an owner/pet composite foreign key. Recheck ownership on every read, job, feedback and delete. Revoke access synchronously on deletion and reconcile objects, jobs, derived features, indexes and training eligibility. The proposed 30-day raw retention needs explicit review. The current trial has no cloud media retention.

## External beta

Use an Apple team with the bundle ID registered, an App Store Connect record and a linked EAS project. Configure the protected testflight environment with EXPO_OWNER, EAS_PROJECT_ID and ASC_APP_ID. Provision a narrowly scoped EXPO_TOKEN through approved secret delivery. Configure EAS signing and App Store Connect submission credentials outside Git. Require a green commit, privacy review, icon, support and privacy URLs, app encryption answers, beta notes, contact and review access before manual dispatch.

Verify the signed archive and processing in App Store Connect. Create an internal group first, then an external group, add the build and submit for Beta App Review. Enable a capped public link only after approval. Test cold install, permissions, two accounts, profile switching, deletion and expired sessions. Check the [Android target policy](https://developer.android.com/google/play/requirements/target-sdk) at submission. The initial debug binary targets API 36 and supports API 24 onward. Android internal testing separately requires a signed AAB and Play Console configuration.

References: [Apple SDK requirements](https://developer.apple.com/news/upcoming-requirements/), [external testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/), [Expo SDK](https://docs.expo.dev/versions/latest/), [EAS Submit](https://docs.expo.dev/submit/ios/), [Cognito JWT validation](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-verifying-a-jwt.html), [RDS VPC placement](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html).
