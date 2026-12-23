/**
 * The Mirror lane's three data shapes.
 *
 *   RawFrame    what the camera models saw, untouched. This is what a take
 *               stores, so every take can be re-solved when the solver
 *               improves.
 *   MirrorPose  one solved instant, avatar-independent: where the hands are
 *               relative to the shoulders and the face, how every finger is
 *               bent, where the head points, what the face is doing.
 *   Take        a recording: raw frames, plus the camera video if kept.
 *
 * SPACE. One convention, everywhere in this lane: the camera's own view,
 * x to the picture's right, y up, z toward the camera. The avatar stands
 * where the signer stood and faces the lens, so that space IS the avatar's
 * world and nothing is ever flipped: the signer's right hand drives the
 * avatar's right hand. A "mirror" preview is the finished picture flipped
 * on screen, never a second set of maths.
 */

export type P3 = { x: number; y: number; z: number; v?: number };

export type RawHand = {
  /** MediaPipe's handedness label, as emitted. On a straight (unflipped)
   *  camera frame it names the signer's own hand — measured on the ThinkASL
   *  footage. It is the weakest of the side cues; see solve.assignSides. */
  label: "Left" | "Right";
  score: number;
  landmarks: P3[];
  world: P3[];
};

export type RawFrame = {
  /** Milliseconds, monotonic within a take. */
  t: number;
  /** Capture width / height. */
  aspect: number;
  hands: RawHand[];
  pose?: P3[];
  poseWorld?: P3[];
  /** 52 ARKit-named scores from the face model. */
  blend?: Record<string, number>;
  /** 4×4 face transform, column-major, camera space (x right, y up, z out). */
  faceMatrix?: number[];
  /** A handful of face-mesh points kept for brow and cheek measurement. */
  facePts?: Record<string, [number, number, number]>;
  /** Tongue showing between the lips, 0…1, read off the picture itself (the
   *  face model has no tongue). Absent on takes made before it was measured. */
  tongue?: number;
};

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
  /** How well the model sat on the picture, hand units (lower is better). */
  err: number;
};

export type ArmPose = {
  /** Palm centre, in shoulder-widths from the mid-shoulder point. z forward. */
  sh: [number, number, number];
  /** Palm centre, in eye-distances from the point between the eyes. */
  hd: [number, number, number] | null;
  /** Elbow in the picture, shoulder-widths from mid-shoulder, or null when
   *  the camera cannot see it. */
  elbow: [number, number] | null;
  /** How surely the elbow is seen, 0…1: the body model's own word, falling
   *  to nothing as the elbow nears and passes the picture's edge (below
   *  it, the model makes one up). Absent = fully. */
  elbowSure?: number;
  /** The hand is hidden BEHIND the head (hands resting on the back of the
   *  head): the palm is where the body model guesses the wrist, and belongs
   *  on the far side of the skull, not the near one. */
  back?: boolean;
  /** How near the face the hand's nearest part is IN THE PICTURE AS TAKEN,
   *  before any allowance for the lens: 1 is the face's outline, less is
   *  over the face, more is clear of it. A hand that touches the face shows
   *  over it or against its edge; one that shows clear of the head is not
   *  touching the face, wherever the allowance for depth then puts it.
   *  Absent when no hand was found on the arm. */
  face?: number;
};

export type MirrorPose = {
  t: number;
  /** Torso lean (roll, about the view axis) and turn (yaw), radians. */
  torso: [number, number];
  /** Head orientation in world, measured against the line from the lens to
   *  the head (so a head that faces the lens is "straight" wherever it is in
   *  the picture). Off the solver it is as measured; the smoother takes the
   *  signer's own resting direction off and sets `headRested`. */
  head: Quat | null;
  headRested?: boolean;
  /** Face scores in ARKIT order, raw from the model. */
  face: number[] | null;
  /** How high each brow sits above its own eye [left, right], along the
   *  head's own up, measured off the face mesh with depth counted in, from
   *  the line between the eye's two corners (a blink moves the lid), in
   *  eye-spans (from one eye's outer corner to the other's). On a relaxed
   *  face about 0.2 to 0.3, each signer their own, so it means nothing by
   *  itself, only against `Neutral.brow`. Null without a face. */
  brow: [number, number] | null;
  arms: { left: ArmPose | null; right: ArmPose | null };
  hands: { left: HandPose | null; right: HandPose | null };
  /** How the two hands sit against each other, when both are seen. */
  pair?: PairPose | null;
  /** Where the body is in the picture, as measured (no rest taken off). */
  body?: BodyAt | null;
  /** How far the body has moved from where it rests. Filled in by the
   *  smoother, which is what knows the rest; absent straight off the solver. */
  sway?: Sway | null;
  /** Tongue showing between the lips, 0…1; null when it was not measured. */
  tongue?: number | null;
};

/**
 * Where the body is in the picture, as measured. `sh`: the point midway
 * between the shoulders, from the picture's centre, in picture heights (x
 * right, y up). `w`: the shoulder width in the same units. `z`: the head's
 * distance from the lens in centimetres as the face model gives it (negative,
 * nearer = closer to zero), null when the face is not seen. `cm`: how many
 * centimetres one shoulder-width is, by the picture's own ratio of shoulders
 * to eyes. Raw, so that a change in the solver's slow size estimates cannot
 * pass for movement.
 */
export type BodyAt = { sh: [number, number]; w: number; z: number | null; cm: number | null };

/**
 * How far the shoulders have moved from where they rest, in shoulder-widths,
 * x right, y up, z toward the lens. The whole body is moved by this, from
 * the hips; nothing is bent to reach it.
 */
export type Sway = { sh: [number, number, number] };

/**
 * The two hands measured against EACH OTHER in the picture, in hand units
 * (wrist to middle knuckle = 1): a place on the right hand minus a place on
 * the left (see `at`; the two palm centres unless it says otherwise), x
 * right, y up, z toward the lens. The sideways part is read
 * straight off the picture; the depth part is the nearest depth at which
 * the two fitted hands touch without passing through each other. `w` is how
 * much this is to be believed over placing each arm on its own: 1 with the
 * hands together, fading to 0 by a hand-and-a-half apart.
 */
export type PairPose = {
  d: [number, number, number];
  w: number;
  /**
   * The two places `d` is measured between, one on each hand, each as a mix
   * of that hand's 21 joints (MediaPipe's order; each list sums to 1). With
   * the hands apart both are the palm's centre; as they come together they
   * move to the joints that are nearest each other, so that two fingertips
   * that touch are told to the rig as fingertips. Absent = palm centres.
   */
  at?: { l: number[]; r: number[] };
};

export type Take = {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  frames: RawFrame[];
  /** The signer's resting face. `brow` is there only if they set it (Set
   *  neutral). Otherwise it is learned from the take's own frames. */
  neutral?: Neutral;
  /** 2: `neutral.brow` is measured as `MirrorPose.brow` is. A take without
   *  this holds one that was read off the picture, where a nod moves it, so
   *  that one is learned from the frames too. */
  version?: 2;
  /** Blob id of the camera video, when it was kept. */
  videoBlobId?: string;
  /** The part that is kept when the take is used as a clip: [from, to] in ms
   *  from its start. The frames themselves are never cut. */
  trim?: [number, number];
};

export type Neutral = {
  /** A head direction to be taken as "straight". With `headPinned` it is one
   *  the signer set on purpose (Set neutral), and is applied on top of the
   *  smoother's own rest; without, it was taken at one instant after the
   *  camera started, and is used only for poses the smoother has not rested. */
  head: Quat | null;
  headPinned?: boolean;
  face: number[] | null;
  brow: [number, number] | null;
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
