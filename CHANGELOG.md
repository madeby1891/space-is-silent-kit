# Changelog

## 2026-12-23

- `format/types.ts` says what a brow number is: how high the brow sits above its own eye, in eye-spans. A relaxed face has about 0.2 to 0.3, each signer their own, so read it only against `Neutral.brow`. The old text said it ran from -1 to 1. If you wrote brows by that text, they are about ten times too strong.
- `format/types.ts` also names the 21 angles of a hand and the hand's own axes, and says how a take marks the signer's resting face.
- `sign-speak/browser/`: the game's code as it runs today. Sign-Speak saying its minutes are used up is told apart from the daily limit, and a call that is stopped while it is being set up sends nothing more.
- `example/lines/`: each frame carries the time of the picture it was read from. Every third one was 7 ms off, a fifth of a frame.
- `BUILT_FROM` names the commit these files were copied from.
- `README.md`: Pack Studio has a page of its own.

## 2026-12-19

- Added the partner program (`docs/PARTNERS.md`): how a pack or an avatar comes to be offered to every player.
- Added the pack format specification (`docs/PACK-FORMAT.md`) and `tools/check-pack.ts`, which checks a pack folder from the command line.
- The checker in `format/packs.ts` is stricter. It bounds the number of frames and the length of a line, requires every number to be finite, and checks the shape of hands, arms and face in every frame. Packs made with Pack Studio pass unchanged.
- Added `SECURITY.md` and `CONTRIBUTING.md`.

## 2026-12-19, first publication

- The crew's script, the pack and motion formats with the checker, an example pack, and the game's Sign-Speak code.
