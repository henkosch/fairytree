# Mit tud a program?

[In English](features.md)

A teljes lista arra a kérdésre, hogy „tudja-e ezt is?”. Hogy mit hogyan kell csinálni, azt a [használati útmutató](guide.hu.md) írja le.

**Mit próbáltunk ki?** Szimulált füzérekkel mindent. Valódi fán két Govee H80C4 füzérrel futott, Home Assistantból és Windowsról. Ahol az áll, hogy *csak szimulálva*, ott valódi eszközzel még senki nem próbálta; a [támogatott füzérek listája](../README.hu.md#támogatott-füzérek) ugyanezt fajtánként mutatja. Ha kipróbálod, kérjük, [írd meg, hogy ment](https://github.com/henkosch/fairytree/issues/new/choose); magyarul is lehet.

**Tartalom:** [Nézelődés és választás](#nézelődés-és-választás) · [Színek és tempó](#színek-és-tempó) · [Kedvencek és csoportok](#kedvencek-és-csoportok) · [Időzítés és éjszaka](#időzítés-és-éjszaka) · [Zene](#zene) · [Saját effekt programozás nélkül](#saját-effekt-programozás-nélkül) · [Saját effekt programozva](#saját-effekt-programozva) · [Beállítás és felmérés](#beállítás-és-felmérés) · [Több füzér és több fa](#több-füzér-és-több-fa) · [Home Assistant](#home-assistant) · [Telefonok, számítógépek és nyelvek](#telefonok-számítógépek-és-nyelvek) · [Biztonság és adatvédelem](#biztonság-és-adatvédelem) · [Működés](#működés) · [Támogatott fajták](#támogatott-fajták) · [Amit nem tud](#amit-nem-tud)

## Nézelődés és választás

- 86 effekt van benne: 45 nyugis, 35 bulis és 6 halvány, éjszakára való.
- Az effektek a fa alakjához készültek: azt is tudják, hol van az égő a térben, nem csak azt, hányadik a vezetéken.
- Minden effektnek van kártyája, rajta rövid videóval és egy-két mondatos történettel.
- A kártyák hangulat szerint szűrhetők: nyugis, bulis, éjszakai. Egy gomb a zenére mozgókat mutatja.
- A kereső a nevekben és a történetekben keres, ékezetek nélkül is, és szavanként egy elütést megbocsát.
- Egy 3D-s fa mutatja, mi megy a valódi fán; forgatható, nagyítható, és teljes képernyőre is tehető.
- A 3D-s kép megállítható vagy elrejthető, a valódi fa közben megy tovább.
- Egy effekt úgy is megnézhető a képernyőn, hogy a valódi fa nem változik.
- Két nyíllal vissza lehet lépni ahhoz, ami korábban ment, majd újra előre.
- A fények ki- és bekapcsolhatók, a fényerő 100%-tól 5%-ig csökkenthető.
- Az effektek lágyan úsznak át egymásba.
- Ha valaki egy másik telefonon effektet vált, a te oldalad is követi.
- 11 kész, különböző alakú és méretű mintafán nézhető meg egy effekt, és legfeljebb 20 sajátot is összeállíthatsz, egyenként legfeljebb 1000 égővel.
- A 3D-s fa körül a szoba világosabbra vagy sötétebbre állítható.
- Egy effekt linkként megosztható, a színeivel, a tempójával és a mintafával együtt; a link az online demót nyitja meg, a te fádat senki nem tudja vele vezérelni.
- Az oldal 7 másodperces videót tud készíteni a 3D-s fáról. Friss böngésző kell hozzá.
- Az [online demóban](https://fairytree.app/play/) telepítés nélkül is ott vannak az effektek, a zenekövetés, a saját effekt készítésének mindkét módja, a kedvencek és a mintafák.

## Színek és tempó

- Átállíthatók egy effekt színei, tempója és legfontosabb értékei, és minden változás azonnal látszik, a valódi fán is.
- Ugyanaz az effekt más véletlen elrendezéssel is elindítható.
- Egy gombbal visszaállnak az eredeti beállítások.
- A saját változatod külön néven elmenthető: saját kártyát kap, az eredeti pedig nem változik.
- Az elmentett változat módosítható, átnevezhető, másolható és törölhető.
- Ha egy elmentett változatról videót készítesz, az lesz a kártyáján is. Ehhez ffmpeg kell a programot futtató gépre.

## Kedvencek és csoportok

- A kártyán lévő csillaggal az effekt a kedvencek közé kerül.
- A kedvencek mellett saját csoportok is készíthetők; három már kész, a csendes órákra, a bulira és az éjszakára.
- Egy effekt több csoportban is lehet, és a saját effektek is csoportba tehetők.
- Egy csoport effektjei maguktól is válthatják egymást, véletlenszerű sorrendben, 2-3 percenként.
- Váltakozás közben az oldal mutatja, mennyi idő van hátra, és egy gombbal azonnal jön a következő.
- Ha közben te választasz effektet, az is végigmegy a maga idejéig, utána a csoport folytatja.

## Időzítés és éjszaka

- A nap minden szakaszára beállítható egy csoport, egyetlen effekt vagy sötétség, a hét kiválasztott napjaira.
- Minden időpontnak saját fényereje van, és csoportnál az is megadható, milyen gyakran váltson, vagy hogy maradjon végig ugyanaz.
- Egy kész mintanap is betölthető, és utána átírható.
- Amit kézzel választasz, a következő időpontig marad, vagy amíg egy gombbal vissza nem térsz az időzítéshez.
- Az időzítés kikapcsolható úgy, hogy közben megmarad.
- A halvány fényre váltás, és az éjszakai effektek közötti váltás is nagyjából 15 másodpercig tart, hogy senki ne riadjon fel rá.
- Aki éjjel bekapcsolja a fát, miközben az időzítés szerint sötét lenne, halvány fényt kap, nem teljes fényerőt.
- Ha ketten egyszerre módosítják ugyanazt az időpontot, az oldal szól, és egyikük beállítása sem vész el.
- Az időzítés a programot futtató gép órájához és időzónájához igazodik.

## Zene

- 10 zenére mozgó effekt van: *Kövek a vízben*, *Megpiszkált tűz*, *Hárman a szélben*, *Golyópálya*, *Lámpások kórusa*, *Fénylapok*, *Hangoszlopok*, *Visszatér a basszus*, *Tükörgömb* és *Forduló fénysíkok*.
- Ugyanolyan effektek, mint a többi: lehetnek kedvencek, tehetők csoportba és időzítésbe, átszínezhetők, ott vannak a Home Assistantban, és a kódjuk is megnézhető és módosítható.
- Azt követik, amit egy telefon vagy számítógép mikrofonja hall, és ha egy sem figyel, egy kitalált ritmust. A mikrofonhoz https címen megnyitott oldal kell, például a Home Assistant Linken át, vagy egy böngésző azon a gépen, amelyen a program fut; az oldal megmondja, nálad mi működik.
- A szobádhoz és a hangos vagy halk zenéhez maguktól igazodnak; az érzékenység ezt egy kicsit eltolja.
- Mehetnek csak a képernyőn vagy a valódi fán is; ezt telefonnal és valódi fával is kipróbáltuk.
- A telefon helyett külön mikrofonos eszköz is figyelheti a zenét: egy Home Assistant Voice PE a mi kiegészítésünkkel, vagy egy ESP32 WLED-del (ez utóbbi *csak szimulálva*). Egy Voice PE-vel valódi fán is kipróbáltuk. [Beállítása](music.hu.md)
- Ilyen eszközzel megnyitott oldal nélkül is minden hangra mozdulnak, és csendben is lágyan mennek tovább.
- Kiválasztható, melyik mikrofon figyeljen: a telefon vagy a számítógép mikrofonjai közül az egyik, vagy fánként egy az otthoni mikrofonos eszközök közül.
- Kis sávok élőben mutatják, mit hallanak a mikrofonok, a zene beállításainál és a fa képén is, így látszik, hogy működik-e.
- A 3D-s fa azt is mutatja, amit a mikrofonos eszköz vagy egy másik fényprogram játszik a valódi fán.
- A LedFx, az xLights és más fényprogramok DDP-n keresztül vezérelhetik a fát (*csak szimulálva*). Alapból ki van kapcsolva. [Így működik](programs.hu.md)
- Ha a másik program leáll, magától visszatér az effekted.
- **Fényműsorok:** a fa egy zenére írt műsort játszik, minden jelenetet a maga pillanatában, a zene pedig egyszerre szól telefonokon, tableteken és számítógépeken, akárhányon. Az oldal minden műsort egy képen is megmutat, rajta egy vonallal, amelyet bárhová odébb húzhatsz. A készülékek közül mindegyiknek lehet más a hangereje, és kezdhet korábban, mert a vezeték nélküli hangszórók késnek; ezt az oldal csippanásokkal be is tudja mérni. A műsor egy kis szövegfájl, amelyet egy MI is meg tud írni, és saját filmek is lehetnek benne, a fa köré tekerve (*csak szimulálva*). [Így működik](light-shows.hu.md)

## Saját effekt programozás nélkül

- Az Effektműhelyben rétegekből rakható össze egy effekt, legfeljebb 8 rétegből.
- 15 építőelem van: *Háttér*, *Pislákolás*, *Sávok*, *Szalag*, *Sarki fény*, *Gyűrűk*, *Hullámok*, *Vándorló fények*, *Gyertyák*, *Ablakok és lámpák*, *Tűz*, *Hó és lámpások*, *Csillagok*, *Csillogás* és *Ütem*.
- Minden rétegnek saját színe, sebessége, mérete és erőssége van, és az is beállítható, hogyan keveredjen az alatta lévőkkel: hozzáadva, takarva, színes üvegként vagy maszkként.
- A rétegek áthelyezhetők, másolhatók, elrejthetők és törölhetők, és minden lépés visszavonható.
- Kezdheted üresen, a 8 sablon egyikével vagy egy véletlenül összerakott meglepetéssel.
- 8 paletta van, amellyel az egész effekt egyszerre más színeket kap.
- Amit nem mentettél el, ugyanabban a böngészőben megvár.
- A rétegekből készült effekt linkként vagy fájlként továbbadható; csak beállítások vannak benne, program nincs.

## Saját effekt programozva

- Az Effektíróban JavaScriptben írható effekt, amely gépelés közben látszik a 3D-s fán.
- A bevezető 9 lépésből áll, kis feladatokkal, és kipipálja, amit megoldottál.
- 11 példa van benne, és bármelyik beépített effekt programja is megnyitható másolatként.
- A szerkesztő kiegészíti és elmagyarázza a segédfüggvényeket, színválasztója is van, és megmutatja, melyik sorban van a hiba.
- Egy ellenőrzés megméri, hogy az effekt villog-e, van-e benne elég sötét rész, mozog-e, és elég gyors-e.
- Írás közben a valódi fán is kipróbálható, és ha kilépsz, a fa visszatér ahhoz, ami előtte ment.
- A program linkként vagy fájlként továbbadható.
- Ha a valódi fán is meg szeretnéd tartani, a fájlt a `data/effects` mappába kell másolni; néhány másodperc múlva kártyát kap.
- Ha hibás a fájl, az oldal kiírja, melyik az, és melyik sorában van a hiba, a fán pedig az megy tovább, ami működött.
- Egy [MI-knek írt útmutató](../AGENTS.md) alapján egy MI is írhat effektet, ha szavakkal leírod neki; két paranccsal ellenőrizni és lerajzolni is tudja.

## Beállítás és felmérés

- A program füzér nélkül is fut, egy szimulált fán.
- Az oldal megkeresi a füzéreket a hálózaton; amit nem talál, az kézzel vehető fel, és csak azt kérdezi meg, ami az adott fajtához kell.
- Egy füzér megvillogtatható, hogy lásd, melyik az.
- Nagyjából megadod, hogyan vannak feltekerve a füzérek, vagy kiválasztod a tiédhez leginkább hasonló mintafát, és az effektek máris nagyjából illeszkednek a fára.
- 3-4 irányból készült telefonos videóból a program kiméri, hol van minden égő; ez nagyjából 10 perc. Kell hozzá ffmpeg, sötét szoba, a fát körbefutó füzér és legalább körülbelül 15 égő.
- Az oldal minden videót értékel, megmondja, honnan készüljön a következő, és a 3D-s fán mutatja, melyik égő látszott jól.
- Telefon nélkül kézzel is bejelölhetők a füzérek menetei.
- A korábbi térkép visszaállítható.
- Átvehetők azok a helyek is, amelyeket a füzér saját alkalmazásában 3D-ben mértek fel, például a Twinklynél (*csak szimulálva*).
- A 3D-s fa olyanra állítható, mint a tiéd: a fenyő fajtája, a gömbdíszek, a magasság, és a felmérésig a szélesség is.

## Több füzér és több fa

- Egy fán legfeljebb 50 füzér lehet, füzérenként legfeljebb 2000, összesen legfeljebb 5000 égővel.
- Egy fán többféle füzér is lehet, és együtt, szinkronban játszanak le egyetlen képet.
- Egy telepítés legfeljebb 10 fát kezel.
- Minden fának saját füzérei, térképe, megjelenése, effektje, fényereje és időzítése van; a kedvencek, a csoportok és a saját effektek közösek.
- Egy választással ugyanaz az effekt minden fán szinkronban elindítható.
- Egy füzér áttehető egyik fáról a másikra.
- Az időzítés átmásolható egy másik fáról.

## Home Assistant

- Az egész program futhat a Home Assistant OS alkalmazásaként: az oldal ott van az oldalsávban, és a Home Assistant belépése védi. 64 bites processzor kell hozzá.
- Minden fa megjelenhet ott lámpaként, be- és kikapcsolással, fényerővel és az összes effektjével. MQTT-bróker és Home Assistant 2024.11 vagy újabb kell hozzá; alapból ki van kapcsolva, és mindegy, hol fut a program.
- A Home Assistantban az is látszik, mi megy éppen, ki döntött így, és egy kép az effektről; kezelhetők a kedvenccsoportok, a következő effekt és az időzítés, és kiderül, válaszol-e minden füzér. Az irányítópultra van egy [bemásolható kártya](home-assistant.hu.md#kártya-az-irányítópultra).
- Egy automatizmus rövid időre is kérhet egy effektet vagy egy fényerőt, egy másodperctől egy óráig. Utána minden olyan, mint előtte: a nem mentett színek, a csoport, az időzítés vagy a lekapcsolt fa is. Egy tervrajzzal ehhez gépelni sem kell.
- Mindez automatizmusokban is használható; az [útmutatóban](home-assistant.hu.md#példa-automatizmusok) van példa alkonyra, éjfélre, ajtócsengőre, filmhez, zenelejátszóra és egy eltűnt füzérre (*csak tesztekben próbáltuk*).
- Ha alkalmazásként fut, a Home Assistant biztonsági mentéseiben a beállításaid is benne vannak.
- A brókerhez vezető kapcsolat titkosítható (*csak szimulálva*).
- Más, MQTT-t ismerő programok, például a Node-RED, ugyanígy vezérelhetik a fát. [A témák listája](contracts/mqtt.md) (angolul)

## Telefonok, számítógépek és nyelvek

- Az oldal az otthoni hálózat bármelyik telefonjának, táblagépének vagy számítógépének a böngészőjében működik, ezekre semmit nem kell telepíteni.
- Egyszerre többen is használhatják.
- Telefonon görgetés közben is kéznél marad a kapcsoló és a fényerő.
- Az oldal 3 nyelven használható: angol, német és magyar. Németül az Effektíró még angol nyelvű.
- Az útmutatók angolul és magyarul olvashatók.
- Az oldal a böngésződ nyelvén nyílik meg, de másik nyelv is választható.
- A gombok és a beállítások billentyűzettel is kezelhetők.
- A kártyák videói nem mozognak, ha az eszközödön kevesebb mozgást kértél.
- Frissítés után a megnyitott oldal magától újratölt.

## Biztonság és adatvédelem

- A gyorsan villogó effekteket jelölés mutatja a kártyájukon; a 86 effektből ilyen 18.
- Egy kapcsoló minden villogást távol tart a fától, bárhonnan indulna: kézzel, időzítéssel, a Home Assistantból, más fényprogramból vagy saját effektben. A zenére mozgók megmaradnak, csak az ütések helyett lágyan erősödik fel a fényük. Ez segítség, nem orvosi garancia.
- Az oldalnak legalább 8 karakteres jelszó adható, az oldalon vagy egy paranccsal; ha elfelejted, ugyanaz a parancs törli.
- A Home Assistantban csak az nyithatja meg az oldalt, aki oda belépett, hacsak meg nem nyitod az otthoni hálózat felé is.
- Minden az otthonodban fut: nincs regisztráció, nincs felhő, és a program semmit nem küld az internetre.
- A mikrofon hangját a böngésző dolgozza fel, felvétel nem készül, és a hang nem megy tovább.
- A más által írt, programként készült effekt elzárva fut, és ha linkben érkezik, nem indul el, amíg nem kéred. Tökéletes zár azonban nincs. [Mitől véd](security.hu.md#mások-által-írt-effektek)
- A naplóban nincs benne a füzéreid címe és azonosítója, ezért másnak is elküldheted.

## Működés

- Fut Home Assistant OS-en, Windowson, Linuxon, Raspberry Pi-n és Macen, Linuxon Dockerben is. Linuxon, Macen és Dockerben csak szimulált füzérekkel ellenőriztük.
- Home Assistant és Docker nélkül a Node.js 22.15-ös vagy újabb változata kell hozzá, és telepítéskor egyszer internet a szerver [csomagjaihoz](install.hu.md#jó-tudni).
- Egyetlen parancs gondoskodik arról, hogy a géppel együtt elinduljon, és összeomlás után is újrainduljon; ugyanez a parancs mutatja meg az állapotát, és ezzel is távolítható el. [Telepítés](install.hu.md#jó-tudni)
- Áramszünet vagy wifihiba után magától újra megtalálja a füzéreket, új címen is.
- A beállítások az áramszünetet is túlélik, akkor is, ha éppen mentés közben jön.
- Ha egy füzér nem válaszol, vagy más okból sötét, az oldal kiírja, melyik az, és mi az oka.
- A másodpercenkénti képkockák száma 10 és 30 között állítható, lassú géphez és gyenge wifihez.
- Amit itt kapcsolsz ki, az a füzér saját alkalmazásában is kikapcsol (Govee; a WLED és a Twinkly *csak szimulálva*), áramszünet után is. Ha valaki ott kapcsolja be, néhány másodperc múlva újra kialszik.
- Ha a program leáll, a Govee füzér halványan világít tovább, vagy kikapcsolva marad, ha a fa ki volt kapcsolva; a WLED és a Twinkly a saját működéséhez tér vissza, vagy kikapcsolva marad, a többi elsötétül.
- Áramszünet után, vagy ha lefagy a gép, a Govee füzér csak halványan világít, nem teljes erővel: ezt a színt a program induláskor állítja be neki.
- Minden beállítás egyetlen fájlba menthető, és onnan visszatölthető, akár egy másik gépen is, a visszatöltés pedig visszavonható. Az oldal jelszava és a Home Assistant-kapcsolat nincs benne.
- Minden személyes adat egyetlen mappában van, így annak a másolata teljes biztonsági mentés.
- A `node tools/show.js` parancssorból vált effektet, amíg az oldalnak nincs jelszava.
- Saját szkriptek is használhatják ugyanazokat a HTTP-kéréseket, mint az oldal. A teljes leírásuk az [openapi.json](api/openapi.json) (angolul), amelyet más programok is be tudnak olvasni; az `npm run api-docs` böngészőben mutatja meg, és ott minden kérés ki is próbálható.
- Fordított proxy mögé is tehető, saját névvel és titkosítással. [Így kell](security.hu.md#fordított-proxy-mögött)

## Támogatott fajták

Valódi füzéren csak a Goveet próbáltuk ki, két H80C4 füzérrel. A többi mind *csak szimulálva*.

| Fajta | Hogyan vehető fel? | Tudnivaló |
|---|---|---|
| Govee | A keresés megtalálja | LAN Control kell hozzá a Govee Home alkalmazásban. 255 égő fölött a szomszédos égők közös színt kapnak. [Némelyik típusnak](drivers.md#govee-strings-of-more-than-255-leds) csak egy része világít |
| Twinkly | A keresés megtalálja | Előbb a Twinkly alkalmazásban kell beállítani, és az alkalmazás ne legyen megnyitva, amíg a fa megy |
| WLED | A keresés megtalálja | A fényereje az marad, amit ott beállítottál |
| Art-Net-vezérlő | A keresés azt találja meg, amelyik válaszol | |
| DDP-vezérlő (Falcon, ESPixelStick stb.) | Kézzel | |
| E1.31- (sACN-) vezérlő | Kézzel | |
| Erre a Raspberry Pi-re kötött égősor | Kézzel | WS2812 vagy APA102, egyetlen füzér; Home Assistantban és Dockerben nem működik |
| Szimulált füzér | Kézzel | Csak a képernyőn világít |

- A vezérlőknél és az égősoroknál átállítható a színek sorrendje, ha a piros zöldnek látszik.
- Egy új fajtához egyetlen fájl kell, amely a saját adatmappádban is lehet; van hozzá [sablon és leírás](drivers.md) (angolul).

## Amit nem tud

- Nem tud olyan füzért vezérelni, amely csak Bluetoothról, távirányítóról vagy felhőből működik: vagy az otthoni hálózaton kell képeket fogadnia, vagy a Raspberry Pi-re kell kötni.
- Egy fa füzérein nem mehet külön-külön effekt; ehhez két fát kell csinálni belőlük.
- Nem lehet kézzel beállítani egyetlen égő színét, és a Home Assistantban sincs színválasztó a fához: a színek az effektekhez tartoznak.
- RGBW égőket Art-Neten, DDP-n és E1.31-en, illetve a Raspberry Pi-re kötve nem tud vezérelni: ott minden égő csak pirosat, zöldet és kéket kap.
- Olvasható szöveget, fényképet vagy videót nem tud megjeleníteni a fán.
- Nincs benne szerkesztő a zenére írt [fényműsorokhoz](light-shows.hu.md): ezek szövegfájlként készülnek. Az xLightsban van ilyen, és a fán is le tudja játszani.
- Egy fa egyszerre csak egy mikrofont követ.
- Az időzítés a hét napjait és az órát ismeri, a dátumot és a napnyugtát nem; a Home Assistant automatizmusai igen.
- Egyetlen közös jelszava van, felhasználók és külön jogok nincsenek.
- Saját titkosítása nincs, és nem szabad közvetlenül megnyitni az internet felé; kívülről a Home Assistanton vagy VPN-en át érhető el.
- Az oldalon keresztül egy-egy programként írt effekt nem tölthető fel: a fájlt neked kell a gépre tenned. Ilyen effekt csak akkor jön át, ha az összes beállítást töltöd vissza egy fájlból.
- Weboldal, nem alkalmazás: az alkalmazásboltokban nincs fent.
- Nem tudja felmérni azt a füzért, amely függőlegesen lóg fel-le.
