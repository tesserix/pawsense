# Listen preview and paid request limits

This implementation is pending hosted verification. Nothing here grants permission to migrate or deploy.

## On-device audio

Set `EXPO_PUBLIC_LOCAL_LISTEN=true` at native build and JavaScript bundle time to opt in. Hosted native CI exercises the preview build. Keep the value unset in releases until the device evaluation in the [product plan](pet-communication.md) passes. This requires a new native build. The standalone Expo Go client lacks the module.

The dog recorder requests microphone access only after consent. It captures a temporary mono 16 kHz AAC file for up to 30 seconds. The app stops just before the platform timer, analyzes only valid recordings, removes the temporary file and attempts a sweep of its own abandoned files on launch. No audio, model output or pet identifier goes to an API. There is no passive listening. Cats, birds and non-preview builds retain the microphone test.

- iOS runs [SoundAnalysis](https://developer.apple.com/documentation/soundanalysis) on the local file. It declines analysis if the OS lacks a supported bark identifier.
- Android decodes the recording with MediaCodec and scores 960 ms windows at 480 ms intervals with LiteRT and Google's [YAMNet](https://ai.google.dev/edge/mediapipe/solutions/audio/audio_classifier) model. Preview builds use a pinned public object generation, expected length and Google object ETag. There is no runtime model download. Verify redistribution terms and notices before distribution.
- Both platforms pass time ranges and scores to [one policy](../mobile/clip.ts). A bark score of at least 0.75 is a provisional inclusion threshold. A speech score of 0.25 anywhere suppresses the result. These heuristics need calibration on both platforms. They cannot reliably exclude a TV, multiple animals or all speech. Intervals are approximate, not counts of individual barks. The app makes no claims about identity, emotion or intent.

## AWS cost controls

The Rust service reserves paid work in the existing RDS PostgreSQL database. Each operation has independent fixed-window counters shared by all ECS tasks. These are initial pilot values selected for cost control, subject to review against demand and billing data.

| Operation | Existing per owner per hour | Shared per minute | Shared per UTC day |
| --- | ---: | ---: | ---: |
| Six-frame observation | 6 | 6 | 300 |
| Vet chat turn | 24 | 24 | 1,500 |
| Nearby clinic search | 12 | 12 | 600 |
| Local Listen | No server call | — | — |

The API validates input and obtains an in-process concurrency permit first. It updates the owner's existing RLS-scoped allowance and the shared counter in one transaction. A denial returns HTTP 429 and rolls back both updates. Database errors fail closed. Commit precedes the provider call so slow inference does not hold a pool connection. Requests that fail downstream still consume allowance. The shared table holds at most three rows and contains no user data. The runtime role can execute the reservation function only and has no direct table grant.

The counters limit admitted requests, not dollars. Provider fallback, input length, output tokens and Places pricing affect the bill. A boundary can allow two bursts in quick succession. Monitor the ECS logs and provider billing with these limitations in mind. To inspect utilization with an authorized read-only database role, use the following query. Stale buckets represent zero usage for the current window.

```sql
SELECT kind, minute_start, minute_calls, day_start, day_calls
FROM public.paid_usage ORDER BY kind;
```

## Deployment order

1. Require hosted mobile tests, native builds with module packaging checks, Rust tests, isolation, disposable database contention and Docker checks. Test real bark, speech and interruption cases on physical devices before enabling Listen for users.
2. Review the caps and obtain separate approval for migration 005 and the API rollout. The existing migration task installs the additive schema, restricts execution to the runtime role and leaves the previous API compatible. The new server checks the function grant before listening. Deploying without the migration will prevent the new tasks from starting.
3. After approval, verify the exact image, schema task, ECS health, owner isolation and HTTP 429 behaviour. During mixed versions, old tasks do not enforce shared caps. A separately approved rollback to the previous API can leave the additive schema in place. Keep the mobile flag independent.
