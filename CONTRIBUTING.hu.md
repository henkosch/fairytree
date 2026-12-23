# Közreműködés

[In English](CONTRIBUTING.md)

A legtöbb módjához nem kell programozni.

## Visszajelzés a füzéredről

A legnagyobb segítség, ha megírod, milyen típusú füzérrel próbáltad a programot, és működött-e. A sikertelen próba is hasznos információ. Erre [űrlap](https://github.com/henkosch/magic-fairy-tree/issues/new/choose) van, magyarul is kitölthető. Az eszközeid címét és azonosítóját ne add meg. A `http://localhost:8765/api/log` oldal naplója ezeket nem tartalmazza, így változtatás nélkül bemásolható.

## Hibajelentés

Írd le, mit csináltál, mi lett volna a várt eredmény, és mi történt helyette. A többi szükséges adatot az űrlap kéri be.

## Fordítás

A kezelőfelület szövegei a `web/locales` mappában vannak, nyelvenként külön mappában. Új nyelvhez másold le a `web/locales/en` mappát, fordítsd le a szövegeket, és vedd fel a nyelvet a `web/app/ui/i18n.js` fájlba. Az effektek történeteinél a hangulat fontosabb, mint a szó szerinti fordítás. A hiányzó szövegeket a tesztek jelzik.

## Fejlesztés

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    npm test
    node server.js --no-players

A programnak nincsenek külső függőségei, ezért mást nem kell telepíteni. A `--no-players` kapcsolóval csak a kezelőfelület indul el, a program nem kommunikál a füzérekkel.

- A kód szerkezetét az [architecture.md](docs/architecture.md) mutatja be egy oldalon: mi fut, mi hol van, melyik szó mit jelent. Innen érhetők el a részek közötti megállapodások is.
- Új füzértípushoz a [drivers.md](docs/drivers.md), új effekthez és MI-vel végzett fejlesztéshez az [AGENTS.md](AGENTS.md) ad útmutatást. A fejlesztői leírások angol nyelvűek.
- Nagyobb változtatás előtt nyiss egy issue-t, hogy ne dolgozzon ugyanazon több ember.
- A kód legyen egyszerű és olvasható. A megjegyzések az okokat írják le, angolul. Külső csomagot ne használj.
- Minden teszt legyen sikeres. Egyikhez sem kell füzér vagy internetkapcsolat. Az `npm test` egy percig tart. Az `npm run test:real` valódi időzítéssel, egymás után futtatja a szervert és a lejátszókat indító teszteket, ezért tovább tart. Az `npm run test:all` mindkettőt lefuttatja.
- A felhasználóknak szóló leírások angolul és magyarul is megvannak, azonos felépítéssel. Mindkét változatot módosítsd. Ha az egyik nyelven nem tudod megírni, jelezd a pull requestben.
- Személyes adat ne kerüljön a tárolóba. Az `npm run privacy` megkeresi a hálózati címeket és az eszközazonosítókat.

Ha a kezelőfelület megjelenése változik, az `npm run pictures` készíti el újra a leírások képeit, az `npm run clips` pedig a kártyák videóit.

## Effektek vizsgálata fa nélkül

- Az `npm run check` a villogást, a mozgást és a sebességet méri, tetszőleges fán: `npm run check -- --tree 1x50,3x100`.
- Az `npm run sheet -- NÉV` képeket rajzol az effektről egy PNG fájlba.
- A `tests/frames.json` minden effekt ujjlenyomatát tartalmazza a saját fánkon, így a nem szándékos változás kiderül.

## Viselkedési szabályok

A kommunikáció legyen udvarias és tárgyszerű, és feltételezzünk egymásról jó szándékot. Sértő vagy zaklató viselkedés esetén figyelmeztetés, ismétlődéskor kizárás következik.
