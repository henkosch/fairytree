/* Telling those who want to know (frontend/data/announcer.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { announcer, guarded } from '../frontend/data/announcer.js';

/** What was written to the console as an error while `act` ran. */
function logged(act) {
  const before = console.error;
  const said = [];
  console.error = e => said.push(e.message);
  try {
    act();
  } finally {
    console.error = before;
  }
  return said;
}

test('everybody hears the news, until they end it', () => {
  const news = announcer();
  const heard = [];
  const end = news.listen((what, why) => heard.push(['a', what, why]));
  news.listen(what => heard.push(['b', what]));
  news.tell('snow', 'link');
  end();
  news.tell('sea');
  assert.deepEqual(heard, [
    ['a', 'snow', 'link'],
    ['b', 'snow'],
    ['b', 'sea'],
  ]);
});

test('the mistake of one listener is logged, and nobody else has to do with it', () => {
  const news = announcer();
  const heard = [];
  news.listen(() => {
    throw new Error('mistake');
  });
  news.listen(what => heard.push(what));
  assert.deepEqual(
    logged(() => news.tell('snow')),
    ['mistake'],
  );
  assert.deepEqual(heard, ['snow']);
  assert.deepEqual(
    logged(
      guarded(() => {
        throw new Error('another');
      }),
    ),
    ['another'],
  );
});
