# Lejátszó API

**Állapot: elfogadva, még nem készült el.** · [Architektúra](overview.hu.md) · [In English](player-api.md)

A szerver ezen az egy felületen át éri el a lejátszót: `player/index.js`. Csak egyszerű adat megy át rajta, függvény és közös objektum soha, ezért később hálózaton is mehet.

```js
const player = openPlayer({ onEvent });
```

## Parancsok

Azonnal visszatérnek, válasz nincs. Ha baj van, arról esemény jön.

| Parancs | Mit csinál? | Ma |
|---|---|---|
| `setShow(tree, show)` | Ez menjen a fán: effekt, beállításai, kezdete, átúszás ideje. `null`: sötét | `supervisor.setShow` |
| `setBrightness(tree, { level, over_s })` | Fényerő 0 és 1 között, ennyi idő alatt | `setLight` |
| `setFrameRate(tree, fps)` | Legfeljebb ennyi kép másodpercenként | `setFps` |
| `setLayout(tree, layout)` | Hol vannak az égők a térben | `setLayout` |
| `showPictures(tree, pictures)` | Kész képek az effekt fölött: zene, más program, próbált kód | `receive`, `addPictures`, `setLive` |
| `endPictures(tree, { rest_s, fade_s })` | Vissza az effekthez | `endReceived` |

## Kérések

Ezekre a szerver megvárja a választ.

| Kérés | Válasz | Ma |
|---|---|---|
| `openTree(tree, { strings, layout, show, brightness, fps })` | Elindult | `openSupervisor` |
| `setStrings(tree, strings)` | Az új füzérek a helyükön vannak, a régieket elengedte | `configure` |
| `closeTree(tree)` | A fényeket elengedte | `close` |
| `listDrivers()` | Milyen fajtákat ismer, és mit kell megadni hozzájuk | a szerver közvetlenül a meghajtóktól kérdezi |
| `searchLights({ address })` | A hálózaton talált füzérek | ugyanígy |
| `checkString(string)` | Használható-e ez a beállítás, és ütközik-e egy másikkal | ugyanígy |
| `blink(tree, number)` | Villan-e: `true`, vagy `false`, ha nem válaszol | `blink` |
| `measuredPoints(tree, number)` | Hol vannak az égői, ha a füzér maga tudja | `pointsOf` |
| `tryEffect(file)` | Működik-e egy saját effekt, elzárva kipróbálva | a szerver a lejátszó belsejét hívja |
| `checkFlashing(show, layout)` | Villog-e ezen a fán | ugyanígy |

## Események

A lejátszó küldi, választ nem vár.

| Esemény | Mikor? |
|---|---|
| `strings` | Változott valamelyik füzér állapota: válaszol-e, hány kép megy ki, mi a baj. Legfeljebb másodpercenként egyszer |
| `addressChanged` | Egy füzért új címen talált meg. A szerver elmenti |
| `effectFailed` | Egy saját effekt hibára futott: melyik, hányadik sorban, mi a hiba |
| `effectBlocked` | Egy saját effekt kétszer is megakasztotta a folyamatát, ezért nem futtatja többet |

## Szabályok

- Minden fának saját azonosítója van, egy lejátszó több fát is kiszolgál.
- **Újracsatlakozás:** a szerver bármikor elölről elmondhat mindent. Az állapot nem a lejátszóé, ő csak azt tudja, amit mondtak neki.
- **Idő:** az effekt kezdete közös órához képest értendő, így minden füzér és a 3D fa ugyanazt a képet mutatja.
- Ha a szerver eltűnik, ma a lejátszó elengedi a fényeket, és leáll.
