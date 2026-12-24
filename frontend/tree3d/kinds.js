/* The kinds of firs there are. */
/** The kinds of trees. `low` in their formulas is 1 for the lowest branch, 0 for the highest.
 *   wide     how far the branches reach, against the LEDs; `round` below 1: fuller in the middle
 *   tiers    metres between two whorls, `crowd` how many branches they have
 *   filled   smaller branches between them, against those of a whorl, up to `until` of the height
 *   rise     how steeply a branch begins, `sag` how much it bends down before its tip turns up
 *   twigs    how long the side twigs are, `every` how close together
 *   needle   their length in metres; `brush`: all around the twig, not in two flat rows
 *   many     how many needles, in millions, a tree of one metre's radius would get
 *   from     where the lowest whorl is, in metres; `skirt`: the lower branches reach the LEDs beside them
 *   coat     needles all around the branches too, so none is bare
 */
export const FIRS = {
  // Branches stand out flat, the upper ones point up, and every tip curves up a
  // little. Nothing hangs. Long needles (2-3.5 cm).
  nordmann: {
    wide: 1,
    round: 1,
    greens: [
      [0.018, 0.062, 0.03],
      [0.022, 0.07, 0.033],
      [0.019, 0.058, 0.04],
    ],
    tiers: 0.085,
    crowd: 8,
    filled: 0.8,
    until: 0.66,
    rise: low => 0.08 + 0.45 * (1 - low) ** 1.5,
    sag: low => 0.25 + 0.35 * low,
    twigs: 0.4,
    every: 0.034,
    needle: 0.026,
    many: 0.75,
    from: 0.3,
  },
  // Narrow, all branches reach up, and the tiers show.
  slim: {
    wide: 0.92,
    round: 1,
    greens: [
      [0.04, 0.09, 0.016],
      [0.048, 0.1, 0.02],
      [0.034, 0.08, 0.018],
    ],
    tiers: 0.08,
    crowd: 14,
    filled: 0.75,
    until: 0.9,
    rise: low => 0.05 + 0.8 * Math.min(1, 2.2 * (1 - low)),
    sag: () => 0.15,
    twigs: 0.42,
    every: 0.024,
    needle: 0.03,
    many: 1.9,
    from: 0.22,
    skirt: true,
    coat: true,
  },
  // A blue spruce: dense and stiff, short needles like a brush.
  spruce: {
    wide: 1.06,
    round: 0.72,
    greens: [
      [0.036, 0.074, 0.08],
      [0.044, 0.084, 0.095],
      [0.03, 0.068, 0.066],
    ],
    tiers: 0.08,
    crowd: 9,
    filled: 0.7,
    until: 0.8,
    rise: low => 0.02 + 0.6 * (1 - low) ** 1.5,
    sag: low => 0.1 + 0.1 * low,
    twigs: 0.4,
    every: 0.042,
    needle: 0.018,
    brush: true,
    many: 1.2,
    from: 0.3,
  },
};
