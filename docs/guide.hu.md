# Használati útmutató

[In English](guide.md)

Ez az útmutató a kezelőfelület használatát mutatja be. Hogy mit tud a program, és mit nem, az röviden a [Mit tud a program?](features.hu.md) oldalon olvasható. A program telepítéséről a [Telepítés](install.hu.md) szól; ehhez a Home Assistantot ajánljuk.

**Tartalom:** [A kezelőfelület](#a-kezelőfelület) · [Effekt választása](#effekt-választása) · [Színek és tempó](#színek-és-tempó) · [Mintafák](#mintafák) · [Saját effektjeim](#saját-effektjeim) · [Saját változat mentése](#saját-változat-mentése) · [Kedvencek és csoportok](#kedvencek-és-csoportok) · [Időzítés](#időzítés) · [Fényfüzérek beállítása](#fényfüzérek-beállítása) · [A fa felmérése](#a-fa-felmérése) · [Effektműhely](#effektműhely) · [Effektíró](#effektíró) · [Villogó effektek](#villogó-effektek) · [Zenére mozgó effektek](#zenére-mozgó-effektek) · [Más fényprogramok](#más-fényprogramok) · [Fényműsorok](#fényműsorok) · [Megosztás és videó](#megosztás-és-videó) · [Több karácsonyfa](#több-karácsonyfa) · [Minden beállítás mentése és visszatöltése](#minden-beállítás-mentése-és-visszatöltése) · [Hibaelhárítás](#hibaelhárítás)

## A kezelőfelület

![A kezelőfelület: balra a 3D-s fa, jobbra a fényerő, a szűrők és az effektek kártyái](pictures/page.hu.jpg)

Hogy hol nyitható meg, az attól függ, hol fut a program:

- **Home Assistantban:** koppints az oldalsávban a **Magic Fairy Tree** pontra, böngészőben vagy a telefonod Home Assistant alkalmazásában. Ha nincs ott, kapcsold be a **Megjelenítés az oldalsávban** kapcsolót az alkalmazás oldalán: **Beállítások → Alkalmazások → Magic Fairy Tree**.
- **Saját gépen:** nyisd meg a `http://CÍM:8765` címet bármelyik, ugyanazon a hálózaton lévő telefon vagy számítógép böngészőjében. A `CÍM` annak a gépnek a címe, amelyen a program fut; ha kézzel, egy ablakban indítod, a program ki is írja.

A felület mindkét helyen ugyanaz. Ezek vannak rajta:

- **3D-s fa.** Azt mutatja, ami a valódi fán megy. Húzással forgatható, görgővel vagy két ujjal nagyítható. Széles képernyőn bal oldalt áll. Telefonon az oldal tetején van, és görgetéskor kigördül; ilyenkor csak egy keskeny sáv marad, és a benne lévő fenyős gombbal bármikor előveheted a képet, majd vissza is rejtheted, közben a lista a helyén marad. A névre koppintva az oldal tetejére jutsz. Amíg nincs valódi füzéred, az Effektműhelyben, az Effektíróban és a fa megjelenésénél a helyén marad, kicsit kisebben, mert ott azon dolgozol, amit mutat. A **3D kép elrejtése** eltünteti, a helyén maradó **3D kép** gomb pedig visszahozza. Az oldal ezt megjegyzi. A valódi fára nincs hatással.
- **‹ és ›** a futó effekt neve mellett: vissza az előző effekthez, illetve előre. Amin éppen dolgozol, az egy lépésnek számít, akármennyit változtatsz rajta. Az utolsó után a **›** a következő kártyára lép. A visszalépés a valódi fán is látszik, kivéve, ha a **Csak a képernyőn** van kiválasztva. Egy [fényműsor](light-shows.hu.md) is egy lépés; ha visszalépsz hozzá, ott várakozik a fán, ahol abbahagytad.
- **Gombok a képen:** szünet, teljes képernyő, **Mintafák**, **Videó készítése** és **3D kép elrejtése**; a **Megosztás** a kép alatt van. Telefonon a képen a szünet és a teljes képernyő látszik, a többit a **…** gomb nyitja meg. A szünet csak a képernyőn látható fát állítja meg, a valódit nem.
- **Be és Fényerő:** az egész fára vonatkoznak. A változás lágy átmenettel történik. Telefonon görgetés közben és a többi részben is kéznél van, a képernyő tetején vagy a kép alatti sávban: a kapcsoló egy koppintás, a nap ikon pedig a fényerőt nyitja meg, és azt, hogy hol induljon el az effekt.
- **Szűrők:** Mind, Nyugis, Bulis és Éjszakai; a kártyákon is ott áll, melyik milyen. A hangjegy a [zenére mozgó effekteket](#zenére-mozgó-effektek) mutatja. A nagyító a **Keresés**: az összes effekt között keres név és történet szerint, a sajátjaid között is. Az ékezetek elhagyhatók, egy elütés nem számít. Ezek alatt van a **Kedvencek, csoportok**.
- **Kártyák:** minden effektnek van egy rövid videója és leírása. A ceruza az effekt szerkesztését nyitja meg, a csillag a kedvencek közé teszi.

Az oldal részeihez ezek a gombok vezetnek. Telefonon alul, széles képernyőn jobb oldalt felül találhatók.

| Gomb | Mi van ott? |
|---|---|
| **Effektek** | A kártyák, a fényerő, a szűrők, a kedvencek és a csoportok |
| **Saját** | Minden, amit készítettél, és az új effektek készítése: az Effektműhely és az Effektíró |
| **Időzítés** | Mikor mi menjen. Az online demóban nincs időzítés |
| **Beállítások** | A valódi fák listája, a fényfüzérek beállítása, a fa felmérése, a mintafák, a villogó effektek, a [Home Assistant](home-assistant.hu.md), más fényprogramok, a zene, az oldal jelszava, a beállítások mentése és visszatöltése, a képkockák száma másodpercenként, a nyelv és a kijelentkezés |

![A felület telefonon: felül a fa, alatta a kártyák, mellette a Színek és tempó panel](pictures/phone.hu.jpg)

A **Saját**, az **Időzítés** és a **Beállítások** megőrzi, hol tartottál benne. Ha az Effektíróból átmész az Időzítésre, majd vissza a **Saját** részre, a szerkesztő ugyanazzal a szöveggel fogad, és az effekt újra elindul. A gombon egy pont jelzi, ha ott valami nyitva maradt. A kiemelt gombra koppintva az adott rész kezdőoldalára jutsz, ahogy a felső hivatkozással is. A böngésző vissza gombja ahhoz visz, amit előzőleg láttál.

A **Mintafák** a képen nyílnak meg. Egy effekt **színei és tempója** ott, ahol megnyitod: a ceruzával a kártya alatt, a kép alatti gombbal a képen. Telefonon mindkettő alulról jön fel. Az X gombbal, melléjük koppintva vagy lehúzva zárhatók be; közben minden más úgy marad, ahogy volt, és az effekt is megy tovább.

Mindenki ugyanazt a fát vezérli. Ha valaki más vált effektet, az a többiek képernyőjén is megjelenik.

## Effekt választása

Koppints egy kártyára. A fa körülbelül egy másodperc alatt átúszik az új effektbe.

Ha be van állítva valódi fényfüzér, egy kapcsoló is megjelenik:

- **Valódi fán:** a választott effekt a valódi fán is elindul.
- **Csak a képernyőn:** az effekt csak itt látszik, a valódi fa nem változik. Így nézelődés közben másokat sem zavarsz.

## Színek és tempó

![A Színek és tempó panel egy effekt színeivel és beállításaival](pictures/guide-tuning.hu.jpg)

Nyomd meg a ceruzát egy effekt kártyáján: az effekt elindul, és a kártya alatt megnyílnak a beállításai. A kép alatti **Színek és tempó** gomb ugyanezt nyitja meg az éppen futó effekthez. A lista effektenként más: jellemzően a színek, a tempó és néhány méret vagy mennyiség állítható. A ritkábban használtak a **További beállítások** alatt vannak.

A rétegekből készült effektek ehelyett az Effektműhelyben nyílnak meg, mert ott minden rétegnek saját színei vannak. A panel végén a **Továbbfejlesztés** egy beépített effekt kódjának másolatát nyitja meg az Effektíróban.

A változás azonnal látszik, a valódi fán is. A **Véletlen elrendezés** ugyanazt az effektet más véletlen elrendezéssel indítja el, az **Eredeti beállítások** pedig mindent visszaállít.

## Mintafák

![A Mintafák panel: a fák sora és egy saját mintafa részletei](pictures/guide-tree.hu.jpg)

A mintafa csak a 3D-s képen létezik. Megnézheted rajta, hogyan mutat egy effekt, és valódi fát is készíthetsz belőle. A valódi fáidat a **Beállítások → Karácsonyfáim** sorolja fel.

A mintafák a képen lévő **Mintafák** gombbal (telefonon a **…** alatt) vagy a **Beállítások → Mintafák** ponttal nyithatók meg. A fák sora oldalra húzható. Koppintásra a kiválasztott fa kerül a képre, amint megnőtt, és ami éppen megy, az folytatódik, az éppen írt effekt is.

- **Kész minták:** a felmért nappali fa, Matt Parker fája és további kilenc, eltérő alakkal, mérettel és tekeréssel. A **Tökéletes spirál** a képlettel leírt effektek írásához hasznos.
- **Új mintafa:** saját mintát készít a képen látható fából. Rögtön kap nevet. A **Részletek** alatt állítható a neve, a fenyő fajtája, a gömbdíszek, a magasság és a szélesség, a füzérek és az égők száma, valamint a tekerés módja; itt másolható és törölhető is. Legfeljebb 20 saját minta lehet, egyenként legfeljebb 1000 égővel. Ezeket ez a böngésző tárolja.
- **Valódi fa készítése ebből:** a mintához hasonló fát vesz fel a valódi fáid közé.
- **A szoba:** a falakon és a szobában látható fény erőssége.

A megosztott link a mintafát is tartalmazza a nevével együtt, így a címzett ugyanazt a fát látja.

Beállított füzérek mellett, amíg mintafa van a képernyőn, a választott effekt **csak a képernyőn** indul el. Ezt az oldal jelzi, és egy gombbal visszatérhetsz a saját fádhoz.

## Saját effektjeim

![Saját effektjeim: felül az új effekt készítésének módjai, alatta az elkészült effektek listája](pictures/guide-mine.hu.jpg)

A **Saját** gomb egyetlen listában mutat mindent, amit készítettél, bárhogyan készült is. A név alatti szó mutatja, hogyan: **Rétegek** (Effektműhely), **Kód** (Effektíró) vagy **Színváltozat** (egy kész effekt átszínezve).

- **Lejátszás:** koppints az effektre. A kóddal írt effekt az Effektíróban nyílik meg, és ott fut.
- **Szerkesztés, másolás, törlés:** a ceruzával és a mellette lévő gombokkal. Törlés előtt a program rákérdez, és a **Visszavonás** utána is visszahozza az effektet.
- **Nincs elmentve:** amin az Effektműhelyben módosítottál, kilépéskor sem vész el. A többi alatt, külön listában marad, de csak ebben a böngészőben. Az elmentett effekt minden telefonon ott van.
- **Új effekt:** rétegekből, kóddal vagy egy meglévő átszínezésével.

## Saját változat mentése

1. Állítsd be a színeket és a tempót.
2. Válaszd a **Mentés másként…** lehetőséget, és adj neki nevet.

A változat saját kártyát kap, és ugyanúgy használható, mint a beépített effektek: lehet kedvenc, bekerülhet csoportba és az időzítésbe is. Később a **Színek és tempó** panelen módosítható, átnevezhető, másolható és törölhető. Az eredeti effekt nem változik.

## Kedvencek és csoportok

![A csoportok az effektek fölött, a váltakozás kapcsolójával](pictures/guide-groups.hu.jpg)

A kártya csillagával az effekt a **Kedvencek** közé kerül. Az effektek fölött a **Kedvencek, csoportok** sor nyitja meg őket: itt választhatod ki, melyik csoport effektjei látszódjanak.

A Kedvencek mellett tetszőleges számú csoport lehet. Három előre elkészült, ezek is átírhatók: **Csendes órák**, **Buli** és **Jó éjszakát**. A **Szerkesztés** gombbal bejelölheted, mi tartozzon a kiválasztott csoportba, és átnevezheted vagy törölheted; a **+** új csoportot kezd. Egy effekt több csoportban is szerepelhet. Az **Időzítés** alól is vezet út a csoportokhoz, mert egy időpontban egy egész csoport is mehet.

**Váltakozás:** a kapcsolóval a kiválasztott csoport effektjei két-három percenként véletlenszerű sorrendben váltják egymást. Ha közben te választasz egy effektet, az is ennyi ideig marad a fán. Legalább két effekt kell hozzá.

Amíg egy csoport effektjei váltják egymást, a futó effekt neve alatt ott a csoport neve és az, hogy mennyi idő van hátra a váltásig. A **›** azonnal a következőre ugrik, a csoport nevére koppintva megjelennek az effektjei, az **×** pedig kikapcsolja a váltakozást: az marad, ami éppen megy. Ha az időzítés szerint váltakoznak, a sor ezt is jelzi, és az **×** az időzítés következő időpontjáig érvényes.

## Időzítés

![Kitöltött időzítés: reggel nyugodt fények, délután a kedvencek, este éjszakai fények, fél tizenkettőtől sötét](pictures/guide-timetable.hu.jpg)

Az **Időzítés** gomb alatt megadható, hogy mikor melyik effekt fusson. Minden bejegyzéshez beállítható:

| Mező | Mit jelent? |
|---|---|
| Mettől | A kezdő időpont. A bejegyzés a következő kezdetéig érvényes, éjfélen át is. |
| Napok | A hét mely napjain érvényes. |
| Mi menjen | Egy csoport, egyetlen effekt vagy **Fények ki**. |
| Váltás | Csoportnál: hány percenként következzen másik effekt, vagy végig ugyanaz maradjon. |
| Fényerő | Az adott időszak fényereje. |

A **Kezdés egy mintanappal** gomb kitölt egy mintát, amelyet átírhatsz. Az időzítés a fölső kapcsolóval ki- és bekapcsolható. Ha valaki más módosít vagy töröl egy időpontot, amíg nálad nyitva van, mentéskor szól az oldal; amit beállítottál, új időpontként menthető.

**Ha közben kézzel választasz effektet,** az a következő időpontig marad. A kártyák fölött megjelenik, meddig tart, és egy gombbal korábban is visszatérhetsz az időzítéshez.

**Ha egy sötét időszakban kapcsolod be a fát,** este 10 és reggel között halvány fénnyel indul.

Az időzítés annak a gépnek az óráját használja, amelyen a program fut; Home Assistantban az ott beállított időzónát.

## Fényfüzérek beállítása

![A Fényfüzérek beállítása panel két megtalált füzérrel](pictures/guide-setup.hu.jpg)

Egy fán több füzér is lehet: amit itt a listára veszel, mind ugyanarra a fára kerül. Új fát csak akkor vegyél fel, ha a lakásban egy másik karácsonyfa is áll.

Amíg nincs beállítva füzér, a program egy mintafát mutat szimulált füzérekkel. Amint elmented a sajátodat, az kerül a helyükre. A beállítás menete:

1. Dugd be a füzéreket, és csatlakoztasd őket ugyanahhoz a wifihez, amelyen a programot futtató gép is van. Govee füzérnél a Govee Home alkalmazásban kapcsold be a **LAN Control** funkciót: válaszd ki a füzért, majd koppints a fogaskerékre. A Twinkly füzért előbb a Twinkly alkalmazásban állítsd be, utána pedig zárd be az alkalmazást, mert a füzér egyszerre csak egy programra figyel.
2. Nyisd meg a **Beállítások → Fényfüzérek beállítása** pontot. A program azonnal keresni kezdi a füzéreket.
3. A **Villogjon** gomb megmutatja, melyik füzér melyik. A **Hozzáadás** felveszi a listára.
4. Add meg, hogyan vannak feltekerve: hol van az első égő, merre halad a füzér, és körülbelül hányszor megy körbe. A 3D-s fa közben mutatja az eredményt. Elég a közelítő érték.
5. Koppints a **Mentés és indítás** gombra.

Új fánál azt a mintafát is kiválaszthatod, amelyik a legjobban hasonlít a tiédre. A fa ekkor a minta megjelenését kapja, és a tekerésre vonatkozó kérdések is kitöltődnek.

A keresés a Govee és a Twinkly füzéreket, a WLED-et és a válaszoló Art-Net-vezérlőket találja meg. Minden más kézzel vehető fel, a **Valódi füzér felvétele kézzel** alatt: válaszd ki a fajtáját, és az oldal leírja, mi a teendő, és csak azt kérdezi meg, ami kell hozzá. A többi a **További beállítások** alatt van, például a színek sorrendje, ha a piros zöldnek látszik. Némelyik fajta soha nem válaszol; ezeknél az oldal kiírja, hogy nem tudja, valóban világítanak-e. Hogy melyik füzért támogatja a program, és melyiket mennyire próbáltuk ki, a [listában](../README.hu.md#támogatott-füzérek) olvasható.

Néhány füzér, például a Twinkly, a saját alkalmazásában is felmérhető. Ha ezt 3D-ben már megtetted, az oldal felajánlja, hogy átveszi az ott mért helyeket, így itt nem kell újra felmérned a fát. Az egy oldalról készült felmérés nem elég, mert nem derül ki belőle, mi van a törzs mögött.

Szimulált füzért is hozzáadhatsz: ez csak a képernyőn világít, és akkor hasznos, ha még nincs füzéred.

### Ha ki vannak kapcsolva a fények, vagy nem fut a program

- **Kikapcsolt fények:** ha te, az időzítés vagy a Home Assistant kikapcsolja a fényeket, a Govee, a WLED és a Twinkly füzérek a saját alkalmazásukban is kikapcsolnak. Áramszünet után is kikapcsolnak néhány másodpercen belül; a Govee addig is csak halványan világít. Ha közben valaki a füzér saját alkalmazásában kapcsolja be a füzért, az néhány másodperc múlva újra kialszik: a fényeket itt kapcsold be. A DDP-, E1.31- és Art-Net-vezérlők fekete képet kapnak.
- **A program leáll vagy újraindul:** a Govee füzérek halványan világítanak, vagy kikapcsolva maradnak. A többi azt csinálja, amit előtte; a WLED beállításaiban te választhatod ki, mit tegyen áramszünet után.
- **Áramszünet, vagy lefagy a gép:** a Govee füzér ilyenkor sem világít erősen. A program induláskor egyszer beállít neki egy halvány, sima színt, és a füzér ezt mutatja, amikor nem kap képeket.
- **Vissza a Govee alkalmazás jeleneteihez:** vedd le a füzért a fáról, vagy állítsd le a programot, aztán válaszd ki a jelenetet az alkalmazásban. Addig ott egy sima, esetleg nagyon halvány szín látszik.

## A fa felmérése

![A felmért térkép: a zöld égők több irányból látszottak, a narancssárgák csak egyből, a pirosak nem látszottak](pictures/guide-scan.hu.jpg)

Felmérés nélkül a program csak becsüli, hol vannak az égők. A felmérés után az effektek pontosan követik a valódi fát, ez a gyűrűknél, a síkoknál és az üstökösöknél látszik a legjobban.

1. Sötétítsd be a szobát, és nyisd meg a **Beállítások → A fa felmérése** pontot.
2. Indítsd el a villogást. Ilyenkor minden égő a saját sorszámát villogja.
3. Készíts három-négy videót különböző irányokból, egyenként legalább 20 másodperceset, mozdulatlan telefonnal.
4. Töltsd fel a videókat. Közben a lap más részeire is átmehetsz, csak ne zárd be. Az oldal jelzi, ha valamelyik nem használható, és azt is, honnan érdemes még felvenni egyet.
5. Ha elkészült a térkép, koppints az **Alkalmazás a fán** gombra. A korábbi térkép visszaállítható.

A felméréshez az [ffmpeg](https://ffmpeg.org) nevű ingyenes program is kell. A Home Assistantba telepített változatban és a Docker-változatban már benne van. Részletesen: [A fa felmérése](scanning.hu.md).

## Effektműhely

![Az Effektműhely: balra a kezdőoldal a sablonokkal, jobbra egy effekt a rétegeivel](pictures/guide-lab.hu.jpg)

Az **Effektműhelyben** programozás nélkül készíthető effekt. A **Saját → Rétegekből** ponttal nyitható meg. Az effekt rétegekből áll, amelyek egymásra kerülnek.

Kezdheted üresen, véletlenszerűen (**Lepj meg!**) vagy egy sablonból. A sablonok kész effektek; az eredeti nem változik, egy másolatot szerkesztesz. Több meglepetés közül csak az utolsó marad meg, hacsak egy korábbit nem módosítottál vagy mentettél el.

Egy effekt szerkesztése:

- **Új réteg:** tizenöt építőelemből választható, ilyen például a háttér, a sávok, a gyűrűk, a hó, a gyertyák, a csillogás és az ütem.
- **Egy réteg beállításai:** színek, sebesség, méret, erősség, és hogy hogyan keveredjen az alatta lévőkkel. A **Maszk** keverésnél az alsó réteg csak ott látszik, ahol a felső világít.
- **Sorrend:** a réteg a bal szélén lévő pontoknál fogva húzható át máshová.
- **Elrejtés és törlés:** a szem ikon ideiglenesen elrejti a réteget, a kuka törli. A **Visszavonás** visszahozza.
- **Mentés:** az effekt saját kártyát kap, és bekerül a **Saját effektjeim** közé. Átnevezni a nevére koppintva lehet. A **Mentés másolatként** és a **Mentés fájlba** a **Továbbiak** alatt van.

Ha éppen saját effekt megy, a **Színek és tempó** gomb a műhelyben nyitja meg.

Tipp: kettő-négy réteg általában elég. Alulra sötét háttér kerüljön, fölé egy mozgó réteg, legfelülre kevés csillogás.

## Effektíró

![Az Effektíró: a 3D-s fa, egy példa kódja és a példák listája](pictures/guide-code.hu.jpg)

Az **Effektíró** JavaScript-szerkesztő azoknak, akik szívesen programoznak. A **Saját → Kóddal** ponttal nyitható meg. A megírt effekt azonnal látszik a 3D-s fán, példák és lépésenkénti bevezető is van hozzá. A **Próba a valódi fán** kapcsolóval írás közben a saját fádon is látod. Ha kilépsz a szerkesztőből, vagy valaki másik effektet választ, a próba véget ér. A kódokat ez a böngésző őrzi meg, és a **Saját effektjeim** listában is ott vannak. A kész effekt fájlként letölthető, és a program `data/effects` mappájába téve ([hol van ez a Home Assistantban](install.hu.md#frissítés-mentés-és-a-fájljaid)) a valódi fán is lejátszható. Részletesen: [Saját effektek](effects.hu.md).

## Villogó effektek

![A Villogó effektek panel a kapcsolóval](pictures/guide-flashing.hu.jpg)

A gyors villogás fényérzékeny epilepsziában rohamot válthat ki. A program ezért méri, melyik effekt villog, és ezeket a kártyájukon jelzi.

A **Beállítások → Villogó effektek** pontban a **Soha ne menjen villogó effekt** kapcsolóval mindegyik letiltható. Ekkor ezek a kártyák eltűnnek, és semmilyen módon nem indíthatók el: sem kézzel, sem időzítéssel, sem másik telefonról. A zenére mozgó effektek megmaradnak: ilyenkor lágyan mennek, az ütések helyett szelíden erősödik fel a fényük. Lejátszás közben a program néhány másodperccel előre is néz, és ha egy effekt később mégis villogna, valami mást tesz fel helyette. Az új színek és beállítások ilyenkor lassan úsznak be a füzéreken. Ha a program nem tudja többé elolvasni a beállításait, akkor sem játszik le semmit, ami villog, mert nem tudni, mit választottál. A mérés segítség, nem orvosi garancia.

## Zenére mozgó effektek

Az effektek közül tíz zenére mozog. A kártyájukon egy hangjegy jelzi ezt, és a kártyák fölötti hangjegyes gomb csak ezeket mutatja. Ugyanolyan effektek, mint a többi: lehetnek kedvencek, tehetők csoportba és időzítésbe, ott vannak a Home Assistantban, átszínezhetők, és a kódjuk megnyitható az Effektíróban.

Ha figyel egy mikrofon, azt követik: a telefonodét vagy a számítógépedét, vagy **[egy külön mikrofonos eszközét](music.hu.md)** a hangszórók közelében. Ha egy sem figyel, kitalált ritmusra mennek, amelyben van dob, nyugodt rész és fokozás. Amikor egy mikrofon figyelni kezd, az effekt fokozatosan áttér arra, amit az hall.

**Hogy a telefonod vagy a számítógéped figyelje a zenét**, nyomd meg a hangjegyes gombot, majd a **Zene és mikrofon** sort, vagy nyisd meg a **Beállítások → Zene** pontot. Válaszd az **Ez az eszköz** lehetőséget, tedd olyan helyre, ahol jól hallja a zenét, nyomd meg a **Figyelés indítása** gombot, és engedélyezd a mikrofont, amikor a böngésző kéri. A gombon lévő fény és nyolc kis sáv élőben mutatja, mit hall az oldal. Néhány másodperc múlva már tudja, milyen nálad a csend, és milyen hangos a zene, a fények pedig azt követik, ami ebből kiemelkedik.

- **Melyik effekt:** a zene oldalán is ott van mind a tíz, és ott is választhatsz közülük.
- **Mikrofon:** ha a telefonnak vagy a számítógépnek több mikrofonja van, itt választhatsz közülük. A lista akkor jelenik meg, amikor a böngésző már engedélyezte a mikrofont, és a választásodat ez a böngésző jegyzi meg.
- **Valódi fán** vagy **Csak a képernyőn:** a kép alatti kapcsoló azt is eldönti, hogy a valódi fa kövesse-e a mikrofonodat.
- **Érzékenység:** az oldal a halk és a hangos zenéhez magától igazodik, ez csak egy kicsit tolja el. Akkor állíts rajta, ha a fények alig követik a zenét, vagy zene nélkül is ugrálnak.
- **Csendben** az effekt nyugodtan megy tovább, amíg megint hallatszik valami.
- **Leállítás:** az oldal akkor is tovább figyel, ha egy másik részére lépsz, vagy másik effektet választasz; ezt a képen egy gomb jelzi apró sávokkal. A **Figyelés leállítása** gombra vagy az oldal bezárásakor kapcsol ki a mikrofon. A telefon nem figyeli tovább a zenét, ha elsötétül a képernyője; ha a böngésző engedi, az oldal ébren tartja.
- **Ha többen figyelnek:** a fa azt a mikrofonos eszközt követi, amelyet kiválasztottál hozzá; ha ilyen nincs, a figyelő telefont vagy számítógépet; ha az sincs, bármelyik eszközt, amelyik küld. Két telefon közül az első számít, és ezt az oldal is kiírja.

A hangot a böngésző dolgozza fel. Nem készül felvétel, és a hang nem kerül ki onnan: a fa csak annyit tud meg, milyen hangosak a mély, a középső és a magas hangok, és mikor jön egy ütés. Ezek közül a legtöbb gyors zenére villog, és meg is van jelölve. Ha letiltottad a villogó effekteket, ezek akkor is megmaradnak, csak az ütések helyett lágyan erősödik fel a fény.

**Ha nincs mikrofon.** A böngészők csak biztonságos kapcsolaton, vagyis https címen adnak mikrofont egy oldalnak, vagy azon a gépen, amelyen a program fut. Otthon az oldal többnyire http címen nyílik meg, ezért ott nem tudja figyelni a zenét. Ezek a megoldások működnek:

- **Home Assistant https címen:** a Home Assistantot a telefon böngészőjében nyisd meg, ne az alkalmazásában, a Home Assistant Link (korábbi nevén Home Assistant Cloud) címén vagy a saját https címeden, és ott válaszd az oldalsávban a **Magic Fairy Tree** pontot. A Home Assistant alkalmazása otthon a belső címet használja, amely többnyire http. A Home Assistant Linken át az interneten keresztül jut el a fához, amit az oldal hall, ezért a fények kicsit késnek, nagyjából egyötöd másodpercet.
- **Azon a gépen, amelyen a program fut**, ha az nem Home Assistant: nyisd meg ott egy böngészőben a `http://localhost:8765` címet. Mikrofon is kell hozzá.
- **[Külön mikrofonos eszköz](music.hu.md)**, például egy Home Assistant Voice PE vagy egy ESP32 WLED-del: ekkor a fa magától követi a zenét, telefon és megnyitott oldal nélkül.
- **Az [online demó](https://fairytree.app/play/)** bármelyik telefonon figyeli a zenét, de csak a képernyőn látható fa követi.
- **A LedFx**, egy számítógépes program, az oldal nélkül is működik: [Más fényprogramok](programs.hu.md).

Telefonnal, a Home Assistant Linken át, valódi fán már kipróbáltuk. Ha nálad valami nem úgy működik, ahogy kellene, kérjük, [írd meg](https://github.com/henkosch/fairytree/issues/new/choose).

## Más fényprogramok

A LedFx, az xLights és más programok is vezérelhetik a fát. A LedFx-szel a zenére mozognak a fények. A **Beállítások → Más fényprogramok** oldalon kapcsolható be, és ott látod azt is, mit kell beírni a másik programba. Amíg onnan képek érkeznek, azok látszanak az effekted helyett, és ha leállnak, az effekt magától visszatér. Ha közben valaki az oldalon effektet választ, az kerül a fára. Lépésről lépésre: [Más fényprogramok](programs.hu.md).

## Fényműsorok

A fényműsort egy zenére írják: minden jelenetnek megvan a maga pillanata, a zene pedig telefonokon és számítógépeken szól. A **Saját effektjeim → Egy zenére írva** oldal képpel együtt felsorolja a meglévőket, ott indíthatók és tekerhetők, és ott kapcsolható be, hogy ezen a készüléken is szóljon a zene. Hogyan készül egy ilyen, és mi a teendő, ha késik egy hangszóró: [Fényműsorok](light-shows.hu.md).

## Megosztás és videó

![A megosztás linkje az oldalon](pictures/guide-share.hu.jpg)

- **Megosztás:** linket készít az éppen látható effektről, a beállított színekkel és tempóval együtt. A link az online demót nyitja meg, így annak is működik, akinek nincs telepítve a program. A te fádat senki nem tudja vele vezérelni.
- **Videó:** a **Videó készítése** hét másodperces felvételt készít a 3D-s fáról, amelyet elmenthetsz. Saját effektnél ez lesz a kártya videója is, ha a gépen van ffmpeg.

## Több karácsonyfa

Egy telepítés több fát is kezelhet. A fák listája a **Beállítások → Karácsonyfáim** részben van: itt vehető fel új fa, itt nevezhető át vagy törölhető, és innen nyitható meg mindegyiknek a füzérbeállítása és a felmérése. Minden fának saját füzérei, térképe, megjelenése, effektje, fényereje és időzítése van. A kedvencek, a csoportok és a saját effektek közösek.

Az **Új fa hozzáadása** mintafa választásával kezdődik: válaszd azt, amelyik a legjobban hasonlít a tiédre. Az új fa a minta megjelenésének és tekerésének másolatát kapja, és szimulált füzérekkel működik, amíg be nem állítod a valódiakat. Később egyik sem változik a másikkal.

**A fa megjelenése** azt adja meg, hogyan látszik a fa a 3D-s képen otthon minden képernyőn: a fenyő fajtája, a gömbdíszek, a magasság, és amíg a fa nincs felmérve, a szélesség. Mindez átvehető egy mintafáról, és a valódi fából is készíthető mintafa, amelyen szabadon próbálkozhatsz.

Két vagy több fánál az oldal tetején választható ki, melyiket szeretnéd kezelni. A **Minden fa** választásnál ugyanaz az effekt egyszerre megy az összesen. Ha csak egy fád van, ez a választó nem jelenik meg.

**A Home Assistantban** minden fa külön eszköz, ha a **Beállítások → Home Assistant** alatt csatlakoztattad: lámpa az összes effekttel, irányítópultokhoz és automatizmusokhoz. Ez mindegy, hol fut a program. Részletesen: [Home Assistant](home-assistant.hu.md).

## Minden beállítás mentése és visszatöltése

A **Beállítások → Mentés és visszatöltés** pontban minden beállításod egyetlen fájlba menthető. Akkor hasznos, ha másik gépre költözöl, vagy ha valami elromlana. Ha a program a Home Assistant alkalmazásaként fut, a Home Assistant biztonsági mentéseiben mindez már benne van.

A **Mentés fájlba** gombbal a böngésző kapja meg a fájlt, és általában a letöltések közé teszi. Benne vannak a fáid a füzérekkel, a felmért helyzetekkel és a megjelenésükkel, a kedvencek és a csoportok, az időzítés, a saját effektjeid, a fényerő és a többi beállítás. Nincs benne az oldal jelszava, a Home Assistant-kapcsolat, a felmérés és a kártyák videói és a saját illesztőprogramok. Az sincs benne, amit az Effektműhelyben vagy az Effektíróban még nem mentettél el, mert azt csak a böngésző őrzi.

A fájlban benne vannak a fények címei az otthoni hálózatodon. Magadnak készül, ne add oda másnak. Ha egy effektet szeretnél megosztani, küldj róla [linket](#megosztás-és-videó).

A **Visszatöltés fájlból** először megmutatja, mi van a fájlban. Ha igent mondasz, minden mostani beállítás helyére az kerül, ami a fájlban van. Az oldal jelszava a mostani marad. Ami le van kapcsolva, az lekapcsolva marad, a többi fény közben megy tovább, azzal a fényerővel, amelyet az időzítés vagy a fájl ad meg. Amit épp egy telefon vagy egy másik program küld a fára, az ilyenkor véget ér. A kóddal írt effekteket a program előbb kipróbálja, ezért ezek néhány másodperccel később jelennek meg.

A **Visszatöltés visszavonása** visszahozza az előtte érvényes beállításokat. A program mindig csak a legutóbbi visszatöltés előtti állapotot őrzi meg. Ha azt nem lehetne visszatölteni, például mert hiányzik egy saját illesztőprogram, az oldal erre még az igen előtt figyelmeztet.

Ha a fájl a program újabb verziójával készült, előbb frissítsd a programot. Ha a fájlban valami nem használható, semmi sem változik, és az oldal kiírja, melyik részével van baj.

## Hibaelhárítás

| Jelenség | Mit tehetsz? |
|---|---|
| Az oldal nem nyílik meg a telefonon | Home Assistantban: fut a *Magic Fairy Tree* alkalmazás? Az oldalán és a **Naplójában** látszik. Egyébként: a telefon ugyanazon a hálózaton legyen, ne a vendéghálózaton. Windowson engedélyezd a Node.js-t a tűzfalban. |
| A Home Assistantban csak annyi látszik: „401: Unauthorized” | Lejárt a hozzáférés, amellyel a Home Assistant beengedi az oldalt. Ez akkor fordul elő, ha egy ideig senki nem nézte. Böngészőben töltsd újra a Home Assistantot, telefonon zárd be teljesen az alkalmazását, és nyisd meg újra. Ha a fa még látszik, és csak egy sor jelzi, hogy az oldalt újra be kell engedni, várj egy kicsit, vagy nyomd meg az alatta lévő gombot. |
| „Nem válaszol: …” | A füzér nem kap áramot, vagy nem éri el a wifit. Amint újra elérhető, a program magától folytatja. |
| A keresés nem találja a füzért | Nézd meg, hogy a füzér és a gép egy hálózaton van-e, Goveenál pedig azt is, hogy be van-e kapcsolva a LAN Control a Govee Home alkalmazásban, a Twinkly alkalmazást pedig zárd be. Home Assistantban a *Govee lights local* integráció magának tartja fenn a Govee füzéreket: [tiltsd le](install.hu.md#govee-füzérek-amelyeket-a-home-assistant-már-vezérel). A beállításnál a *Nem találja a füzért?* alatt minden fajtához ott vannak a lépések. |
| Egy hosszú Govee füzér sötét marad, vagy csak az eleje világít | Némelyik típus az élő képeket csak az égői egy részén mutatja, és ha ennél több színt kap, semmit sem mutat. Ha sötét marad, adj meg kevesebb égőt a beállításnál: 188-at, aztán 128-at, végül 44-et (ennyit bír a H70C5). A többi égőt a program nem tudja bekapcsolni. [Amit az egyes típusokról tudunk](drivers.md#govee-strings-of-more-than-255-leds) (angolul) |
| A piros zöldnek vagy kéknek látszik a fán | A beállításnál, az adott füzér *További beállítások* részében válassz más színsorrendet. WLED-nél ezt magában a WLED-ben kell beállítani. |
| Akadozik a kép a fán | Általában gyenge a wifi a fánál, vagy túlterhelt a gép. A gépet érdemes kábellel a routerre kötni. A kevesebb képkocka is segít: **Beállítások → Képkocka másodpercenként**. |
| Az effekt helytelenül mozog a fán | Mérd fel a fát, vagy ellenőrizd a beállításnál a füzérek irányát. |
| Nem indul el egy effekt | Lehet, hogy villog, és a villogó effektek le vannak tiltva. |
| „A mentés nem sikerült” | Többnyire betelt a programot futtató gép lemeze vagy memóriakártyája, vagy már nem írható. Minden úgy maradt, ahogy a próbálkozás előtt volt. A naplóban ott van, melyik fájlról van szó. A fa közben tovább játszik. |
| A Govee alkalmazás egyszínű fényt mutat a beállított jeleneted helyett | A program induláskor halvány színt állít be a füzéren, hogy éjszaka magától ne világítsa be a szobát. Válaszd ki újra a jelenetet a Govee alkalmazásban. |
| Elfelejtett jelszó | A programot futtató gépen, a program mappájában: `node tools/password.js --remove`, Dockerben `docker compose exec tree node tools/password.js --remove`. Home Assistantban az oldal nem kér jelszót: nyisd meg ott, és a **Beállítások → Jelszó** pontban adj meg egy másikat. |

### Miért sötét egy füzér?

Nézd végig fentről lefelé. A legtöbb hiba magától megoldódik. A napló Home Assistantban az alkalmazás oldalán, a **Napló** fülön van, egyébként a `http://CÍM:8765/api/log` oldalon; a `[string 1]` jelzés mutatja, hányadik füzérről szól a sor.

| Mit nézz meg? | A naplóban | Mit jelent? |
|---|---|---|
| Ki vannak kapcsolva a fények a felületen? | `lights off` vagy `timetable 23:30 lights off` | Valaki kikapcsolta őket, vagy az időzítés. Kapcsold be. |
| Azt írja az oldal, hogy a füzér nem válaszol? | `no answer` | Nem kap áramot, nem éri el a wifit, vagy ki van kapcsolva a LAN Control. A program folyamatosan keresi, új címen is, és amint megvan, folytatja. |
| | `another string` | A címén egy másik füzér válaszol, ezért oda nem küld semmit a program, és keresi az igazit. Ha ez így marad, keresd meg újra a füzért a beállításnál. |
| | `port taken` | Ugyanezen a gépen egy másik program is használja a füzéreket, talán ennek a programnak egy második példánya. Állítsd le. Home Assistantban ez többnyire a [Govee lights local](install.hu.md#govee-füzérek-amelyeket-a-home-assistant-már-vezérel) integráció. |
| | a hiba leírása, például `the address must be an IP address` | A füzér adatai nem használhatók. Javítsd ki őket a beállításnál. |
| | `not played: another string has a part of its controller` | Két füzér a vezérlő ugyanazon univerzumaira van beállítva, vagy ugyanaz a füzér kétszer szerepel. Csak az első megy. Javítsd ki az egyiket a beállításnál, vagy vedd le. |
| Válaszol a füzér, mégis sötét marad? | újra meg újra: `player stopped (...), starting again in 10 s` | Nem indul el a programnak az a része, amely erre a füzérre rajzol. Az okát az előtte álló sorok írják le. Indítsd újra a programot, és ha ez sem segít, jelentsd a hibát. |
| | `taken over` | WLED: a gazdája mást játszik le rajta (*Override*). Kapcsold ki a WLED-ben. |
| | `switched off`, `turned down` | WLED: a saját alkalmazásában kikapcsolták műsor közben, vagy ott nagyon alacsony a fényereje. Ez a program műsor közben egyiket sem állítja át. |
| | `not shown` | A füzér válaszol, de a képek nem jutnak el hozzá, vagy nem fogadja el őket. Nézd meg a tűzfalat és a füzér saját beállításait. |
| | `never answers, so nobody can tell how it is` | A DDP- és E1.31-vezérlőknél ez a szokásos. Hasonlítsd össze az itt megadott címet és számokat a vezérlőével. |
| | `does not show our picture, starting it again` | A füzér elfelejtette a kapcsolatot, például áramszünet után. Néhány másodperc múlva helyreáll. |

Ha más hibát találsz, [jelentsd a GitHubon](https://github.com/henkosch/fairytree/issues/new/choose), magyarul is lehet. A napló segít a hiba megkeresésében, és bárhonnan másolod is ki, nem tartalmazza az eszközeid címét.
