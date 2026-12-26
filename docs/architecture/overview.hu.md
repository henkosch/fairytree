# Architektúra

**Állapot: 2026. december 24-én elfogadva.** A mappák már az itt leírt rendben vannak, kör sincs többé, és a lejátszónak egyetlen bejárata van, ahonnan eseményeket küld. A webes API-t a Fastify szolgálja ki. A szerverben és a lejátszóban már minden témának külön mappája van, és a fájlok neve a szokásos szóval mondja meg, mit csinálnak; hogy mi hol van, a [`server/`](../../server/README.md) és a [`player/`](../../player/README.md) táblázata mutatja. · [In English](overview.md)

## Mi fut, és ki kivel beszél

![Frontend, szerver, lejátszó és a külső eszközök, a köztük lévő csatornákkal](architecture.hu.svg)

| Rész | Felelőssége | Hol van? |
|---|---|---|
| **Frontend** | Az oldal a böngészőben: képernyők, 3D fa, szerkesztők | `frontend/` |
| **Szerver** | Eldönti, **mi** menjen és **mikor**. Minden beállítás nála van | `server/` |
| **Lejátszó** | Kiteszi a fényekre. Csak ő beszél a füzérekkel. Mások effektkódja nála elzárva fut, az oldalon pedig a saját zárt dobozában; a szerver egyet sem futtat | `player/` |
| **Effektek** | Az összes effekt: idő be, színek ki. Nem fut magától, a másik három használja | `effects/` |
| **Közös** | Típusok, szabályok, mintafák, matematika | `shared/` |

## A csatornák

**Hívás** az, ahol a hívó megvárja a választ. **Üzenet** az, amit elküld, és nem vár rá.

| # | Honnan → hova | Fajta | Mi megy rajta? | Leírás |
|---|---|---|---|---|
| 1 | Frontend → Szerver | hívás | HTTP és JSON: `POST` a műveletek, `GET /api/state` a teljes állapot 3 másodpercenként | [Szerver API](../contracts/http.md), [minden kérés (OpenAPI)](../api/openapi.json); az `npm run api-docs` Swagger UI-ban mutatja |
| 2 | Szerver ⇢ Frontend | üzenet | **[Az eseménycsatorna](#az-eseménycsatorna):** minden, ami magától érkezik az oldalra | [Ami magától érkezik](../contracts/http.md#what-comes-by-itself) |
| 3 | Frontend ⇢ Szerver | üzenet | A szerkesztőben próbált effekt képei; és amit a telefon mikrofonja hall: értékek, hang soha | [Élő képek](../contracts/code.md) |
| 4 | Home Assistant ⇄ Szerver | üzenet | MQTT: parancsok be, állapot ki | [MQTT-témák](../contracts/mqtt.md) |
| 5 | Szerver ⇄ Adatmappa | hívás | JSON-fájlok és a saját effektek | [Fájlok](../contracts/data.md) |
| 6 | Mikrofonos eszköz ⇢ Szerver | üzenet | UDP 11988: 16 hangsáv ereje, másodpercenként 50-szer. Hang soha | [Mikrofon](../contracts/music.md#a-separate-microphone-device) |
| 7 | LedFx, xLights ⇢ Szerver | üzenet | DDP, UDP 4048: kész képek | [Más fényprogramok](../contracts/player.md#pictures-of-other-light-programs) |
| 8 | Szerver → Lejátszó | hívás | Melyik effekt, mikortól, milyen fényerővel; mit hall egy mikrofon; füzérek, keresés | **[Lejátszó API](player-api.hu.md)** |
| 9 | Lejátszó ⇢ Szerver | üzenet | Események: a füzér eltűnt, új címe van, elromlott egy effekt, vagy villogna | **[Lejátszó API](player-api.hu.md#események)** |
| 10 | Felügyelő ⇄ füzérek folyamatai | üzenet | Folyamatok közötti üzenetek. Füzérenként egy folyamat, hogy egy hiba ne állítsa meg a többit | [Lejátszó belül](../contracts/player.md) |
| 11 | Lejátszó ⇢ Fényfüzérek | üzenet | A képek, a gyártó nyelvén. Az „élsz még?” kérdés az egyetlen hívás | [Meghajtók](../contracts/driver.md) |

### Az eseménycsatorna

Amit a szerver magától mond az oldalaknak, az mind ezen az egy csatornán megy *(2)*. Az oldal megnevezi, melyik témák érdeklik, és mindegyikről megkapja, mi a helyzet, utána pedig azt, ami új.

| Téma | Mi érkezik? | Kinek kell? |
|---|---|---|
| `pictures` | a fán lévő képek, amelyeket az oldal maga nem tud megrajzolni: egy másik fényprogram vagy egy fényműsor képei | a 3D fának |
| `heard` | amire a fán lévő effekt mozog | a 3D fának |
| `sound` | milyen erős a hang az egyes mikrofonos eszközöknél | a mikrofonjelzőknek |
| `light_show` | melyik fényműsor megy és mikortól, vagy hol áll, miközben valaki odébb húzza a vonalat; és mely készülékeken szól a zenéje | a fényműsorok lejátszójának és a képükön futó vonalnak |

- **A szabály:** ami magától érkezik, az itt egy újabb téma. Események más úton nem érkezhetnek. Amit valaki az oldalon csinál, az sima kérés *(1)*.
- **Nem tudja, mit visz.** A csatorna újracsatlakozik, észreveszi, ha egy kapcsolat szó nélkül megszakadt, és lassú hálózaton kevesebbet küld. Hogy mit jelent egy üzenet, azt csak az tudja, aki a témát írja, és aki olvassa.
- **Tudja, ki van ott.** Az oldal megmondhatja, hogy ki ő, és a szerver onnantól tudja, ott van-e még. Tíz másodperc kihagyás még nem számít távozásnak, az elköszönés viszont azonnal érvényes. Aki szó nélkül tűnik el, arról fél perc után derül ki. Saját életjelet senki ne építsen. *(`server/lib/presence.js`)*
- **A szállítás módja cserélhető.** Ma egy végtelen HTTP-válasz, darabokban; [az indoklás](decisions.md#26-december-2026-one-event-channel-and-it-stays-http-streaming) angolul olvasható. Egy másik megoldás a két `event-channel.js` fájlt érintené, a `server/api` mappában pedig a két útvonalat, a leírásukat és azt, hogyan jelentkezik be egy kapcsolat. Egyetlen témát és egyetlen képernyőt sem.
- **Még nincs rajta:** a fa állapota. Azt az oldal ma is 3 másodpercenként kérdezi le *(1)*. A terv szerint később ebből is téma lesz. Két panel is újra meg újra kérdez, amíg nyitva van: a Home Assistant és a 3D felmérés.

### Így mozdul a fa a zenére

Némelyik effekt hangra mozog. Ugyanolyan effekt, mint a többi, csak az idő mellett azt is megkapja, mi hallatszik éppen.

1. A Voice PE másodpercenként 50-szer elküldi, melyik hangsáv milyen erős *(6)*; vagy egy telefon hallja a zenét, és megmondja, milyen hangos, és mikor jön egy ütés *(3)*.
2. A szerver megkeresi a hangerőt és az ütéseket abban, amit a Voice PE küld, és eldönti, kit kövessen a fa. *(`server/inputs/tree-sound.js`)*
3. Ezek az értékek a lejátszóhoz mennek *(8)*, amely megrajzolja és kiküldi a képet *(11)*; és ha valaki nézi, a 3D fához is *(2)*, amely szintén maga rajzol.

Ha egy mikrofon sem figyel, nincs mit küldeni: minden füzér és minden oldal ugyanazt a kitalált ritmust számolja ki az időből.

### Így jut el egy választás a fényekig

Kártya megérintése → `POST /api/show` *(1)* → a szerver eldönti, hogy mehet-e, és elmenti *(5)* → `setShow` *(8)* → minden füzér folyamata átúszik rá *(10)* → fények *(11)*. A Home Assistant a 4-es csatornán ugyanebbe az útba csatlakozik be.

## Ki kit használhat

![Frontend és szerver felül, alattuk a lejátszó, az effektek és a közös kód; minden nyíl lefelé mutat](architecture-dependencies.hu.svg)

1. **A frontend csak a szervert hívja**, és csak HTTP-n. A lejátszóról nem is tud.
2. **A szerver csak a lejátszót hívja**, és csak a `player/index.js` fájlon át. A belsejébe és a meghajtókba nem nyúlhat bele.
3. **A lejátszó senkit nem hív.** Amit mondani akar, azt eseményként küldi *(9)*.
4. **Az effektek nem tudják, ki futtatja őket.** Nincs bennük fájl, hálózat vagy böngésző.
5. **A közös kód senkit nem használ.**
6. **Kör nincs.** Egy teszt minden más hivatkozást elutasít. Az egyes mappák szabályai: [How it is built](../architecture.md#who-may-use-whom) (angolul).

## Ami mástól van

A webes API-t a [Fastify](https://fastify.dev) szolgálja ki, a bejövő adatokat pedig a kérés sémája ellenőrzi, az [Ajv](https://ajv.js.org) segítségével. A futó programban ez a kettő az összes külső könyvtár, az `npm ci` hozza őket, és csak a szerver használja. Az oldalon nincs fordítási lépés és keretrendszer.

**Ez változhat.** Ha valami új nem fér bele, az ábrát igazítjuk, indoklással: [Döntések](decisions.md) (angolul).

**Amit szándékosan nem építünk most:** a lejátszó külön gépen való futtatását. A határ készen áll rá: [a bejáraton](player-api.hu.md) csak egyszerű adat másolata megy át. A `player/index.js` ma a szerver folyamatában fut, és vele a füzérek felügyelete, a kérdezett meghajtók és a saját effektjeink ellenőrzése; minden füzérnek és minden idegen effektnek külön folyamata van. Hiányzik hozzá a hálózati kapcsolat és a hitelesítés, az órák összehangolása, és hogy a lejátszó egyedül is továbbmenjen, ha a szerver eltűnik.
