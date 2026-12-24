/* Reads a file of the program for the closed box, which can load nothing itself. */
const PROGRAM = new URL('../../', import.meta.url);

export async function fromServer(name) {
  const answer = await fetch(new URL(name, PROGRAM));
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.text();
}
