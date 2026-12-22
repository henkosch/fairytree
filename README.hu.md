# Magic Fairy Tree

[In English](README.md)

Gyertyák lobognak a fán, leégnek, és valahol máshol kigyúl egy új. Sarki fény hullámzik az ágak körül. A fa tövében egy kis sárkány alszik, és minden lélegzeténél felizzik a pocakja. A Magic Fairy Tree több mint hetven ilyen jelenetet tud lejátszani egy igazi karácsonyfa fényfüzérein. Tudja, melyik égő hol lóg, ezért nála a láng tényleg felfelé kúszik, az üstökös körbemegy, a hó pedig a csúcstól lefelé hull.

![Négy fa egymás mellett: piros, krém és zöld szalagok, sarki fény, tűzijáték és egy vörös lávalámpa](docs/pictures/trees.webp)

## [Próbáld ki most, a böngésződben](https://henkosch.github.io/magic-fairy-tree/)

Egy 3D-s fa, amin minden effektet és minden színt kipróbálhatsz. Nem kell hozzá füzér, telepítés vagy regisztráció.

![Az oldal: balra a 3D-s fa, jobbra az effektek kártyái](docs/pictures/page.hu.jpg)

## Mit tud?

- **Rákoppintasz egy kártyára, és a fa átvált.** Van, ami a reggeli kávéhoz jó, van, ami a bulihoz, és van egészen halvány is, elalváshoz. Mindegyikhez tartozik egy kis történet.
- **A család összes telefonja távirányító.** Az oldal azt mutatja, ami éppen a fán megy, vele egy ütemben, és nem kell hozzá alkalmazást telepíteni.
- **A magadévá teheted.** Állíts a színeken és a tempón, és ami tetszik, mentsd el saját néven. A kedvenceid válthatják egymást, az időzítés pedig magától vált a nyugis reggelről az estére, aztán az éjszakára.
- **Gondoskodik magáról.** Ha elmegy az áram vagy a wifi, utána megkeresi a füzéreket, és onnan folytatja, ahol a többi tart.
- **Otthon marad.** A saját gépeden fut, semmit nem küld az internetre. Nem kell hozzá fiók, és nincs mögötte felhő.

![Az oldal telefonon: a fa mindig felül marad, alatta görgethetők a kártyák; mellette a színek és a tempó beállítása](docs/pictures/phone.hu.jpg)

Néhány effekt villog. Ha ez valakinek nálatok nem tesz jót, a menüben mindenki számára kikapcsolhatod őket.

## Indulás öt perc alatt

Kell egy gép, ami bekapcsolva marad, amíg a fa világít (PC, Mac vagy Raspberry Pi), rajta pedig a [Node.js](https://nodejs.org), legalább a 22.15-ös. Aztán:

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    node server.js

A Windows megkérdezi, hogy a Node.js használhatja-e a hálózatot: engedélyezd a magánhálózatokon, különben sem a telefonok, sem a füzérek nem érik el. Aztán nyisd meg a <http://localhost:8765> címet. Először egy szimulált fán játszik, úgyhogy nyugodtan körülnézhetsz. Ha kész vagy, az oldal megkeresi a hálózaton a füzéreidet, megvillogtatja őket, hogy lásd, melyik melyik, és megkérdezi, hogyan tekerted fel őket.

A [telepítési útmutató](docs/install.hu.md) lépésről lépésre végigvezet, git nélkül és Dockerrel is, és azt is megmutatja, hogyan induljon el magától. Igazi füzéren eddig Windowsról ment; otthoni Raspberry Pi-n és Macen lehet, hogy te leszel az első, és nagyon kíváncsiak vagyunk, hogy sikerült. Ha jelszót tennél rá, olvasd el a [Biztonságban otthon](docs/security.hu.md) oldalt.

## Milyen füzérekkel megy?

| Füzér | Mennyire próbáltuk ki |
|---|---|
| **Govee H80C4** | Két füzér, egyenként 200 égővel, egy windowsos gépről, azon a fán, amelyikhez készült. |
| Más Govee füzérek, amelyeknél a Govee alkalmazásban van *LAN control* | Elvileg ugyanezt a nyelvet értik. Visszajelzés még nem jött róluk. |
| WLED, Twinkly és a többi | Még nem. A helyük készen áll: egy driver egyetlen fájl, és [ez az útmutató](docs/drivers.md) segít megírni (angolul). |

A tiéd működik? Vagy épp nem? Mindkettőről érdemes [pár sort írni](https://github.com/henkosch/magic-fairy-tree/issues/new/choose), magyarul is lehet. Ez a táblázat csak ebből tud nőni.

## Mutasd meg neki a fádat

Eleinte egy kitalált fán játszik, amelyen nagyjából úgy futnak a füzérek, mint a tiéden, és már az is szép. De a te fádon máshogy lógnak az égők. Vedd fel a villogó fát a telefonoddal három-négy helyről, és a program kiszámolja, melyik égő hol van. Nagyjából tíz perc, és nem kell hozzá semmi különleges, mesterséges intelligencia sem; a gépre kell egy ingyenes program, az [ffmpeg](https://ffmpeg.org), az olvassa be a videókat: [A fád felmérése](docs/scanning.hu.md). A demóban látható fa is igazi, így mértük fel.

## Csinálj saját effektet

- **Kód nélkül:** az oldal effektműhelyében sávokat, szalagokat, hóesést és csillogást rakhatsz egymásra, mindet a maga színeivel és tempójával, és azonnal látod a fán. Ha nem tudod, hol kezdd, ott a „Lepj meg!” gomb. A műhelyt a [demóban](https://henkosch.github.io/magic-fairy-tree/) is megtalálod.
- **Kóddal, a böngészőben:** az effektíró gépelés közben mutatja a fán, amit írsz. A bevezető egyetlen színnel kezdődik, és bármelyik effekt kódját megnézheted. Ez is ott van a demóban.
- **MI-vel vagy kézzel:** egy effekt csak egy kis függvény. Bemegy az idő, kijön minden égő színe. Mondd el egy MI-nek, mit szeretnél látni, a többihez kap egy neki írt útmutatót. A [Saját effektek](docs/effects.hu.md) oldal megmutatja, hogyan.
- **Más fákról:** a program be tudja olvasni azokat a koordinátákat és animációs táblázatokat, amelyeket [Matt Parker fájához](https://github.com/standupmaths/xmastree2021) készítenek, és a Pixelblaze térképeit is. Ezt egyelőre csak kódból lehet, gomb még nincs hozzá az oldalon.

Hogy hogyan áll össze az egész, azt [a kód térképe](docs/architecture.md) írja le (angolul).

## Szállj be te is

Egy mondat a füzéredről, egy jobb fordítás, egy új effekt, egy driver: mindennek örülünk. A [Hogyan segíthetsz](CONTRIBUTING.hu.md) rövid. Hogy melyik változatban mi lett új, az a [változások listájában](CHANGELOG.md) van (angolul).

## Köszönet és apró betű

- A 3D-s fát a [three.js](https://threejs.org) rajzolja (MIT licenc). Az effektíró a [CodeMirror](https://codemirror.net) szerkesztőt használja (MIT licenc). A betűk: [Inter](https://rsms.me/inter/) és [Fraunces](https://github.com/undercasetype/Fraunces) (SIL Open Font License). Mindegyik a program része, a licencük ott van mellettük a [web/vendor](web/vendor) mappában.
- Az egyik beépített fa Matt Parker 2021-es fája, a koordinátái [az ő tárolójából](https://github.com/standupmaths/xmastree2021) valók (MIT licenc).
- Ez egy hobbiprojekt. Nem a Govee vagy más füzérgyártó készítette, nem ellenőrizték és nem is támogatják; a nevük az övék.
- Maga a program [MIT licencű](LICENSE): használd, alakítsd, add tovább.
