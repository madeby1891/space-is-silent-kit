# Security

## Reporting a problem

Write to Made By 1891 through https://madeby1891.com/contact/ and say it is a security report. Please do not open a public issue for something that could be used against players. You will get an answer from a person.

Useful things to include: what you did, what happened, what you expected, and the pack or file that shows it.

## What matters most here

Many of the game's players are children. The game reads the camera on the player's device. With the live link off, it sends nothing a player signs, types or tells the crew. A report that shows any of the following is treated as urgent:

- a pack, avatar or catalog file that makes the game send data, run code or load from another site;
- a pack that passes the checker in `format/packs.ts` and then crashes or hangs the game;
- a way to have an item shown to players that Made By 1891 has not approved.

## How third-party packs are contained

- A pack is data: `pack.json` and one JSON file of motion for each line. It holds no code, no links that the game follows and no media.
- The checker (`manifestProblems`, `lineProblems`) refuses a pack before it is stored. It bounds sizes and frame counts and requires every number to be finite.
- A zip is opened with a limit on each file and on the whole pack.
- Packs offered to every player come only from a list Made By 1891 has approved, and each download is checked against that list.
- The game's site sends a Content-Security-Policy that allows connections only to its own origin and the two services the optional live link uses.

## Secrets

No key or token belongs in this repository. The Sign-Speak key stays on the game's server. If you find a secret in this repository's history, report it as above.
