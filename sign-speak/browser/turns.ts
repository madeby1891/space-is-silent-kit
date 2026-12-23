/**
 * Where a signed message starts and ends, decided on this device from the
 * hands the camera models already find. Sign-Speak is told (`begin`, `end`)
 * and answers each message with one final text, which is far quicker than
 * having it guess where phrases end (see signspeak.ts `turns`).
 *
 * - Hands in the picture for a moment: the message has begun.
 * - Hands out of the picture for half a second: it is over.
 * - A thumbs-up starting to form: it is over now. The thumbs-up is how a
 *   message is sent, so its words are being read while the thumb is held.
 *   Nothing begins again until that hand has moved on.
 * - A message that runs very long is ended and the next begun, so its words
 *   are not held back.
 *
 * Deaf engineering: lowering the hands is how a signer ends a thought. It is
 * the full stop. That is why a message ends on hands down, and not on a
 * timer or on the text going quiet. There is no silence to listen for. Anthony
 */
export type TurnEvent = "begin" | "end" | null;

export const TURN = { upMs: 100, downMs: 500, afterThumbMs: 350, maxMs: 30_000 } as const;

export function createTurns() {
  let on = false;
  let since = -1; // hands seen (idle) or lost (signing) since
  let startedAt = 0;
  let thumbAt = -1; // the last frame a thumbs-up was forming
  let held = false; // ended by a thumbs-up: wait for the hand to move on
  return {
    /** `t` in ms; `hands`: any hand found; `thumb`: a thumbs-up is forming or held */
    feed(t: number, hands: boolean, thumb: boolean): TurnEvent {
      if (thumb) thumbAt = t;
      if (on) {
        if (thumb) {
          on = false;
          held = true;
          since = -1;
          return "end";
        }
        if (t - startedAt >= TURN.maxMs) {
          on = false;
          since = -1;
          return "end";
        }
        if (hands) since = -1;
        else {
          if (since < 0) since = t;
          if (t - since >= TURN.downMs) {
            on = false;
            since = -1;
            return "end";
          }
        }
        return null;
      }
      if (held) {
        if (!hands || (!thumb && t - thumbAt >= TURN.afterThumbMs)) held = false;
        else return null;
      }
      if (!hands || thumb) {
        since = -1;
        return null;
      }
      if (since < 0) since = t;
      if (t - since >= TURN.upMs) {
        on = true;
        startedAt = t;
        since = -1;
        return "begin";
      }
      return null;
    },
    signing: () => on,
    reset() {
      on = false;
      held = false;
      since = -1;
      thumbAt = -1;
    },
  };
}
