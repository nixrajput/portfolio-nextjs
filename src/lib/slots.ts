/** Widths of the top picks in twelfths: 7+5, 4+4+4, 5+7, 4+4+4 and so on. A last single card takes the row. */
export function slots(count: number): number[] {
  const out: number[] = [];
  let two = true;
  let flip = false;
  for (let n = count; n > 0; two = !two) {
    if (n === 1) {
      out.push(12);
      break;
    }
    if (two || n === 2) {
      out.push(...(flip ? [5, 7] : [7, 5]));
      flip = !flip;
      n -= 2;
    } else {
      out.push(4, 4, 4);
      n -= 3;
    }
  }
  return out;
}
