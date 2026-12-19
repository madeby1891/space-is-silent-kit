# Contributing

This repository is the public kit for Space Is Silent: Mission Control. The game's own source and its Mirror engine are not here.

## What is welcome

- Corrections to the formats' documentation, with the case that showed the gap.
- A pack or a line that the checker accepts and the game plays badly, or one it refuses and should accept. Attach the file.
- Notes from making a pack with your own signer or system: what was unclear, what the requirements missed.

Open an issue first for anything larger. Changes to the pack or motion format need a version step (see `docs/PACK-FORMAT.md`), because packs already made must keep playing.

## Deaf engineering

Some rules in the formats and the requirements come from how sign language works, and they can look arbitrary to an engineer who does not sign. Examples: lines start and end with the hands at rest, because lowering the hands is how a signer ends a thought; the face is required beside the hands, because in ASL the face is grammar; a handshape is not smoothed toward "straight" or "curled", because one finger bent a little too far is a different letter.

If one of these rules is in your way, ask before working around it. A change to one of them needs a fluent signer to look at the result.

## Style

- Plain words. Say what a thing does and why.
- Signing is a language. It is never "input" or a "controller".
- Dates as 2026-12-19. No secrets, no real people's footage, no personal data in examples.

## Licence

By contributing you agree that your contribution is offered under this repository's licence (`LICENSE.md`).
