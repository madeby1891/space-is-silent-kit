# Space Is Silent kit

Everything you need to make the Mission Control crew sign with your own signer, or to play the crew's signing on your own avatar.

- `script.json`: the 133 lines the crew signs, each with its id.
- `format/packs.ts`: the pack format and the checker (`manifestProblems`, `lineProblems`). No dependencies.
- `format/types.ts`: the motion format, with every field explained. `MirrorPose` is one frame.
- `example/`: a small pack, `pack.json` and two lines signed by Sign-Speak.
- `sign-speak/`: how the game uses Sign-Speak's API. See below.
- `LICENSE.md`: the terms.

## Make a pack

1. Have your signer perform each line of `script.json` on video. Name each video after its line: `hi-ray.mp4`.
2. Open Pack Studio: https://madeby1891.com/spaceissilent/play/?studio=1
3. Say whose signing it is and choose the videos. They are read into motion in your browser. Nothing is uploaded.
4. Play the game with your pack, and download it as a zip to share.

If your system already produces body, hand and face motion, write the line files yourself (see `format/types.ts` and https://madeby1891.com/spaceissilent/build/motion/), zip them with a `pack.json`, and open the zip in Pack Studio.

## How the game uses Sign-Speak

Space Is Silent: Mission Control was built for Sign-Speak's IRIS 5 Hackathon. These four files are the game's own code for the Sign-Speak API, copied as they run, with the address of the game's server replaced by a placeholder. They are here to be read. They are not a package you can install.

- `sign-speak/worker/realtime.ts`: the server side. It builds the request for a single-use secret (`POST /v1/realtime/client_secrets`) and holds the session settings the game uses: `iris.5.glimpse` at 15 frames a second, draft words 10 times a second, and Sign-Speak's avatar signing live on the call.
- `sign-speak/browser/signspeak.ts`: the browser side. `signText` sends English to sign generation and fetches the video of Sign-Speak's avatar signing it. `readSigning` opens the WebRTC call (`POST /v1/realtime/calls`, data channel `sign-speak-events`) and reads the words as they arrive.
- `sign-speak/browser/turns.ts`: reading in turns. The page sees the hands come up and the thumbs-up that ends a message, and sends `slr.start` and `slr.stop`, so each message is read whole.
- `sign-speak/browser/readingLog.ts`: a log of every reading, kept in the browser only, with Sign-Speak's call and request ids.

The secret key stays on the server. The game's Mirror engine, which reads video into motion, is not in this repository. It can be licensed: https://madeby1891.com/spaceissilent/build/licence/

How it fits together, with the measured timings: https://madeby1891.com/spaceissilent/how-it-works/live-link/

## Terms

Free for research and independent use under the PolyForm Noncommercial License 1.0.0 (`LICENSE.md`). Anything sold or used to make money needs a licence: https://madeby1891.com/spaceissilent/build/licence/

Required Notice: Copyright 2026 Made By 1891 (https://madeby1891.com/spaceissilent/)

The two example lines were signed by Sign-Speak's generation API. Sign-Speak's own terms apply to its service.
