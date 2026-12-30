import { expect, test } from "vitest";
import { slots } from "./slots";

test.each([
  [0, []],
  [1, [12]],
  [2, [7, 5]],
  [5, [7, 5, 4, 4, 4]],
  [7, [7, 5, 4, 4, 4, 5, 7]],
  [8, [7, 5, 4, 4, 4, 5, 7, 12]],
])("%i picks", (n, want) => expect(slots(n)).toEqual(want));
