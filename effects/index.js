/* All effects, by family. The order of the cards is in effects/engine/catalogue/catalogue.js. A new effect is a file in one
 * of the folders and a line here.
 *
 * Every effect: { id, mood, sound, defaults, colors, forString }. colors(time, settings)
 * takes the seconds since the effect started and its settings, and returns one
 * [r, g, b], 0..255, for every LED of string settings.string. One with `sound: true`
 * moves to sound, and gets that as well: colors(time, settings, sound). forString(settings,
 * number), if given, makes the settings of that string. More in docs/contracts/effects.md.
 */
// Quiet background lights
import moonCandle from './calm/moon_candle.js';
import velvet from './calm/velvet.js';
import dusk from './calm/dusk.js';
import pineMist from './calm/pine_mist.js';
import honey from './calm/honey.js';
import oldLights from './calm/old_lights.js';
import silentNight from './calm/silent_night.js';
import village from './calm/village.js';
import elves from './calm/elves.js';
import curiousTree from './calm/curious_tree.js';
import pearl from './calm/pearl.js';
import steamTrain from './calm/steam_train.js';
// Party lights with a beat
import equalizer from './party/equalizer.js';
import bassDrop from './party/bass_drop.js';
import lasers from './party/lasers.js';
import disco from './party/disco.js';
import vortex from './party/vortex.js';
// Dim lights to sleep by
import embers from './night/embers.js';
import dragon from './night/dragon.js';
import deepSea from './night/deep_sea.js';
import moonWood from './night/moon_wood.js';
import lullaby from './night/lullaby.js';
// The first effects, and their versions on the measured tree
import candles from './classic/candles_wire.js';
import candles3d from './classic/candles.js';
import candlesDrafty from './classic/candles_drafty.js';
import fireflies from './classic/fireflies.js';
import echoes from './classic/echoes.js';
import candy from './classic/candy.js';
import goldenComets from './classic/golden_comets.js';
import starforge from './classic/starforge_wire.js';
import starforge3d from './classic/starforge.js';
import aurora from './classic/aurora.js';
import auroraSparkle from './classic/aurora_sparkle.js';
// Weather, water and fire
import sea from './nature/sea.js';
import starryNight from './nature/starry_night.js';
import canopy from './nature/canopy.js';
import storm from './nature/storm.js';
import frost from './nature/frost.js';
import snow from './nature/snow.js';
import snow3d from './nature/snow_3d.js';
import flood from './nature/flood.js';
import lava from './nature/lava.js';
import blaze from './nature/blaze.js';
// Glitter, smoke and spells
import fairy from './magic/fairy.js';
import glitter from './magic/glitter.js';
import flask from './magic/flask.js';
import sparkler from './magic/sparkler.js';
import smoke from './magic/smoke.js';
import fireworks from './magic/fireworks.js';
// Shapes and bodies moving through the tree
import rings from './shapes/rings.js';
import blades from './shapes/blades.js';
import planes from './shapes/planes.js';
import galaxy from './shapes/galaxy.js';
import orbits from './shapes/orbits.js';
import cometsImpact from './shapes/comets_impact.js';
// What moves to sound: to what a microphone hears, or to a made-up rhythm
import ripples from './music/ripples.js';
import sparks from './music/sparks.js';
import whirl from './music/whirl.js';
import marbles from './music/marbles.js';
import lanterns from './music/lanterns.js';
import sheets from './music/sheets.js';
import equalizerMusic from './music/equalizer_music.js';
import bassDropMusic from './music/bass_drop_music.js';
import discoMusic from './music/disco_music.js';
import swingingPlanes from './music/swinging_planes.js';
// Patterns for measuring the tree and the LEDs
import levels from './measuring/levels.js';
import space from './measuring/space.js';
import scan from './measuring/scan.js';
import calibrate from './measuring/calibrate.js';

export const EFFECTS = [
  // calm
  moonCandle, velvet, dusk, pineMist, honey, oldLights, silentNight, village, elves, curiousTree, pearl, steamTrain,
  // party
  equalizer, bassDrop, lasers, disco, vortex,
  // night
  embers, dragon, deepSea, moonWood, lullaby,
  // classic
  candles, candles3d, candlesDrafty, fireflies, echoes, candy, goldenComets, starforge, starforge3d, aurora,
  auroraSparkle,
  // nature
  sea, starryNight, canopy, storm, frost, snow, snow3d, flood, lava, blaze,
  // magic
  fairy, glitter, flask, sparkler, smoke, fireworks,
  // shapes
  rings, blades, planes, galaxy, orbits, cometsImpact,
  // music
  ripples, sparks, whirl, marbles, lanterns, sheets, equalizerMusic, bassDropMusic, discoMusic, swingingPlanes,
  // measuring
  levels, space, scan, calibrate,
].flat();
