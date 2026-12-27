# Changelog

## 2026-12-26

- `format/types.ts` explains `Clip`, one line of a pack, and says what each field of a frame means. The fields themselves are the same: packs already made play as before.
- An arm may carry `touch`, how surely the hand touches the face. The checker in `format/packs.ts` takes a number from 0 to 1.
- The partner program is in early access, and its terms are agreed with each partner (`docs/PARTNERS.md`).
- The repository starts again from here, with the files as they are today.

## 2026-12-23

- `format/types.ts` says what a brow number is: how high the brow sits above its own eye, in eye-spans. A relaxed face has about 0.2 to 0.3, each signer their own, so read it only against `Neutral.brow`. The old text said it ran from -1 to 1. If you wrote brows by that text, they are about ten times too strong.
- `format/types.ts` also names the 21 angles of a hand and the hand's own axes.
- `example/lines/`: the times of the frames are exact now. Some were a few milliseconds off.

## 2026-12-19

- First publication: the crew's script, the pack and motion formats with the checker, an example pack, and the game's Sign-Speak code.
- The partner program (`docs/PARTNERS.md`), the pack format specification (`docs/PACK-FORMAT.md`) and `tools/check-pack.ts`, which checks a pack folder from the command line.
