/* What was usual in the last seconds, of anything that goes up and down. */

/** Remembers values for `seconds`. Returns { add(value, lasts_s), at(share) }: at(0.5) is what half of the time was less. */
export function openLately(seconds) {
  const all = []; // { value, until }, in the order in which they came
  const inOrder = []; // the values, the least first
  let time = 0;
  /** Where a value belongs in the order. */
  function placeOf(value) {
    let from = 0;
    let to = inOrder.length;
    while (from < to) {
      const middle = (from + to) >> 1;
      if (inOrder[middle] < value) from = middle + 1;
      else to = middle;
    }
    return from;
  }
  return {
    add(value, lasts_s) {
      time += lasts_s;
      while (all[0]?.until < time) inOrder.splice(placeOf(all.shift().value), 1);
      all.push({ value, until: time + seconds });
      inOrder.splice(placeOf(value), 0, value);
    },
    at: share => inOrder[Math.floor(share * (inOrder.length - 1))],
  };
}
