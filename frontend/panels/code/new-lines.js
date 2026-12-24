/* What is new in a step of the tutorial. */
/** The lines of a text, from 1, that an earlier one does not have. Comments and imports do not count. */
export function newLines(before, after) {
  const plain = s => s.split('\n').map(line => line.replace(/\s*\/\/ .*$|^import .*$/, '').trim());
  const a = plain(before);
  const b = plain(after);
  const same = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let k = b.length - 1; k >= 0; k--)
      same[i][k] = a[i] === b[k] ? same[i + 1][k + 1] + 1 : Math.max(same[i + 1][k], same[i][k + 1]);
  const out = [];
  for (let i = 0, k = 0; k < b.length;) {
    if (i < a.length && a[i] === b[k]) {
      i++;
      k++;
    } else if (i < a.length && same[i + 1][k] >= same[i][k + 1]) i++;
    else {
      if (b[k]) out.push(k + 1);
      k++;
    }
  }
  return out;
}
