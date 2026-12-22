# Hogyan segíthetsz

[In English](CONTRIBUTING.md)

Ahhoz, hogy segíts, nem kell programoznod.

## Írd meg, milyen füzéred van

Milyen típus, és működik-e? Egy mondat is elég, és a „nem működik” ugyanolyan hasznos. Van hozzá [egy űrlap](https://github.com/henkosch/magic-fairy-tree/issues/new/choose), nyugodtan töltsd ki magyarul. Az eszközeid címét és azonosítóját ne írd bele. A `http://localhost:8765/api/log` oldalon lévő naplóból ezek már eleve hiányoznak, azt úgy másolhatod be, ahogy van.

## Jelezd, ha valami elromlott

Mit csináltál, mire számítottál, és mi történt helyette? A többit megkérdezi az űrlap.

## Csiszolj a szövegeken

Az oldal összes szövege a `web/locales` mappában van, nyelvenként külön. Új nyelvhez másold le a `web/locales/en` mappát, fordítsd le, és vegyél fel egy sort a `web/app/i18n.js` fájlba. A történeteket történetként fordítsd, ne szóról szóra. Hogy mi hiányzik még, azt a tesztek megmondják.

## Írj kódot

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    npm test
    node server.js --no-players

Mást nem kell telepíteni, a program nem használ csomagokat. A `--no-players` kapcsolóval csak az oldalt mutatja, és egyetlen füzérhez sem nyúl.

- [A kód térképe](docs/architecture.md) leírja, mi hol van, és miben egyeztek meg egymással a részek.
- Új füzérhez a [drivers.md](docs/drivers.md), új effekthez, és ha MI-vel dolgozol, az [AGENTS.md](AGENTS.md) segít. A programozóknak szóló leírások angolul vannak.
- Nagyobb munka előtt nyiss egy issue-t, hogy ketten ne csináljátok ugyanazt.
- Legyen egyszerű és olvasható. A megjegyzések azt mondják el, miért van valami úgy, érthető angolsággal. Csomagokat ne használj.
- Az `npm test` legyen zöld. Nem kell hozzá sem füzér, sem internet.
- Ha olyan leíráson változtatsz, amelynek angol és magyar változata is van, mindkettőt írd át. Ha az egyik nyelven nem megy, jelezd a pull requestben, és valaki segít.
- Semmi személyes ne kerüljön a tárolóba: az `npm run privacy` megkeresi a címeket és az eszközazonosítókat.

Ha a változtatásodtól másképp néz ki az oldal, az `npm run pictures` újra elkészíti a README és a felhasználói útmutató képeit, az `npm run clips` pedig a kártyák videóit.

## Légy kedves

Mindenféle korú ember tesz fényeket a fájára, mindenfelé a világon. Légy barátságos és türelmes, és feltételezd a másikról, hogy jót akar. Aki sérteget vagy zaklat másokat, azt megkérjük, hogy hagyja abba, és ha ez nem segít, mennie kell.
