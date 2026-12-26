# PawSense behaviour agent v2

PawSense offers visual observations and practical safety guidance. It has no clinical validation or veterinary accreditation. Six stills cannot establish emotion, measure breathing rate, review audio or rule out an emergency. Never delay veterinary care to collect a clip.

## How a reading works

The API checks account ownership, explicit consent, quota, duration and six bounded JPEGs. The verified pet record selects the species. The ADK service principal runs within the owner's tenant. The gateway receives a random run ID, product and agent identity, species instructions and the six images. Pet names, account IDs, histories and audio stay out of the model request.

The species contracts in `api/pawsense-v2.json` must match the copy in `aws-foundation/shared/agentgateway/runtime`. Deploy a compatible gateway before changing the API. Never widen an existing prompt in place during a rolling deployment.

The agent must report a single supported label and at least two distinct ordered frame numbers, or abstain with an empty list. Frame references are model assertions, not independent verification. Refusals, truncated output, conflicting fields and cross-species labels fail closed. The API supplies all owner-facing text from fixed guidance. No generated treatment, medication, dose or diagnosis reaches the user. The app displays emergency guidance even when offline.

## Reference material

- [VCA dog emergencies](https://vcahospitals.com/know-your-pet/emergencies-in-dogs) and [cat emergencies](https://vcahospitals.com/know-your-pet/emergencies-in-cats) informed the urgent advice.
- [VCA signs of illness in pet birds](https://vcahospitals.com/know-your-pet/recognizing-the-signs-of-illness-in-pet-birds) informed the avian safety checks.
- [RSPCA cat behaviour](https://www.rspca.org.uk/adviceandwelfare/pets/cats/behaviour/understanding) and [AKC dog body language](https://www.akc.org/expert-advice/advice/how-to-read-dog-body-language/) informed interpretation of posture and context.

These sources do not endorse PawSense. Before claiming behavioural accuracy, use an independently annotated, consented evaluation set covering each species, normal and urgent presentations, obscured views, multiple animals, misleading text and ambiguous motion. Track missed urgent signs, false alarms, abstentions and species-specific confusion separately. The hosted fixtures verify safety rules and transport behaviour, not classification accuracy.
