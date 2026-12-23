/* The videos on their way to the server, by the tree they are for. They go on when
 * somebody goes to another place of the page meanwhile.
 */
const REFUSED = {
  empty: 'scan.video_empty',
  no_video: 'scan.video_no_video',
  too_large: 'scan.too_large',
  too_many: 'scan.too_many',
  no_space: 'scan.no_space',
};
/** Why the server refused something, as the key of a text; undefined if that has none. */
export const refusal = error => REFUSED[error?.word];
const refused = word => Object.assign(new Error(word), { word });

const all = {}; // tree -> what sendingFor() returns

function newSending() {
  const files = new Map(); // file -> { part, waiting }: how much is there, and whether it waits for the Wi-Fi
  const sending = {
    files,
    /** [name, key of the reason] of those that did not get there. */
    wrong: [],
    /** The panel that shows it, while one is open: called when something has changed, with true when a
     * file is done. */
    tell: null,
    /** Sends these files with `send(file, tell)` (data/scan-requests.js), one after the other: a phone's Wi-Fi is slow
     * enough for one. */
    async add(chosen, send) {
      const isRunning = files.size > 0;
      sending.wrong = [];
      for (const file of chosen) files.set(file, { part: 0, waiting: false });
      sending.tell?.();
      if (isRunning) return;
      for (const [file, progress] of files) {
        try {
          if (!file.size) throw refused('empty');
          if (file.type && !file.type.startsWith('video/')) throw refused('no_video');
          await send(file, (part, waiting) => {
            Object.assign(progress, { part, waiting });
            sending.tell?.();
          });
        } catch (e) {
          sending.wrong.push([file.name, refusal(e) ?? 'scan.not_sent']);
        }
        files.delete(file);
        await sending.tell?.(true);
      }
    },
  };
  return sending;
}
export const sendingFor = tree => (all[tree] ??= newSending());
