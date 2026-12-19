# Changelog

## 2026-12-19

- Added the partner program (`docs/PARTNERS.md`): how a pack or an avatar comes to be offered to every player.
- Added the pack format specification (`docs/PACK-FORMAT.md`) and `tools/check-pack.ts`, which checks a pack folder from the command line.
- The checker in `format/packs.ts` is stricter. It bounds the number of frames and the length of a line, requires every number to be finite, and checks the shape of hands, arms and face in every frame. Packs made with Pack Studio pass unchanged.
- Added `SECURITY.md` and `CONTRIBUTING.md`.

## 2026-12-19, first publication

- The crew's script, the pack and motion formats with the checker, an example pack, and the game's Sign-Speak code.
