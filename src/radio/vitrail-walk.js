// The window cat's walk is the gait network's (training/gait.md): where each
// paw and wrist or hock is, and how the shoulders and hips rise, read by the
// ground covered. A planted paw goes back exactly as far as the cat goes on.

// Height of the withers in the cat's units (sitting, it is one unit tall).
export const withers = 0.55;

// distance in the cat's own units; lifted from 0 (standing still) to 1.
export function walkPose(stride, distance, lifted) {
  const phase = distance / (stride.length * withers) + 0.3,
    pose = stride.pose(phase),
    low = 0.3 + 0.7 * lifted;
  return {
    // a wrist or hock stays where it is; only a paw in the air comes down
    legs: pose.legs.map((leg) => ({
      paw: [leg.x * withers, leg.y * withers * low],
      knee: [leg.knee[0] * withers, Math.max(0.09, leg.knee[1] * withers)],
    })),
    front: 1.6 * withers * pose.front,
    rear: 1.6 * withers * pose.rear,
    // The head follows the shoulders a little late.
    head: 1.6 * withers * stride.pose(phase - 0.12).front,
  };
}
