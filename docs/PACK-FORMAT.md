# The pack format, version 1

A signing pack is one signing system's performance of the crew's script: `pack.json` and one file of motion for each line.

```
your-id.zip
  pack.json
  lines/
    hi-ray.json
    rb-count.json
    ...
```

A pack is data. It holds no code, no media and no links that the game follows.

## pack.json

| Field | Required | Rule |
|---|---|---|
| `format` | yes | `1` |
| `id` | yes | 2 to 32 lower-case letters, digits or hyphens, starting with a letter or digit. `sign-speak` is taken by the built-in pack. |
| `name` | yes | Shown to the player. At most 60 characters. |
| `credit` | yes | Who made the signing, and under what terms. At most 140 characters. |
| `language` | yes | The language signed. The script is written for ASL. At most 40 characters. |
| `url` | no | A page about the signing system. Must start with `https://`. |
| `version` | no | A positive whole number. Raise it when you send a new performance of the same pack. |

Text fields may not hold control characters or angle brackets.

## A line file

Each file under `lines/` is named after the id of its line in `script.json` and holds a `Clip`: the fields are in `format/types.ts`, with every one explained.

| Field | Rule |
|---|---|
| `poses` | 2 to 5,400 frames (`MirrorPose`), in time order |
| `spanMs` | The line's length in milliseconds. More than 0, at most 180,000 (three minutes) |
| `withHands` | How many frames have a hand. A line with none is refused |
| `neutral` | The signer's resting measurements |

In every frame:

- `t` is a time in milliseconds that never goes back.
- `torso` is 2 numbers. `head` is 4 numbers, or null.
- `arms` and `hands` each have `left` and `right`, each a pose or null when it is not seen.
- An arm may have `touch`, how surely the hand touches the face: a number from 0 to 1.
- A hand has `rot` (4 numbers), `angles` (exactly 21 joint angles) and `err`.
- `face` is null or the face scores. `brow` is null or 2 numbers.
- Every number is finite.

The checker stops at the first few problems in a line and reports each in a sentence.

## What the game does with a pack

1. Opens the zip with a limit on each file (16 MB) and on the whole pack (256 MB).
2. Runs `manifestProblems` on `pack.json` and `lineProblems` on every line (`format/packs.ts`). The same two functions are in this kit, with no dependencies.
3. Plays the lines that pass. For a pack you load yourself in Pack Studio, a line that is missing or refused is signed by the built-in pack. A pack listed for every player must pass whole.

Check a pack folder yourself before you zip it:

```
npx tsx tools/check-pack.ts path/to/your-pack
```

## Why lines start and end at rest

Lowering the hands is how a signer ends a thought. The game joins one line to the next at rest, so a line that starts or ends in the middle of a sign will show a jump. This is a rule of the language first and of the format second.

## Versions and compatibility

`format` is the version of this layout. A game that reads version 1 refuses any other number.

- Packs made for version 1 keep playing for as long as the game reads version 1. New optional fields may be added without a new number; a checker ignores fields it does not know.
- A change that would stop a version 1 pack from playing gets a new number, and the game will read both for a stated period.
- `version` in `pack.json` is yours: it numbers your own performances of the same pack.

Limits in the checker (frames, length, sizes) may be tightened only if every pack already listed still passes.
