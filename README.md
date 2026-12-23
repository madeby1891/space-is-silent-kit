# Space Is Silent kit

Everything you need to make the Mission Control crew sign with your own signer, or to play the crew's signing on your own avatar.

- `script.json`: the 133 lines the crew signs, each with its id.
- `format/packs.ts`: the pack format and the checker (`manifestProblems`, `lineProblems`). No dependencies.
- `format/types.ts`: the motion format, with every field explained. `MirrorPose` is one frame.
- `example/`: a small pack, `pack.json` and two lines signed by Sign-Speak.
- `sign-speak/`: how the game uses Sign-Speak's API. See below.
- `docs/PACK-FORMAT.md`: the pack format, field by field, with its limits and its versioning.
- `tools/check-pack.ts`: checks a pack folder from the command line with the game's own checker.
- `docs/PARTNERS.md`: how a pack or an avatar comes to be offered to every player.
- `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`.
- `LICENSE.md`: the terms.
- `BUILT_FROM`: the commit of the game's own code these files were copied from.

## Make a pack

1. Have your signer perform each line of `script.json` on video. Name each video after its line: `hi-ray.mp4`.
2. Open Pack Studio: https://avatarwhosigns.com/build/pack-studio/
3. Say whose signing it is and choose the videos. They are read into motion in your browser. Nothing is uploaded.
4. Play the game with your pack, and download it as a zip to share.

If your system already produces body, hand and face motion, write the line files yourself (see `format/types.ts` and https://avatarwhosigns.com/build/motion/), zip them with a `pack.json`, and open the zip in Pack Studio.

## Check a pack

```
npx tsx tools/check-pack.ts example
```

It runs `manifestProblems` and `lineProblems` from `format/packs.ts`, the same two functions the game runs, and lists the lines of the script the pack does not have yet. It reads files and prints. It sends nothing.

## Be offered to every player

Anyone can make a pack, play it and share the zip. Having your pack or your avatar listed inside the game for every player is the partner program: you apply, the pack is reviewed and benched the same way as every other, and a Deaf native signer approves it before players see it. There is a review fee and a yearly listing fee. See `docs/PARTNERS.md`, or apply at https://avatarwhosigns.com/partners/

## How the game uses Sign-Speak

Space Is Silent: Mission Control was built for Sign-Speak's IRIS 5 Hackathon. These four files are the game's own code for the Sign-Speak API, copied as they run, with the address of the game's server replaced by a placeholder. They are here to be read. They are not a package you can install.

- `sign-speak/worker/realtime.ts`: the server side. It builds the request for a single-use secret (`POST /v1/realtime/client_secrets`) and holds the session settings the game uses: `iris.5.glimpse` at 15 frames a second, draft words 10 times a second, and Sign-Speak's avatar signing live on the call.
- `sign-speak/browser/signspeak.ts`: the browser side. `signText` sends English to sign generation and fetches the video of Sign-Speak's avatar signing it. `readSigning` opens the WebRTC call (`POST /v1/realtime/calls`, data channel `sign-speak-events`) and reads the words as they arrive.
- `sign-speak/browser/turns.ts`: reading in turns. The page sees the hands come up and the thumbs-up that ends a message, and sends `slr.start` and `slr.stop`, so each message is read whole.
- `sign-speak/browser/readingLog.ts`: a log of every reading, kept in the browser only, with Sign-Speak's call and request ids.

The secret key stays on the server. The game's Mirror engine, which reads video into motion, is not in this repository. It can be licensed: https://avatarwhosigns.com/build/licence/

How it fits together, with the measured timings: https://avatarwhosigns.com/space/how-it-works/live-link/

## Terms

Free for research and independent use under the PolyForm Noncommercial License 1.0.0 (`LICENSE.md`). Anything sold or used to make money needs a licence: https://avatarwhosigns.com/build/licence/

Required Notice: Copyright 2026 Made By 1891 (https://avatarwhosigns.com/space/)

The two example lines were signed by Sign-Speak's generation API. Sign-Speak's own terms apply to its service.
