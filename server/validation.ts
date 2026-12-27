import { z } from "zod";
export const id = z.coerce.number().int().positive().max(2147483646);
const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
export const interval = z
  .object({ starts: instant, ends: instant })
  .refine(
    (v) => +v.ends > +v.starts && +v.ends - +v.starts <= 86400000,
    "Choose a positive duration up to 24 hours",
  );
export const request = interval.safeExtend({
  rid: id,
  weeks: z.number().int().min(1).max(16).default(1),
  purpose: z
    .enum(["standard", "class", "exam", "official"])
    .default("standard"),
  zone: z.string().max(80).default("UTC"),
  wait: z.boolean().default(false),
});
