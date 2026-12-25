# Közreműködés

[In English](CONTRIBUTING.md)

A legtöbb módjához nem kell programozni.

## Mutasd meg a fádat

Fénykép vagy videó a fádról, vagy egy effektről, ami tetszik: [ide](https://github.com/henkosch/fairytree/discussions/new?category=show-and-tell) várjuk. Bárki láthatja, ezért nézd meg, mi látszik még a képen, és a helyadatok nélkül oszd meg: a telefonnal készült fotóban és videóban benne lehet, hol laksz.

## Visszajelzés a füzéredről

A legnagyobb segítség, ha megírod, milyen típusú füzérrel próbáltad a programot, és működött-e. A sikertelen próba is hasznos információ. Erre [űrlap](https://github.com/henkosch/fairytree/issues/new/choose) van, magyarul is kitölthető. Az eszközeid címét és azonosítóját ne add meg. A napló (Home Assistantban az alkalmazás oldalán, egyébként a `http://localhost:8765/api/log` oldalon) ezeket nem tartalmazza, így változtatás nélkül bemásolható.

## Hibajelentés

Írd le, mit csináltál, mi lett volna a várt eredmény, és mi történt helyette. A többi szükséges adatot az űrlap kéri be.

## Szövegek javítása

A kezelőfelület szövegei a `shared/locales` mappában vannak, nyelvenként külön mappában, a felület részei szerint külön fájlokban. Javítsd ki, ami hibás, futtasd le az `npm test` parancsot, és küldd el. Az effektek történeteinél a hangulat fontosabb, mint a szó szerinti fordítás.

## Fejlesztés

    git clone https://github.com/henkosch/fairytree.git
    cd fairytree
    npm ci --ignore-scripts
    npm test
    node server.js --no-players

A Node 22.15-ös vagy újabb változata kell hozzá. Az `npm ci` a szerver néhány csomagját és az `npm run lint` eszközét tölti le; a kezelőfelületnek, a lejátszónak és az effekteknek nincs külső függőségük. A `--no-players` kapcsolóval csak a kezelőfelület indul el, a program nem kommunikál a füzérekkel.

- A mappák a program részei: `frontend`, `server`, `player`, `effects` és `shared`. Mindegyikben van egy rövid, angol `README.md`. A kód szerkezetét az [architecture.md](docs/architecture.md) mutatja be egy oldalon: mi fut, mi hol van, melyik szó mit jelent. Innen érhetők el a részek közötti megállapodások is.
- Nagyobb változtatás előtt nyiss egy issue-t, hogy ne dolgozzon ugyanazon több ember.
- A kód legyen egyszerű és olvasható. A megjegyzések az okokat írják le, egyszerű angolsággal. A mieink és a tesztek nevei gyakran mesélősek; ezt nem kell utánoznod, és senki sem fogja kérni. Újabb külső csomagot ne használj: a szerverben a Fastify és a sémáit ellenőrző Ajv az egyetlen. Az `npm run lint` megtalálja a szokásos hibákat; az eszköze csak a fejlesztéshez kell.
- A kódban sehol ne vizsgáld, hogy valami `undefined`-e: ami kimaradhat, annak a szétbontásnál adj alapértéket, vagy használd a [shared/given.js](shared/given.js) függvényeit. Nálunk a „semmi” értéke mindig `null`.
- A felhasználóknak szóló leírások angolul és magyarul is megvannak, azonos felépítéssel. Mindkét változatot módosítsd. Ha az egyik nyelven nem tudod megírni, jelezd a pull requestben. A fejlesztői leírások angol nyelvűek.
- Személyes adat ne kerüljön a tárolóba. Az `npm run privacy` megkeresi a hálózati címeket és az eszközazonosítókat.

Minden teszt legyen sikeres. Egyikhez sem kell füzér:

| Parancs | Mit csinál |
|---|---|
| `npm test` | a gyors tesztek, körülbelül egy perc: munka közben ezt futtasd |
| `npm run test:real` | valódi időzítéssel, egymás után futtatja a szervert és a lejátszókat indító teszteket: nagyjából tíz perc, beküldés előtt |
| `npm run test:all` | mindkettő |

A `main` ág csak pull requesttel változik. A tesztek mindegyikre maguktól lefutnak, nagyjából tíz perc alatt, és akkor vonható össze, ha az `all` nevű zöld. Ha csak a honlap vagy a leírások változnak, a hosszúak kimaradnak, és az egész nagyjából három perc.

## Új effekt

Először saját fájlként próbáld ki, a `data/effects` mappában vagy a kezelőfelület effektírójában. Az [AGENTS.md](AGENTS.md) leírja, hogyan, és azt is, mi mutat jól egy valódi fán. Ha a programmal együtt jelenjen meg:

1. Tedd a fájlt a megfelelő csoport mappájába, például `effects/calm/tide.js`, és adj neki `id`-t: ez a fájl neve. A segédfüggvényeket a `'../helpers.js'` fájlból importáld, mást ne: az effektszerkesztőben mások is megnyitják, hogy tanuljanak belőle.
2. Vedd fel az `effects/index.js` fájlba: egy sor az importnak, és a neve a listában.
3. Írd be a nevét, a leírását és a történetét a `shared/locales/en/effects.js` fájlba, az azonosítója alá. A többi nyelven is, vagy ha azt nem beszéled: `tide: 'TO TRANSLATE'`.
4. Adj neki helyet a kártyák között: `SHOWCASE` az `effects/engine/catalogue/catalogue.js` fájlban.
5. Az `npm run record -- tide` rögzíti, mit rajzol, és megméri, villog-e. Ha a parancs kéri, írd bele: `flashes: true`.
6. Az `npm run check -- tide` és az `npm run sheet -- tide` fa nélkül is megmutatja, milyen, az `npm run check -- tide --tree 1x50,3x100` pedig más fákon.
7. Az `npm test` megmondja, mi hiányzik még.
8. Az `npm run clips -- tide` elkészíti a kártya videóját. Chrome és ffmpeg kell hozzá; ha nincs, ezt hagyd ránk.

Az effektműhelyben készült recept az első két lépés helyett az `effects/recipes/index.js` fájlba kerül. Ha egy effektet szándékosan módosítasz, az 5. lépést ismételd meg: a `tests/frames.json` minden effekt ujjlenyomatát tartalmazza, így a nem szándékos változás kiderül.

## Új illesztőprogram

Olyan füzérhez, amelyet a program még nem ismer:

1. Másold le a `player/drivers/_template.js` fájlt `player/drivers/mylights.js` néven, és adj neki `id`-t (a fájl neve) és `name`-et. A program a következő indításkor megtalálja.
2. Írd meg az `open` és a `paint` függvényt, utána a `health`, végül a `discover` következik. A [drivers.md](docs/drivers.md) végigvezet rajtuk.
3. Vegyél fel neki egy sort a `tests/drivers.real.js` fájlba, a sablon sorai mellé, és futtasd: `node --test tests/drivers.real.js`. A saját gépeden futó, utánzott füzérrel teszteld, ahogyan a `tests/help/fake-govee.js` teszi.
4. Játszd le egy estén át a valódi füzéren, és mérd meg, amit a [drivers.md](docs/drivers.md#what-to-measure) felsorol.
5. A pull requestben írd le, melyik típussal próbáltad, és mi történik áramszünet után.

## Új nyelv

1. Másold le a `shared/locales/en` mappát például `shared/locales/fr` néven: ez a nyelv kétbetűs kódja.
2. Vedd fel a `LANGUAGES` listába a `frontend/ui/i18n.js` fájlban, a saját nyelvén írt nevével.
3. Fordítsd le a szövegeket. Amit későbbre hagysz, az legyen `'TO TRANSLATE'`: egyetlen szöveg vagy egy egész fájl (`export default 'TO TRANSLATE';`). Ott a felület az angolt mutatja. Csak a `sign_in.js` fájlnak kell teljesnek lennie. A `code.js` és a `helpers.js` a programozóknak szóló Effektíró szövege: ez a munka fele, és nyugodtan várhat.
4. Az effektek neve mind különböző legyen, mert a Home Assistant is felsorolja őket. Hosszú szóban a `\u00ad` jelöli, hol választható el.
5. Az egyes füzérfajták beállításának lépései a `player/drivers/*.js` fájlokban és a `player/drivers/lib/` mappában vannak, az angol szöveg mellett (`fr: [...]`), a Home Assistant-alkalmazás beállítása pedig a `packaging/homeassistant/translations` mappában.
6. Az `npm test` felsorolja, mi vár még fordításra, és megtalálja, ami hiányzik.
7. Nézd meg a felületet a saját nyelveden, telefon szélességében is (320 képpont): a hosszú szavaknak hely kell. Először keress rövidebb szót; ha nincs, jöhet egy `:lang(fr)` szabály a `frontend/css` mappában.

A leírások egyelőre angolul és magyarul készülnek, a felület ilyenkor az angolra mutat.

## Képek és videók

Ha a kezelőfelület megjelenése változik, az `npm run pictures` készíti el újra a leírások képeit, az `npm run clips` pedig a kártyák videóit. Az összes eszköz leírása a [tools/README.md](tools/README.md) fájlban van.

## Viselkedési szabályok

A kommunikáció legyen udvarias és tárgyszerű, és feltételezzünk egymásról jó szándékot. Sértő vagy zaklató viselkedés esetén figyelmeztetés, ismétlődéskor kizárás következik.
