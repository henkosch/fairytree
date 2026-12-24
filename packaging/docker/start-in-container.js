/* Here the program begins in a container. Docker lets it start as an ordinary
 * user (compose.yml); Home Assistant starts every app as root, with folders that
 * belong to root. So root's only work is to hand over the folder of the
 * settings, and everything else is done by the ordinary user. */
import fs from 'node:fs';
import path from 'node:path';
import { appSettings } from '../homeassistant/app-settings.js';

const USER = 'node';                 // the one the image of Node brings along

/** On a disk that takes no writes any more everything stays as it was, and may well be readable. */
function giveTo(file, { uid, gid }) {
  try {
    fs.lchownSync(file, uid, gid);
  } catch (e) {
    console.log('cannot hand over the settings:', e.message);
  }
}
/** Gives the folder and what is in it to the user. A link is not followed: it may lead anywhere. (`recursive` of
 * readdir would go through it.) */
function handOver(folder, user) {
  giveTo(folder, user);
  for (const one of fs.readdirSync(folder, { withFileTypes: true })) {
    const its = path.join(folder, one.name);
    if (one.isDirectory()) handOver(its, user);
    else giveTo(its, user);
  }
}
function becomeOrdinary(folder) {
  const { uid, gid } = fs.statSync(`/home/${USER}`);
  handOver(folder, { uid, gid });
  process.initgroups(USER, gid);
  process.setgid(gid);
  process.setuid(uid);
}

if (process.env.SUPERVISOR_TOKEN) Object.assign(process.env, appSettings());
if (process.getuid?.() === 0) becomeOrdinary(process.env.TREE_DATA);
await import('../../server/main.js');
