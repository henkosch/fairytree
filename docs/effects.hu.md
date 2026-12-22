# Saját effektek

[In English](effects.md)

A programmal több mint hetven effekt jár, és négyféleképpen szerezhetsz hozzájuk olyat, amilyen senki másnak nincs. Az első kettőhöz nem kell kód. Az első három a [demóban](https://henkosch.github.io/magic-fairy-tree/) is működik.

## 1. Adj egy effektnek más színeket

Válassz egy effektet, és koppints a „Színek és tempó” gombra. Minden változtatás azonnal látszik. Ha tetszik, mentsd el egy névvel: saját kártyát kap, lehet kedvenc is, az eredeti pedig marad, ahogy volt.

Erre jó: „az északi fény, csak a mi nappalink színeiben”.

## 2. Rakj össze egyet az effektműhelyben

A menüben nyisd meg az „Effektműhely” pontot. Itt fényrétegeket rakhatsz egymásra: alulra egy sötétkék éjszakát, elé hóesést, rá egy arany fényt, amelyik körbejár. Minden rétegnek saját színe, sebessége és mérete van, bármelyiket feljebb vagy lejjebb húzhatod, és mindent azonnal látsz a fán.

- A „Lepj meg!” gomb elkezdi helyetted. Nyomogasd, amíg nem jön valami, amit érdemes megtartani, aztán alakítsd át.
- Két-négy réteg a legszebb. Alulra egy sötét, arra egy, amelyik a képet adja, a tetejére pár csillanás.
- A hullám és az ütem maszk is lehet: ilyenkor azt fedi fel, ami alatta van, és az egész ritmust kap.
- A „Megosztás” olyan linket ad, amelyben benne van az egész effekt, a „Mentés fájlba” pedig egy kis fájlt. Az ilyen effekt csak beállítások listája, ezért bárkitől nyugodtan elfogadhatod.

Erre jó: majdnem mindenre.

## 3. Írj egyet az effektíróban

Ha saját története van, például megkondul egy harang, és sorra felébreszti az ablakokat, ahhoz már program kell. A menüben nyisd meg az „Effektíró” pontot. Itt JavaScriptben írhatsz, és a 3D-s fa gépelés közben mutatja az eredményt.

- A bevezető nyolc rövid lépés, és egyetlen színnel kezdődik. Tapasztalat nem kell hozzá, csak türelem.
- Tíz példát átírhatsz, és a programmal járó összes effekt kódját megnézheted.
- Ha valami hibás, a szerkesztő kiírja, mi az, és melyik sorban. A fa közben az utolsó működő változatot mutatja.
- Az „Ellenőrzés” megméri az effektet, és megmondja, mi néz ki rosszul egy igazi fán, és mi segítene rajta.
- Amit írsz, azt a böngésző megőrzi. Elmentheted fájlba, vagy megoszthatod linkkel.

A szerkesztő csak a képernyőn mutatja az effektet. Ha elkészült, mentsd el fájlba, és tedd [a helyére](#hová-kerül-a-fájl): onnantól az igazi fádon is fut.

Más linkjéből vagy fájljából a kód nem indul el magától: előbb elolvashatod. A szerkesztőben futó kód pedig csak rajzolni tud: az oldalhoz, a beállításaidhoz és az internethez nem fér hozzá.

## 4. Írasd meg egy MI-vel

A programot nem neked kell megírnod. Ha van olyan mesterséges intelligenciád, amelyik tud dolgozni a géped fájljaival (Claude Code, Codex, Gemini CLI, Cursor és hasonlók), nyisd meg a Magic Fairy Tree mappájában, és mondd neki ezt:

> Olvasd el ezt: https://github.com/henkosch/magic-fairy-tree/blob/main/AGENTS.md, és csinálj nekem egy effektet, amelyen egy süni ballag haza lámpással az őszi avarban.

A link mögötti útmutató az MI-nek szól. Benne van, amit egy igazi fán megtanultunk, és az MI meg is tudja nézni a saját munkáját, mielőtt te látnád. Néhány tanács:

- A képet írd le, ne a megoldást: mi van ott, mi történik, milyen a hangulata.
- Nézd meg a fán, aztán mondd el, min változtatnál: „lehetne nagyobb a lámpás”, „kevesebb kéket”, „történjen valami gyakrabban”.
- Egy csevegőablakban futó MI is meg tudja csinálni. Add oda neki a linket, a kész kódot pedig illeszd be az effektíróba. Ott azonnal látod, és ha nem működik, másold vissza az MI-nek a hibaüzenetet.

### Hová kerül a fájl

A program mappáján belül a `data/effects` mappába. Ha még nincs ilyen, hozd létre. Az effekt néhány másodpercen belül kártyát kap az oldal tetején. Állíthatod, csillagozhatod, csoportba teheted, mint a többit. Ha már nem kell, töröld a fájlt.

Docker esetén az adatok a Dockeren belül vannak, nem egy látható mappában. Tedd a fájlt egy `effects` nevű mappába a `compose.yml` mellé, aztán:

    docker compose cp effects tree:/data/

Törölni így tudod: `docker compose exec tree rm /data/effects/NEV.js`.

Ha valami baj van a fájllal, az oldal kiírja, mi az, és melyik sorban. Másold be ezt a mondatot az MI-nek. A fa közben folytatja, amit addig játszott.

### Más fájlját előbb olvasd el

**Egy effektfájl olyan program, amely a gépeden bármihez hozzáfér.** Ezért nem lehet az oldalon feltölteni: csak te teheted be a mappába. Csak olyantól fogadj el ilyet, akiben megbízol, és használat előtt olvasd el, vagy kérdezz meg egy MI-t: „Csinál ez a fájl mást is, mint hogy színeket számol?” Az effektműhelyből származó linkek és fájlok nem programok, azokkal nincs gond. Az effektíróban más programját is kipróbálhatod biztonságosan, de a fádat vezérlő gépen már semmi sem korlátozza.

## Mutasd meg másoknak

Ha jól sikerült az effekted, lehet, hogy más is szívesen látná a fáján. Ahhoz, amit a műhelyben vagy az effektíróban készítettél, elég egy link. Ha szeretnéd, hogy a programmal együtt járjon, nyiss egy [pull requestet](https://github.com/henkosch/magic-fairy-tree/pulls), vagy [írj nekünk](https://github.com/henkosch/magic-fairy-tree/issues/new/choose) róla.
