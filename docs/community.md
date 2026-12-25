# Community and marketplace release gates

## Boundaries

Private pet records stay private by default. Sharing creates a limited snapshot with the display name, illustration, coat theme, species, breed and selected traits. Birthday, favorites, local photo URI, customer name, login identifiers and contact details are excluded. Republishing refreshes a snapshot. A pet-to-pet friendship grants no access to recording history or routines. A commercial offer and a friend request have independent states. Neither transfers custody or changes account ownership.

For production, never expose the app's demo owner identifiers or trust mobile state. Give published profiles opaque public IDs. Publish and unpublish under the verified owner's transaction. Bind each offer to the listing version and each friendship to a canonical pair of pet IDs. Enforce uniqueness on pending and accepted pairs, require both pets to be active and verify different owners. Only the recipient may accept or decline a pending request. A sender can withdraw it. Recheck participants and blocks for every message, media fetch and push notification. Disable reads immediately on revocation and remove queued deliveries. A request retry must replay the existing result. Reconcile erasure with evidence retention for reported abuse.

## Before opening real listings

- Confirm jurisdiction and allowed age for sellers and buyers. Obtain local animal welfare and marketplace review covering sale, adoption, advertising, seller registration, microchip disclosure, restricted animals, transport and consumer law. Validate required identifiers against the right authority before accepting a listing. Do not use the demo price field as a publication gate.
- Require verified sellers, proof of custody, current images with metadata removed, welfare information, fraud checks and human review. Limit discovery to a coarse region. Withhold home addresses, phone numbers, email and sensitive documents.
- Provide reporting, blocking, appeals, rate limits, moderation response times, abuse evidence controls and repeat-offender handling. Disallow advance-payment solicitations. Keep medical recommendations out of peer guidance and provide a path to qualified veterinary care.
- Test unauthorized access by a third owner, revoked consent, blocked participants, stale prices, concurrent acceptance, duplicated delivery, repeated reports and pet deletion. Include notification privacy and data export tests. Launch a moderated friendship pilot before considering any sale functionality.
