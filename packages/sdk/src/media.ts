import { z } from "zod";

/**
 * The physical thing a game comes on, drawn by layouts: a Game Boy cartridge, a PS1 case, an SD card.
 * Sizes are in scene units (a shelf is about 1.4 tall); colors may be theme references like var(--k-cart).
 */
export const media = z.object({
  width: z.number(),
  height: z.number(),
  depth: z.number(),
  /** Corner rounding. */
  radius: z.number(),
  /** A diagonal cut off the top-right corner (Game Boy cartridge, SD card); 0 for none. */
  notch: z.number(),
  /** Top corners stepped in, like a Famicom or GBA cartridge's shoulders; 0 for none. */
  shoulder: z.number(),
  /** Grip ridges across the top: count (0 for none). */
  ridges: z.number(),
  color: z.string(),
  label: z.object({
    /** Label area as insets from the front [top, right, bottom, left]. */
    inset: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    background: z.string(),
    text: z.string(),
    /** Vertical band on the label's left (a disc case's spine), in label widths; 0 for none. */
    spine: z.number(),
    spineColor: z.string(),
  }),
});
export type Media = z.infer<typeof media>;

/** A platform games or apps belong to: its names, its media, and how cover databases call it. */
export interface Platform {
  title: string;
  /** Short name for badges and tight spaces, e.g. "GBA". */
  short: string;
  media: Media;
  /** Name in the libretro thumbnails database, e.g. "Nintendo - Game Boy Advance". */
  libretro?: string;
}

export const platformView = z.object({ title: z.string(), short: z.string(), media });
