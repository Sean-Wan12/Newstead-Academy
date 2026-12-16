export type RoomCount = { present: number; staff: number; maxRatio: number };

// A room is over ratio when more children are in it than its staff may look after.
export function ratioState({ present, staff, maxRatio }: RoomCount) {
  const needed = Math.ceil(present / maxRatio);
  const over = present > staff * maxRatio;
  const spare = staff * maxRatio - present;
  return {
    over,
    spare: spare > 0 ? `room for ${spare} more` : "at the limit",
    text: over ? `Over ratio, needs ${needed - staff} more staff` : present === 0 ? "No children here" : "Within ratio",
  };
}

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const children = (n: number) => count(n, "child", "children");
