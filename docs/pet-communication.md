# Understand My Pet

Product and implementation plan · 26 December 2026 · Proposed, not released

## Decision

Build one experience for iOS and Android. Start with a dog owner asking “What did I just hear?” and earn the right to suggest context by testing against independent observations. A sound classifier can detect a bark. A bark alone cannot tell us whether a dog wants to play, is alarmed or needs help.

The first milestone is **Listen**. It should work offline on both platforms and identify supported sounds, explain when a recording is unclear and discard the recording. Keep the existing **Watch** and **Ask** flows available. Do not wait for new cloud model approvals to evaluate local audio.

## What works today

| Surface | Current behaviour | Evidence |
| --- | --- | --- |
| Record | The 5–30 second microphone test checks duration. A valid clip returns “inconclusive” and is removed on normal stop. No acoustic model runs. | [Recorder](../mobile/Recorder.tsx) and [duration policy](../mobile/clip.ts) |
| Body language | Choose a video up to 30 seconds. Preview six stills. With consent, send six JPEGs and species for visual analysis. The model receives neither audio nor continuous motion. | [Observation](../mobile/Observation.tsx) and [agent contract](behaviour-agent.md) |
| Vet AI | Owner-scoped chat can ask follow-up questions and accept an optional photo. Emergency guidance can appear locally. | [Veterinary care](vet-care.md) |
| Android | The shared Expo project builds an ARM64 debug APK. The hosted job assembles it and inspects the manifest. It does not install, launch or exercise the app. | [Successful Android job on main](https://github.com/tesserix/pawsense/actions/runs/51908647674/job/160488542669) and [workflow](../.github/workflows/check.yml) |

The Australian [Human To Dog Bark Translator listing](https://apps.apple.com/au/app/human-to-dog-bark-translator/id6449633191) and [developer privacy notice](https://dog.andyrgb.com/privacy) describe on-device recording, playful captions, history and widgets. These are product references. They provide no independent measure of behavioural accuracy. PawSense should make the observation, uncertainty and next action visible before any playful caption.

## Owner experience

Use the existing compact Fe3dr controls. Show the selected pet and one primary action. Let owners switch pets before recording. Never silently assign a recording to a newly selected pet.

| Mode | Owner action | Result |
| --- | --- | --- |
| Listen | Tap Record, capture a short sound, then stop. | Detected event and timing, or a useful retry reason such as “Too much background noise.” |
| Watch | Choose a clip and review exactly what will be shared. | Visible cues, changes over time when available, and a possible explanation with an alternative. Label the existing mode “Six images only”. |
| Observe | Pick a photo. | Describe visible posture only. A still cannot show tail movement, duration or vocalisation. |
| Ask | Add what happened just beforehand. | One relevant missing question at a time. Offer Vet AI for health concerns after confirmation. |

### Example result for Yoda

> **Yoda may be inviting play**
>
> I heard three short barks. Yoda lowered his front legs, kept his rear raised and moved loosely toward a toy.
>
> Excitement about the toy could also explain the barking. If he stays relaxed, offer the toy and let him choose whether to approach.
>
> **What happened next?** Played · Walked away · Something else · Unsure

Illustrative future combined result. Show only cues supported by this recording. On sound alone, stop at “I heard three short barks” and ask what happened around Yoda. If the posture is stiff or the pet retreats, give space. Never prompt an owner to approach a growling animal, provoke a reaction or play a distress sound. Show emergency guidance before any recording prompt. Never require another clip to seek care.

With opt-in history, compare like situations for the same pet. Show the number of confirmed examples and a date range. A single report is an anecdote. “Played afterwards” records an outcome, not proof of intent. Suppress percentages and confidence labels until calibrated on independent data.

## Implementation order

Each row is a separately reviewable change. Start with a failing behavioural test in hosted CI. Keep new capabilities off by default until their acceptance criteria pass.

| Step | Work and dependencies | Acceptance evidence |
| --- | --- | --- |
| 0. Baseline | Exercise the current signed-in journey on both operating systems using a test owner and two pets. Verify the Android callback and session restoration before adding native dependencies. | Record device, OS, build, permission state and pass/fail for the checklist below. Establish a baseline for latency and memory. |
| 1. Listen | Add a shared sound-event contract, a local inference adapter for each platform and a quality check in the recorder. Start with dog bark, other sound and unknown. Evaluate whine, growl and howl separately. | A clear labelled bark produces a time range. Silence, speech, overlapping pets and unsupported species never become a confident interpretation. Test in airplane mode. Verify cleanup and zero audio uploads. |
| 2. Observe and Watch | Reuse the six-frame preview for existing users. Add a single-photo path with its own evidence rules. Evaluate synchronized local sound and motion, then a separately consented video route against the same clips. | Show whether the result used a photo, stills, local sound or full video. Contradictory signals cause abstention. Show measurable improvement over stills before enabling a more expensive route. |
| 3. Ask | Combine validated cues with owner-supplied context. Track answered facts such as side, onset, trigger and severity. Pass only an owner-approved summary to Vet AI. | If the owner already said “left ear”, ask about smell or discharge without repeating the side question. Emergency signs interrupt the flow. A declined handoff sends nothing. |
| 4. Personal history | Add optional saved summaries, outcome feedback, correction and deletion. Require an approved schema migration before cloud persistence. | Two owners with pets named Yoda cannot read or change each other’s entries. Two pets of one owner never share baselines. Repeated submissions do not duplicate feedback. |
| 5. Convenience | Add foreground auto-listen with an explicit stop control and time limit. Consider iOS widgets and Android app widgets that open Listen. Offer a redacted share card via the system share sheet. | Locking or backgrounding stops the microphone. Widgets never silently record. No audio, location, account ID or private health history on a shared card. |
| 6. Specialist models | Only after rights and consent review, evaluate fine-tuning against the frozen baseline. Add cat meow, hiss and purr as independent tasks. Evaluate birds by species and call type. | Publish a per-species evaluation, known failures and rollback criteria. Unsupported pets retain basic capture and guidance without a guessed label. |

## Mobile implementation

Use a common TypeScript interface behind the existing Expo recorder. Keep native code behind platform-specific modules and build with Expo prebuild in hosted CI. Expo Go cannot be assumed to include custom modules.

| Concern | iOS | Android |
| --- | --- | --- |
| Audio | Benchmark Apple SoundAnalysis and Core ML. Check the available labels on each supported OS. | Benchmark LiteRT with a compatible audio classifier such as YAMNet. Use a native module or compatible task library. Confirm model and label licences before bundling. |
| Comparable results | Evaluate the same licensed model exported for Core ML when possible. | Use the same preprocessing, class mapping, test fixtures and versioned thresholds. Treat missing labels as unsupported. |
| Visual cues | Evaluate Vision animal pose where available. | Evaluate a validated animal landmark model or use the current six-frame path. Human pose landmarks are unsuitable. |
| Device controls | Handle microphone permission, route changes and audio interruptions. | Handle runtime microphone permission, one-time grants, system microphone toggle, audio focus, Back and process death. |
| Identity | Verify device-only session restoration. | Verify Expo SecureStore backed by Android Keystore, backup exclusion and reauthentication after reinstall. |

### First engineering tickets

1. **Shared policy** — Add sound-event types and tests beside `mobile/clip.ts`. Keep duration validation separate from inference. Define `kind`, `startMs`, `endMs`, `quality`, `modelVersion` and an optional calibrated score. Reject non-finite scores, overlapping duplicate detections and timestamps outside the clip. Distinguish “no supported sound”, “unclear”, “unavailable” and “permission denied”.
2. **Device adapters** — Compare a short-lived local file decoded after stop with a native audio buffer. Use one microphone owner. Downmix and resample to each model’s declared input format, merge adjacent windows and release buffers on stop. Do not count adjacent windows as separate barks. Suppress uncertain output when TV sound, speech or another animal could be the source.
3. **Recorder and result card** — In [Recorder.tsx](../mobile/Recorder.tsx), run inference before deleting the clip. Cover manual and automatic stop, cancel, interruption, index changes, account switch, crash recovery and navigation away. Bind the job to owner, pet UUID and a recording ID. Ignore late results after any change. Clean temporary files on every exit and sweep abandoned files on launch. Keep the local-only privacy promise.
4. **Evidence and fallback** — Add shared fixtures for silence, speech, clipped sound, distant barking, a doorbell with no dog, a clear bark and simultaneous pets. Compare native output on identical fixtures and actual device recordings. If the model is missing or the phone lacks resources, report analysis unavailable and offer Watch or Ask. Never silently send sound to the cloud.

## Cloud, privacy and personalisation

- Preserve the existing observation API and versioned [Solo contract](behaviour-agent.md). Start Listen without a backend change. For combined analysis, introduce a separate versioned request under the authenticated pet resource. Deploy compatible gateway validation before enabling the Rust API and mobile flag. Older clients keep their existing behaviour.
- Verify ownership server-side on every read and write. Derive species from the stored pet. Treat client events, captions and text in media as untrusted. Require ordered timestamps and valid evidence references. A refusal, unsupported label or incomplete reply cannot be turned into a positive result.
- For video, show duration, audio inclusion, processing location and deletion policy before upload. Offer mute and stills-only choices. Enforce decoded duration, codec, byte and pixel limits server-side, strip metadata and reject malformed media. Keep any staging private, encrypted and short-lived with deletion on completion and expiry after failures. No raw clips in logs or the veterinary reference library.
- Keep provider identity inside the gateway. Use the existing AWS role and Google Workload Identity Federation. No provider keys in the app. Evaluate Gemini and Bedrock video candidates only after confirming model access, supported inputs, price and India-only processing. A catalog entry or sales request is insufficient. No automatic global fallback.
- Use a per-owner request budget, bounded concurrent jobs, idempotency keys and a timeout. Retry transient failures at most once within the consented route and budget. Never retry refusals or authorization failures through another provider. Preserve the local result when remote processing fails.
- Separate consent to analyze, save a summary, share and contribute to research. Default to no saved media and no training. Store only opted-in structured events, context, observed outcome, model version and time under the verified owner and pet. Enforce row-level access, allow corrections and deletion, and recompute baselines after removal. Exclude social graph and sale listings from private analysis.

## Android and iOS release checklist

| Test | Required outcome |
| --- | --- |
| Fresh install and relaunch | Configured real Google login returns through the app callback, session restores, logout clears it and a second owner sees no prior data. Demo behaviour is tested separately. |
| Device coverage | Use hosted CI for builds and hosted device tests. Include a physical iPhone and at least a lower-memory and a recent Android device. Use emulators for UI checks. Validate microphone quality on physical hardware. |
| Permissions and interruption | Deny, revoke, interrupt with a call, unplug a headset, background, lock, rotate where supported and kill the process. No stuck microphone, stale result or retained temporary clip. |
| Timing and codecs | Test just below 5 seconds, exactly 5 and 30 seconds and above 30 for audio. Test a gallery MP4, rotated video, unsupported codec, missing duration and an Android content URI. Reject invalid media without crashing. |
| Safety and accessibility | Test offline emergency guidance, no network, slow responses, TalkBack, VoiceOver, large text, Android Back and small screens. Screen readers announce capture state and result. |
| Distribution | The current hosted Android job builds a debug APK. A standalone Android release requires configured auth, signing, an AAB and a separate Play testing decision. No store submission is part of this plan. |

## Evaluation and rollout

Use the [existing research gates](validation.md#evidence-to-collect) as proposed targets, not current performance. Freeze a household-disjoint test set before tuning. Have independent reviewers label observable events, the setting and visible safety cues separately. Record disagreements. Compare context only, background only, audio only, six stills and combined inputs on the same examples. Hold out devices and homes to catch microphone and environment bias.

Report per-class precision and recall, macro F1, false alerts, unknown recall, safety misses, abstention, p95 time from Stop to result, battery and memory by platform and species. Compare performance on unseen pets with personalisation on later recordings from known pets. Do not use owner agreement as clinical validation. Record denominator and uncertainty for every metric.

Release by platform and species behind independent switches. Block promotion for cross-owner access, unconsented transfer, unsafe reassurance or serious device regressions. Keep a tested switch back to the microphone test and six-frame mode. Any production rollout or migration needs separate approval.

## Evidence and implementation references

- [Bark context classification](https://doi.org/10.1007/s10071-007-0129-9) and [speech embeddings for dog barks](https://arxiv.org/abs/2404.18739) motivate testing context and identity separately.
- [Cat vocalisation classification](https://doi.org/10.3390/ani9080543) supports testing narrow contexts with species-specific labels.
- [Apple SoundAnalysis](https://developer.apple.com/documentation/soundanalysis) and [Google YAMNet](https://www.tensorflow.org/hub/tutorials/yamnet) are starting points for local event detection. Neither establishes a pet’s intentions.
