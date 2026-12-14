/**
 * Which map surfaces show the model's projected years (2031 and 2041), one setting per
 * surface (register row R851, December 2026).
 *
 * This file is the only switch. Each surface reads its own entry through projectionsOn()
 * and passes the answer to getIndicator(); no environment variable or build flag decides
 * it. tests/projection-surfaces.test.ts pins every value and checks that each surface
 * reads its own entry, so turning one on or off is a change to this file and that test,
 * seen in review.
 *
 * Whatever is on, every projected frame, legend, table and card says it is a projection,
 * names the model version and the year (the QA gate in src/lib/map/render.ts), shows no
 * value for a council with status no_projection or withheld, and gives the range where a
 * figure is printed in text or a table (src/lib/projection-ranges.ts).
 */
export type ProjectionSurface = "timeline" | "county" | "region" | "place" | "cards";

export const PROJECTION_SURFACES: Readonly<Record<ProjectionSurface, boolean>> = Object.freeze({
  /** The national map at /maps/: the Ethnic groups tab's 2031 and 2041 buttons. */
  timeline: true,
  /** The maps on each county page, /places/counties/<county>/. */
  county: true,
  /** The maps on each region page, /places/regions/<region>/. */
  region: true,
  /** The map on each place page, /places/<slug>/: the year control of the Ethnic groups tab. */
  place: true,
  /** The White British share cards for each place: a portrait card for each projected year. The Open Graph card stays population change (decision P2). */
  cards: true
});

/** Whether a surface shows the projected years. */
export const projectionsOn = (surface: ProjectionSurface): boolean => PROJECTION_SURFACES[surface];
