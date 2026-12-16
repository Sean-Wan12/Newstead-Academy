import { CENTRES, SITE } from "@/lib/site";

// "Newstead Markham" reads better as "Markham" inside Newstead's own app.
export const centreName = (name: string) => name.replace(new RegExp(`^(${SITE.centre}|Newstead)\\s+`), "");

// Centres are always listed in the same order as in lib/site.ts.
const rank = (c: { name: string }) => {
  const i = CENTRES.findIndex((known) => known.name === centreName(c.name));
  return i < 0 ? CENTRES.length : i;
};
export const inCentreOrder = <T extends { name: string }>(centres: T[]) => [...centres].sort((a, b) => rank(a) - rank(b));
