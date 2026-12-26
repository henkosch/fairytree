# Lejátszó API

**Állapot: 2026. december 24-én elkészült.** · [Architektúra](overview.hu.md) · [In English](player-api.md)

A szerver ezen az egy felületen át éri el a lejátszót: `player/index.js`. Csak egyszerű adat másolata megy át rajta, vagyis amit a JSON tárolni tud (`player/plain-copy.js`): függvény és közös objektum soha. Ezért később hálózaton is mehet. Egy teszt összeveti az itteni táblázatok neveit a felülettel.

```js
const player = openPlayer({ onEvent, drivers });
```

Az `onEvent` kapja [az eseményeket](#események). A `drivers` a tulajdonos saját meghajtóinak mappája, ha van ilyen: a szerver tudja, hol van, a lejátszó pedig továbbadja a füzérek folyamatainak.

A `tree` mindig egy fa azonosítója. Egy *füzér* a `strings.json` egy bejegyzése ([data.md](../contracts/data.md), angolul): `{ name, driver, address, id, leds, ... }`.

## Parancsok

Azonnal visszatérnek, válasz nincs. Ha baj van, arról esemény jön. Amit olyan fáról mondanak, amelyik nincs nyitva, azt nem hallja senki.

| Parancs | Mit csinál? |
|---|---|
| `openTree(tree, { label, layout })` | Mostantól van ilyen fa. Még nem megy rajta semmi. Ha már nyitva volt, megy tovább, és mindent újra elmondanak róla. A `label` a naplóban áll a füzérei előtt |
| `setLayout(tree, layout)` | Hol vannak az égők a térben; `null`: a kész mintafa |
| `setShow(tree, show)` | Ez menjen a fán: [lásd lentebb](#egy-műsor) |
| `setBrightness(tree, { level, over_s })` | Fényerő 0 és 1 között, ennyi idő alatt |
| `setFrameRate(tree, fps)` | Legfeljebb ennyi kép másodpercenként |
| `setSound(tree, pieces)` | Amit egy mikrofon hall, a hangra mozgó effekteknek: a következő darabok, mindegyik `{ at, level, bass, middle, treble, swell, pitches, flow, beat }` ([music.md](../contracts/music.md#a-piece-of-sound), angolul), az `at` a közös óra szerint. `null`: már senki sem figyel. Amíg nem jön egy sem, és másfél másodperccel az utolsó után az ilyen effekt kitalált ritmusra megy |
| `showPictures(tree, { parts })` | Kész képek az effekt fölött, azonnal: más program. A `parts` füzérenként egy kép: `{ rgb, eased }`, a színek base64-ben; `eased`: egyenletesre simítva. Amelyik füzérnek nincs, annál `null` |
| `showPictures(tree, { start, from, parts })` | Ugyanez előre elküldve, próbált kódhoz: `start` óta másodpercenként 30, ezek közül az első a `from` számú; a `parts` elemei `{ rgb, leds }`. A `from` számútól kezdve felváltják a még várakozó képeket |
| `endPictures(tree, { rest_s, fade_s })` | Vissza az effekthez: az utolsó kép `rest_s` ideig áll, aztán elhalványul. `start` megadásával az előre küldött képekre vonatkozik |

## Kérések

Ezekre a szerver megvárja a választ. Ha egy effekttel vagy egy füzérrel van baj, az a válaszban áll. Ha maga a kérés nem sikerül, az hiba.

| Kérés | Válasz |
|---|---|
| `setStrings({ tree: [string] })` | Azok a fák, amelyeken ez változtat, már a füzéreiken játszanak, minden mást elengedtek. Egy füzér csak arra vár, akinél a fényei voltak, akkor is, ha az egy másik fa |
| `closeTree(tree)` | A fényeit elengedte |
| `listDrivers()` | Milyen fajtákat ismer, és mit kell megadni hozzájuk: `[{ id, name, settings, silent, expert, help }]` ([driver.md](../contracts/driver.md), angolul) |
| `availableDrivers()` | Melyik használható ezen a gépen: `{ id: true, false, vagy ami hiányzik }`. Eltarthat néhány másodpercig |
| `searchLights({ address })` | A hálózaton vagy csak ezen a címen válaszoló fények: `{ found: [{ driver, id, name, address, leds }], port_taken }` |
| `checkString(string)` | Mi a baj a beállításaival, `{ key, message }`; `null`, ha a meghajtója tudja használni |
| `findOverlaps([string])` | Minden füzérhez azoknak a többieknek a sorszáma 0-tól, amelyek nem játszhatnak vele együtt: ugyanazok a fények, vagy ugyanannak a vezérlőnek ugyanazt a részét használják. Ehhez egyiket sem nyitja meg |
| `blink(tree, string)` | `true`, vagy `false`, ha nem válaszol. Lehet ezen a fán, egy másikon, vagy még sehol |
| `measuredPoints(tree)` | Füzérenként, hogy hol vannak az égői, ha a fények maguk tudják; különben `null` |
| `tryEffect(code, layouts)` | Működik-e egy saját effekt mindegyik fán, elzárva kipróbálva: `{ good: { mood, defaults, titles, stories, flashes } }` vagy `{ problem, passing }`; `passing`: máskor még jó lehet |
| `drawLightShow(show, layout)` | Egy [fényműsor](../contracts/light-shows.md) összes képkockája ezen a fán: `{ leds, count, rgb, flashes_at }`; az `rgb` base64-ben, a `flashes_at` az első másodperc, amelyben villog, vagy `null`; ha egy jelenet effektje hibázik, `{ scene, problem }`. A `show`: `{ seconds, opening_s, ending_s, scenes, sounds }`, a `sounds` név szerint az, amit egy mikrofon hallott volna. Az effekt nélküli jelenetnek lehetnek kész képkockái, `pictures`, olyanok, mint az `rgb`: így adja át a szerver a filmeket. Egyszerre csak egyet rajzol: egy újabb kérés `problem`-mel lezárja az előzőt. Semmit sem játszik le |
| `checkFlashing(tree, { effect, code, params, seconds, rest_ms })` | Villog-e az első `seconds` másodperce ezen a fán: `{ flashes }`; vagy `{ problem }`, ha egy saját effekt hibázott; vagy `null`, ha a fát közben bezárták vagy újra megnyitották |

## Események

A lejátszó küldi, választ nem vár: `onEvent({ type, ... })`. Ha a hallgató hibázik, az a naplóba kerül, és a lejátszó megy tovább.

| Esemény | Mikor? |
|---|---|
| `strings` | `{ tree, strings }`: változott valamelyik füzér állapota: válaszol-e, hány kép megy ki, mi a baj. Legfeljebb másodpercenként egyszer; ezen kívül egy fa újranyitásakor, valamint a `setStrings` elején és végén. A `seen`, vagyis hogy mikor válaszolt utoljára, a közös óra szerint értendő |
| `stringFound` | `{ tree, was, id, address }`: annak a füzérnek, amelyik `was` volt, most más a címe, vagy először mondta meg az azonosítóját. A szerver elmenti |
| `effectFailed` | `{ id, version, problem }`: egy saját effekt hibára futott: melyik, hányadik sorban, mi a hiba |
| `effectBlocked` | `{ id, version }`: egy saját effekt kétszer is megakasztotta vagy leállította a folyamatát. A szerver leveszi |
| `flashes` | `{ tree, id, params }`: ami megy, néhány másodperc múlva villogna. A szerver leveszi, mielőtt bárki látná |

## Egy műsor

`{ id, effect, params, start, fade_s, blend_s, code, covers, mayFlash }`

- `id: null` a sötét. Az `effect` rajzol, az összes beállításával (`params`); az `id` a kártya neve.
- `start`: mikor kezdődött, a közös óra szerint. Ugyanaz a kezdet más beállításokkal vagy más `id`-vel onnan folytatódik, ahol tart.
- `fade_s`: mennyi idő alatt úszik át rá az előző műsor; `blend_s`: ugyanannak a műsornak a más beállításaira.
- `code`: egy saját effekt szövege: `{ id, file, version, files }`.
- `covers: { id }`: csak egy pillanatra takarja azt a műsort; ha közben el kell engedni a fényeket, az számít.
- `mayFlash: false`: a lejátszó néhány másodperccel előre megrajzolja, megnézi, villog-e, és szól (`flashes`). Amíg mikrofont követ, inkább lágyítva rajzolja.

## Szabályok

- Minden fának saját azonosítója van, egy lejátszó több fát is kiszolgál. Ha két füzér ütközik, a korábban megnyitott fáé megy, a másikról `overlaps` a jelentés.
- **A napló:** ma mindketten ugyanabba írnak. Mindegyik maga gondoskodik róla, hogy a neki megadott fények címei és azonosítói ne kerüljenek bele.
- **Újracsatlakozás:** a szerver bármikor elölről elmondhat mindent. Az állapot nem a lejátszóé, ő csak azt tudja, amit mondtak neki. Az előtte és utána is meglévő fények mennek tovább.
- **Idő:** az effekt kezdete közös órához képest értendő, így minden füzér és a 3D fa ugyanazt a képet mutatja.
- **Saját kód:** a saját effektek elzárva, külön folyamatban futnak. A saját meghajtók a lejátszóban: abban a folyamatban, amelyik a fényeket kérdezi, és a füzérekéiben.
- Ha a szerver eltűnik, a lejátszó elengedi a fényeket, és leáll. A füzéreket felügyelő rész ma a szerver folyamatában fut, a füzéreknek egy-egy sajátjuk van.
