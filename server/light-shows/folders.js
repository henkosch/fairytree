/* The folders of the light shows, data/shows/NAME: a project, show.json, and what belongs to it. They are read anew
 * whenever somebody asks, so whoever has changed one has to start nothing again.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { Refused, need } from '../lib/http.js';
import { filmStampsOf } from './films.js';
import { Mistake, isName, readProject } from './project.js';

const FOLDER = 'shows', PROJECT = 'show.json';
const LARGEST_PROJECT = 1e6;             // bytes

/** `store` has the home's files; `find` and `codeOf` are the catalogue, and the text of an own effect. */
export function openFolders({ store, find, codeOf }) {
  const folderOf = id => path.join(store.pathOf(FOLDER), id);
  /** Returns { project, song }: the project as readProject gives it, and the key of the song, or null. */
  async function read(id) {
    need(isName(id), 404, 'unknown light show');
    const file = path.join(folderOf(id), PROJECT);
    let text;
    try {
      const { size } = await fs.stat(file);
      if (size > LARGEST_PROJECT) throw new Mistake(PROJECT, 'this file is larger than 1 MB');
      text = await fs.readFile(file, 'utf8');
    } catch (e) {
      throw e instanceof Refused ? e : new Refused(404, 'unknown light show');
    }
    const project = readProject(text, { id, find, codeOf });
    // With the stamps it is another project whenever a film is another one.
    const filmStamps = await filmStampsOf(project, folderOf(id));
    return { project: { ...project, filmStamps }, song: project.music && await songOf(id, project.music) };
  }
  /** `key` is another one whenever the file is another one. */
  async function songOf(id, music) {
    try {
      const { size, mtimeMs } = await fs.stat(path.join(folderOf(id), music));
      return `${id}-${size.toString(36)}-${Math.round(mtimeMs).toString(36)}`;
    } catch (e) {
      throw new Mistake('music', `there is no file ${JSON.stringify(music)} beside show.json`);
    }
  }
  /** One line of the list. A show with a mistake is there, too, and says what it is. */
  async function listed(id) {
    try {
      const { project: { name, seconds, music } } = await read(id);
      return { id, name, seconds, music: music !== null, mistake: null };
    } catch (e) {
      if (!(e instanceof Mistake)) return null;
      return { id, name: { en: id }, seconds: null, music: false, mistake: e.more };
    }
  }
  return {
    folderOf,
    read,
    /** The file of the song of a show. */
    async songFile(id) {
      const { project: { music } } = await read(id);
      need(music, 404, 'no music');
      return path.join(folderOf(id), music);
    },
    /** All of them, by their names of folders. */
    async list() {
      const names = await fs.readdir(store.pathOf(FOLDER)).catch(() => []);
      return (await Promise.all(names.filter(isName).sort().map(listed))).filter(Boolean);
    },
  };
}
