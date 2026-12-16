import { z } from "zod";

export const searchParamsSchema = z.object({
  q: z.string().trim().max(100, "Search must be 100 characters or fewer").optional(),
  state: z.string().trim().max(80).optional(),
  sort: z.enum(["newest", "me-too"]).optional().default("newest"),
  cursor: z.string().max(512).optional(),
}).strict();

export const routeSlugSchema = z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const ppaIdSchema = z.string().uuid();

export function toRouteSlug(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
