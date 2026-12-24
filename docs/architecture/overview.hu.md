# Architektúra

**Állapot: 2026. december 24-én elfogadva.** A mappák már az itt leírt rendben vannak, és kör sincs többé. A lejátszó egyetlen bejárata, az eseményei, a Fastify, és az ábrán a részeken belül látható kisebb mappák még hátravannak: [ami még hátravan](#ami-még-hátravan). · [In English](overview.md)

## Mi fut, és ki kivel beszél

![Frontend, szerver, lejátszó és a külső eszközök, a köztük lévő csatornákkal](architecture.hu.svg)

| Rész | Felelőssége | Hol van? |
|---|---|---|
| **Frontend** | Az oldal a böngészőben: képernyők, 3D fa, szerkesztők | `frontend/` |
| **Szerver** | Eldönti, **mi** menjen és **mikor**. Minden beállítás nála van | `server/` |
| **Lejátszó** | Kiteszi a fényekre. Csak ő beszél a füzérekkel, és csak nála fut mások effektkódja | `player/` |
| **Effektek** | Az összes effekt: idő be, színek ki. Nem fut magától, a másik három használja | `effects/` |
| **Közös** | Típusok, szabályok, mintafák, matematika | `shared/` |

## A csatornák

**Hívás** az, ahol a hívó megvárja a választ. **Üzenet** az, amit elküld, és nem vár rá.

| # | Honnan → hova | Fajta | Mi megy rajta? | Leírás |
|---|---|---|---|---|
| 1 | Frontend → Szerver | hívás | HTTP és JSON: `POST` a műveletek, `GET /api/state` a teljes állapot 3 másodpercenként | [Szerver API](../contracts/http.md), [minden kérés (OpenAPI)](../api/openapi.json); az `npm run api-docs` Swagger UI-ban mutatja |
| 2 | Szerver ⇢ Frontend | üzenet | A fán lévő kép a 3D fának, ha zene vagy más program vezérli, és a mikrofonjelző értékei. Végtelen HTTP-válasz, darabokban | [Ami magától érkezik](../contracts/http.md#what-comes-by-itself) |
| 3 | Frontend ⇢ Szerver | üzenet | A szerkesztőben próbált effekt képei, és amit a telefon mikrofonja hall | [Élő képek](../contracts/code.md) |
| 4 | Home Assistant ⇄ Szerver | üzenet | MQTT: parancsok be, állapot ki | [MQTT-témák](../contracts/mqtt.md) |
| 5 | Szerver ⇄ Adatmappa | hívás | JSON-fájlok és a saját effektek | [Fájlok](../contracts/data.md) |
| 6 | Mikrofonos eszköz ⇢ Szerver | üzenet | UDP 11988: 16 hangsáv ereje, másodpercenként 50-szer. Hang soha | [Mikrofon](../contracts/music.md#a-separate-microphone-device) |
| 7 | LedFx, xLights ⇢ Szerver | üzenet | DDP, UDP 4048: kész képek | [Más fényprogramok](../contracts/player.md#pictures-of-other-light-programs) |
| 8 | Szerver → Lejátszó | hívás | Melyik effekt, mikortól, milyen fényerővel; füzérek, keresés | **[Lejátszó API](player-api.hu.md)** |
| 9 | Lejátszó ⇢ Szerver | üzenet | Események: a füzér eltűnt, új címe van, elromlott egy effekt | **[Lejátszó API](player-api.hu.md#események)** |
| 10 | Felügyelő ⇄ füzérek folyamatai | üzenet | Folyamatok közötti üzenetek. Füzérenként egy folyamat, hogy egy hiba ne állítsa meg a többit | [Lejátszó belül](../contracts/player.md) |
| 11 | Lejátszó ⇢ Fényfüzérek | üzenet | A képek, a gyártó nyelvén. Az „élsz még?” kérdés az egyetlen hívás | [Meghajtók](../contracts/driver.md) |

### Így mozdul a fa a zenére

1. A Voice PE másodpercenként 50-szer elküldi, melyik hangsáv milyen erős. *(6)*
2. A szerver megkeresi benne a hangerőt és az ütéseket, és kiszámolja a képet. *(`server/music-mode.js`)*
3. A kép a lejátszóhoz megy *(8)*, onnan a füzérekre *(11)*, és ha valaki nézi, a 3D fára is *(2)*.

A zenés effektek átalakítása után a szerver már csak a hang értékeit küldi, és a lejátszó maga rajzol, mint minden más effektnél.

### Így jut el egy választás a fényekig

Kártya megérintése → `POST /api/show` *(1)* → a szerver eldönti, hogy mehet-e, és elmenti *(5)* → `setShow` *(8)* → minden füzér folyamata átúszik rá *(10)* → fények *(11)*. A Home Assistant a 4-es csatornán ugyanebbe az útba csatlakozik be.

## Ki kit használhat

![Frontend és szerver felül, alattuk a lejátszó, az effektek és a közös kód; minden nyíl lefelé mutat](architecture-dependencies.hu.svg)

1. **A frontend csak a szervert hívja**, és csak HTTP-n. A lejátszóról nem is tud.
2. **A szerver csak a lejátszót hívja**, és csak a `player/index.js` fájlon át. A belsejébe és a meghajtókba nem nyúlhat bele. *(Még nem egészen: [ami még átnyúlik](#ami-még-átnyúlik-a-lejátszó-határán).)*
3. **A lejátszó senkit nem hív.** Amit mondani akar, azt eseményként küldi *(9)*.
4. **Az effektek nem tudják, ki futtatja őket.** Nincs bennük fájl, hálózat vagy böngésző.
5. **A közös kód senkit nem használ.**
6. **Kör nincs.** Egy teszt minden más hivatkozást elutasít. Az egyes mappák szabályai: [How it is built](../architecture.md#who-may-use-whom) (angolul).

## Ami még hátravan

| Ma | Utána |
|---|---|
| A szerver azt használja a lejátszó belsejéből, ami [lentebb](#ami-még-átnyúlik-a-lejátszó-határán) áll | Egyetlen bejárat: `player/index.js` |
| A füzérek felügyelete és keresése a szerverben van: `server/keeper.js`, `player-process.js`, `string-lights.js`, `light-watch.js`, `lights-around.js` | A lejátszóban |
| Mások effektkódját a szerver és a lejátszó is futtatja | Csak a lejátszó futtatja; a szerver megkéri, hogy próbálja ki |
| A szerver kérdezgeti, hogy vannak a füzérek | A lejátszó jelzi, ha változik valami |
| Az API kéréseit saját kód kezeli, a sémák csak leírják őket | [Fastify](https://fastify.dev): a kérés sémája a bemenetet is ellenőrzi |

### Ami még átnyúlik a lejátszó határán

A `tests/architecture.test.js` ehhez a listához tartja a szervert. Rövidülhet, de nem nőhet. Ezen kívül a `server/player-process.js` indítja a `player/player.js` programot, füzérenként egy folyamatban.

| A lejátszóból | Ki használja | Mire | Utána |
|---|---|---|---|
| `player/effects.js` | `server/api.js`, `server/home-assistant/link.js`, `server/home-assistant/orders.js`, `server/home.js`, `server/main.js`, `server/own-shows.js`, `server/play-on.js`, `server/settings-check.js`, `server/settings-restore.js`, `server/tree.js` | Milyen műsorok vannak, és az effektek újratöltése, ha egy fájl változik | saját katalógus, az `effects`-ből |
| `player/run.js` | `server/flash-check.js`, `server/lookout.js` | Egy effekt képei, hogy kiderüljön, villog-e | `checkFlashing` |
| `player/own-files.js` | `server/own-effects.js`, `server/own-versions.js`, `server/settings-backup.js`, `server/settings-check.js` | Mi lehet egy saját effekt fájljának neve, és a beolvasása | `shared` |
| `player/trial.js` | `server/own-effects.js` | Egy saját effekt kipróbálása | `tryEffect` |
| `player/drivers/index.js` | `server/entries.js`, `server/home.js`, `server/keeper.js`, `server/overlaps.js`, `server/points.js`, `server/settings-restore.js`, `server/setup.js`, `server/string-lights.js` | Milyen fajta fények vannak, a keresésük, és hogy két bejegyzés ugyanaz a füzér-e | `listDrivers`, `searchLights`, `checkString`; a füzérek felügyelete átkerül a lejátszóba |

A viselkedés, az oldal, a beállítások és az API címei nem változnak.

**Csomagok.** A futó programban az API alatti Fastify az egyetlen külső könyvtár, ezt egy `npm install` hozza. Az oldalon nincs fordítási lépés és keretrendszer.

**Ez változhat.** Ha valami új nem fér bele, az ábrát igazítjuk, indoklással: [Döntések](decisions.md) (angolul).

**Amit szándékosan nem építünk most:** a lejátszó külön gépen való futtatását. A határ készen áll rá: az API-n csak egyszerű adat megy át. Hiányzik hozzá a hálózati kapcsolat és a hitelesítés, az órák összehangolása, és hogy a lejátszó egyedül is továbbmenjen, ha a szerver eltűnik.
