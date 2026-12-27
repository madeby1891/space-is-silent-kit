/**
 * The motion format: what one line of a pack holds.
 *
 *   Clip        one signed line: its frames, its length and the signer's
 *               resting face.
 *   MirrorPose  one frame, for any avatar: where the hands are relative to
 *               the shoulders and the face, how every finger is bent, where
 *               the head points, what the face is doing.
 *   Neutral     the resting face, which expressions are read against.
 *
 * SPACE. One convention, everywhere: the camera's own view, x to the
 * picture's right, y up, z toward the camera. The avatar stands where the
 * signer stood and faces the lens, so that space IS the avatar's world and
 * nothing is ever flipped: the signer's right hand drives the avatar's right
 * hand. A "mirror" preview is the finished picture flipped on screen.
 */

export type Quat = [number, number, number, number]; // x, y, z, w

export type HandPose = {
  /** Hand → world (see SPACE). The hand's own axes: y along the fingers, z out
   *  of the palm, x to the thumb on a right hand and away from it on a left. */
  rot: Quat;
  /** 21 joint angles, radians; all zero is a flat hand, fingers together, the
   *  thumb relaxed beside it. Four for each finger (index, middle, ring,
   *  little): knuckle bend, knuckle spread, middle joint bend, end joint bend.
   *  Then the thumb: three turn its base (one rotation vector in its own axes:
   *  y along the relaxed thumb, z the way its tip goes when it folds, x = y × z
   *  the hinge), then its middle joint and its end joint. A bend is + toward
   *  the palm, a spread + toward the little finger. A left hand has the angles
   *  of the right hand it is in a mirror. */
  angles: number[];
  /** How far off the hand may be, in hand units. Lower is better. Leave it out when it is not measured. */
  err?: number;
};

export type ArmPose = {
  /** Palm centre, in shoulder-widths from the mid-shoulder point. z forward. */
  sh: [number, number, number];
  /** Palm centre, in eye-distances from the point between the eyes. */
  hd: [number, number, number] | null;
  /** Elbow in the picture, shoulder-widths from mid-shoulder, or null when
   *  the camera cannot see it. */
  elbow: [number, number] | null;
  /** How surely the elbow is seen, 0…1. Absent = fully. */
  elbowSure?: number;
  /** The hand is hidden behind the head: the palm belongs on the far side of
   *  the head, not the near one. */
  back?: boolean;
  /** How near the face the hand's nearest part is in the picture: 1 is the
   *  face's outline, less is over the face, more is clear of it. */
  face?: number;
  /** How surely the hand touches the face, 0…1. Absent = not said. */
  touch?: number;
};

export type MirrorPose = {
  /** Milliseconds. Never goes back. */
  t: number;
  /** Torso lean (roll, about the view axis) and turn (yaw), radians. */
  torso: [number, number];
  /** Head orientation in world. A head that faces the lens is "straight"
   *  wherever it is in the picture. With `headRested` the signer's own
   *  resting direction is already taken off. */
  head: Quat | null;
  headRested?: boolean;
  /** Face scores, 0…1, in ARKIT order. */
  face: number[] | null;
  /** How high each brow sits above its own eye [left, right], in eye-spans
   *  (from one eye's outer corner to the other's). Each signer has their own
   *  height at rest, so it counts only against `Neutral.brow`. Null when it
   *  is not measured. */
  brow: [number, number] | null;
  arms: { left: ArmPose | null; right: ArmPose | null };
  hands: { left: HandPose | null; right: HandPose | null };
  /** How the two hands sit against each other, when both are seen. */
  pair?: PairPose | null;
  /** Where the body is in the picture. */
  body?: BodyAt | null;
  /** How far the body has moved from where it rests. */
  sway?: Sway | null;
  /** Tongue showing between the lips, 0…1; null when it was not measured. */
  tongue?: number | null;
};

/**
 * Where the body is in the picture. `sh`: the point midway between the
 * shoulders, from the picture's centre, in picture heights (x right, y up).
 * `w`: the shoulder width in the same units. `z`: the head's distance from
 * the lens in centimetres (negative, nearer = closer to zero), or null.
 * `cm`: how many centimetres one shoulder-width is, or null.
 */
export type BodyAt = { sh: [number, number]; w: number; z: number | null; cm: number | null };

/**
 * How far the shoulders have moved from where they rest, in shoulder-widths,
 * x right, y up, z toward the lens. The whole body is moved by this, from
 * the hips; nothing is bent to reach it.
 */
export type Sway = { sh: [number, number, number] };

/**
 * The two hands against each other, in hand units (wrist to middle knuckle =
 * 1): a place on the right hand minus a place on the left (see `at`; the two
 * palm centres unless it says otherwise), x right, y up, z toward the lens.
 * `w` is how much this counts over placing each arm on its own: 1 with the
 * hands together, fading to 0 as they come apart.
 */
export type PairPose = {
  d: [number, number, number];
  w: number;
  /**
   * The two places `d` goes between, one on each hand, each as a mix of that
   * hand's 21 joints: the wrist, then thumb, index, middle, ring and little
   * finger, four each from the base to the tip. Each list sums to 1. Where
   * two fingertips touch, these are the fingertips. Absent = palm centres.
   */
  at?: { l: number[]; r: number[] };
};

/** The signer at rest. */
export type Neutral = {
  /** A head direction to be taken as "straight", or null. With `headPinned`
   *  it counts for every frame; without, only for frames that are not
   *  `headRested`. */
  head: Quat | null;
  headPinned?: boolean;
  face: number[] | null;
  brow: [number, number] | null;
};

/** One line of a pack: what a file lines/<id>.json holds. */
export type Clip = {
  poses: MirrorPose[];
  neutral: Neutral;
  /** The line's length in milliseconds. */
  spanMs: number;
  /** How many frames have a hand in them. */
  withHands: number;
};

export const ARKIT = [
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "eyeBlinkLeft", "eyeBlinkRight",
  "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight",
  "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight",
  "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawOpen", "jawRight",
  "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight",
  "tongueOut",
] as const;
export const ARKIT_INDEX: Record<string, number> = Object.fromEntries(ARKIT.map((n, i) => [n, i]));
