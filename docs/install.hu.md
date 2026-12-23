# Telepítés

[In English](install.md)

A program egy olyan otthoni számítógépen fut, ami bekapcsolva marad, amíg a fának világítania kell: PC-n, Macen vagy Raspberry Pi-n. A telefonok és a többi gép böngészőben nyitják meg az oldalát. Semmit nem küld az internetre, és nem kell hozzá fiók.

Fényfüzér nélkül is elindíthatod. Ilyenkor egy szimulált fán futnak az effektek, és mindent ki lehet rajta próbálni.

| A géped | Ezt az utat válaszd |
|---|---|
| Windows | [Windows](#windows) |
| Raspberry Pi vagy más linuxos gép | [Raspberry Pi és Linux](#raspberry-pi-és-linux), vagy a [Docker](#docker), ha már használod |
| Mac | [Mac](#mac) |

Eddig ezt próbáltuk ki, a GitHub gépein, szimulált füzérekkel:
- telepítés, visszatérés összeomlás után, frissítés új mappából és eltávolítás: Linuxon, Macen (bejelentkezéskor és a géppel indulva is), Windowson pedig rendszergazdaként;
- Windowson rendszergazdai jog nélkül csak annyit, hogy létrejön és törölhető a bejelentkezéskor induló feladat;
- a Docker-változatot PC-n, a Raspberry Pi-re valót pedig a processzorát utánzó környezetben.

A gép újraindítása utáni automatikus indulást és a valódi Raspberry Pi-t még senki nem próbálta ki. Ha megteszed, kérjük, írd meg a tapasztalataidat.

## Windows

1. A program futtatásához **Node.js** kell. Töltsd le a [nodejs.org](https://nodejs.org) oldalról az LTS jelű változatot, és telepítsd az alapbeállításokkal.
2. **A program:** nyisd meg a [legutóbbi kiadást](https://github.com/henkosch/magic-fairy-tree/releases/latest), és töltsd le a *Source code (zip)* fájlt. Csomagold ki a saját felhasználói mappádba (`C:\Users\A-NEVED`), ne a Letöltésekbe, mert innen fog futni. A kicsomagolt mappában van még egy, `magic-fairy-tree-1.0.0` vagy hasonló néven. A program mappája az, ahol a `server.js` fájlt látod.
3. **Indítsd el egyszer kézzel.** Nyisd meg a program mappáját az Intézőben, kattints felül a címsorba, írd be, hogy `cmd`, és nyomj Entert. A fekete ablakba írd be:

       node server.js

   A Windows megkérdezi, hogy a Node.js használhatja-e a hálózatot. **Engedélyezd a magánhálózatokon.** Enélkül a telefonok nem tudják megnyitni az oldalt, és a füzérek válaszai is elvesznek.
4. Nyisd meg a böngészőben a <http://localhost:8765> címet. A fa világítani kezd, az oldal pedig felajánlja, hogy megkeresi a füzéreidet.
5. **Induljon magától.** A fekete ablakban nyomj Ctrl+C-t, aztán írd be:

       node tools/install.js install

   Innentől ablak nélkül elindul, amikor bejelentkezel a Windowsba, és újraindul, ha valaha összeomlana. Ha már bejelentkezés előtt futnia kell, ahhoz rendszergazda kell:
   - Kattints a program mappájának címsorába, és másold ki az útvonalat Ctrl+C-vel.
   - Írd be a Start menübe, hogy `cmd`, és a Parancssornál válaszd a *Futtatás rendszergazdaként* lehetőséget.
   - Ez az ablak máshol indul, ezért először lépj át a mappába. A saját útvonaladat illeszd az idézőjelek közé:

         cd /d "C:\Users\A-NEVED\magic-fairy-tree-1.0.0"
         node tools/install.js install

   Ez a Windows tűzfalát is megnyitja a Node.js-nek, de csak a saját hálózatod eszközei felé. Olyan mappát használj, amit csak te írhatsz, például a felhasználói mappádat: amit rendszergazdaként futtatsz, azt más ne tudja átírni.

A gép ne aludjon el: *Gépház, Rendszer, Energiagazdálkodás, Alvó állapot: Soha*.

**Nem engedi a tűzfal?** Ha egyszer nemmel válaszoltál a kérdésre: Windows biztonság, Tűzfal, *Alkalmazás átengedése a tűzfalon*, és a Node.js sorában pipáld ki a *Privát* oszlopot. A hálózatodnak is *privátnak* kell lennie: Gépház, Hálózat és internet, a kapcsolatod, *Magánhálózat*.

## Raspberry Pi és Linux

Raspberry Pi 3 vagy újabb kell hozzá, 64 bites rendszerrel. A parancsok Raspberry Pi OS-re, Debianra és Ubuntura valók.

1. Telepítsd a Node.js-t és a többit:

       sudo apt install -y curl
       curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
       sudo apt install -y nodejs git ffmpeg

2. Töltsd le a programot, és indítsd el egyszer kézzel:

       git clone https://github.com/henkosch/magic-fairy-tree.git
       cd magic-fairy-tree
       node server.js

3. Nyisd meg a telefonodon a `http://CÍM:8765` oldalt azzal a címmel, amit a program kiírt (például <http://192.0.2.20:8765>), vagy a `http://raspberrypi.local:8765` címet. A fa világítani kezd, az oldal pedig felajánlja, hogy megkeresi a füzéreidet.
4. Induljon magától. Nyomj Ctrl+C-t, aztán:

       sudo node tools/install.js install

   Ebből egy systemd szolgáltatás lesz. A géppel együtt indul, a hálózat után, és összeomlás után is újraindul. A te felhasználóddal fut, nem rootként, és magasabb prioritást kap, hogy a kép ne akadozzon.

### Raspberry Pi-re kötött égők

WS2812 (WS2811, SK6812, NeoPixel) vagy APA102 (SK9822, DotStar) égősor vezérlő nélkül, közvetlenül a Raspberry Pi-re is köthető. **Valódi eszközön ezt még senki nem próbálta**, csak utánzott kimenettel teszteltük. Annak való, aki kötött már be ilyen égőket. Ha te még nem, inkább WLED-es vezérlőt vegyél: olcsó, és a keresés megtalálja.

1. A bekötésnél minden legyen kikapcsolva. Az égőknek saját tápegység kell, amely mindet elbírja; ennek a mínusz pólusát a Raspberry Pi egyik GND lábával is kösd össze. Az adatvezeték a 19-es lábra kerül (GPIO 10), az órajelvezeték pedig, amely csak az APA102-nek van, a 23-asra (GPIO 11). Az 5 V-os égők elé többnyire szintillesztő kell, például 74AHCT125, mert a Raspberry Pi csak 3,3 V-ot ad.
2. Kapcsold be az SPI-t: `sudo raspi-config`, *Interface Options*, *SPI*, *Yes*, majd indítsd újra a Raspberry Pi-t.
3. Az oldalon: *Fényfüzérek beállítása*, *Valódi füzér felvétele kézzel*, *Erre a Raspberry Pi-re kötött égősor*. Ha valami hiányzik, itt írja ki, hogy mi az.

Root jog nem kell hozzá. A WS2812-nél minden impulzus hossza számít, ezért két beállításra lehet szükség. Mindkettő az [rpi_ws281x leírásából](https://github.com/jgarff/rpi_ws281x#spi) való, amely ugyanígy vezérli az égőket:
- **435-nél több égő:** a `/boot/firmware/cmdline.txt` egyetlen sorának végére írd oda, hogy `spidev.bufsiz=32768`, és indítsd újra a gépet. Enélkül a napló azt írja, hogy túl sok az égő. Így 3600 égőig elég.
- **Rossz vagy villódzó színek:** a `/boot/firmware/config.txt` fájlba Raspberry Pi 3-on írd be, hogy `core_freq=250`, Raspberry Pi 4-en azt, hogy `core_freq=500` és `core_freq_min=500`, mindegyiket külön sorba, és indítsd újra a gépet.

Dockerben nem működik: a konténer nem éri el a lábakat, és Python sincs benne.

## Mac

1. Telepítsd a [Node.js](https://nodejs.org) LTS változatát.
2. Töltsd le a [legutóbbi kiadás](https://github.com/henkosch/magic-fairy-tree/releases/latest) *Source code (zip)* fájlját, csomagold ki, és tedd azt a mappát, amelyikben a `server.js` van, egy állandó helyre, például a saját mappádba. (Ne a Dokumentumokba, az Íróasztalra vagy a Letöltésekbe: a Mac ezeket nem engedi olvasni a háttérben futó programoknak.)
3. Nyisd meg a *Terminált*, írd be, hogy `cd ` (szóközzel a végén), húzd az ablakba a mappát, és nyomj Entert. Aztán:

       node server.js

   Ha a Mac megkérdezi, hogy kereshet-e eszközöket a helyi hálózaton, engedd meg: így éri el a füzéreket.
4. Nyisd meg a <http://localhost:8765> címet. A fa világítani kezd, az oldal pedig felajánlja, hogy megkeresi a füzéreidet.
5. Induljon magától. Nyomj Ctrl+C-t, aztán:

       node tools/install.js install

   Elindul, amikor bejelentkezel, és összeomlás után is újraindul. A `sudo node tools/install.js install` paranccsal már a gép indulásakor elindul.

Ha nem találja a füzéreket: Rendszerbeállítások, Adatvédelem és biztonság, *Helyi hálózat*, és kapcsold be a Node-ot (vagy a Terminált). A Mac ne aludjon el: Rendszerbeállítások, Energia.

## Home Assistant

Ha Home Assistant OS-t használsz, a fa ott is futhat alkalmazásként (régi nevén bővítményként), és az oldala az oldalsávból nyílik.

1. Beállítások, Alkalmazások, *Alkalmazásbolt*. A három pontos menüben: *Tárolók*. Add hozzá ezt: `https://github.com/henkosch/magic-fairy-tree`.
2. Válaszd ki a listából a *Magic Fairy Tree*-t, telepítsd, indítsd el, és kapcsold be a *Megjelenítés az oldalsávon* kapcsolót.

A többi tudnivaló, főleg az, **mi a teendő, ha a Govee füzéreidet már a Home Assistant is vezérli**, az alkalmazás oldalán van, a *Dokumentáció* fülön, és [itt](../homeassistant/DOCS.md) (angolul).

## Docker

Linuxra és Raspberry Pi-re. Töltsd le a [compose.yml](../compose.yml) fájlt egy mappába. Képernyő nélküli gépen így:

    mkdir magic-fairy-tree && cd magic-fairy-tree
    curl -fsSLO https://raw.githubusercontent.com/henkosch/magic-fairy-tree/main/compose.yml

**Állítsd be az időzónát:** hozz létre a `compose.yml` mellett egy `.env` nevű fájlt, például ezzel a tartalommal:

    TZ=Europe/Budapest

Enélkül az időzítés a világidő (UTC) szerint jár, így a fa órákkal eltolva kapcsolna be és ki. ([Az összes név](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)) Aztán indítsd el ugyanabban a mappában:

    docker compose up -d

és nyisd meg a `http://CÍM:8765` oldalt. Ha később átírod az `.env` fájlt, add ki újra ugyanezt a parancsot.

A gép saját hálózatát használja (`network_mode: host`), mert a füzérek kereséséhez a hálózat minden eszközét meg kell szólítania, a válaszok pedig egy rögzített portra érkeznek. Ez a Docker saját hálózatán keresztül nem működik.

Ha a gép hálózatát nem használhatod, csak az oldal portját nyisd ki (`-p 8765:8765`), és a `TREE_EVERYBODY` változóban sorold fel a füzéreid címét, vesszővel elválasztva: a program ilyenkor ezeket kérdezi meg a teljes hálózat helyett. A WLED-et így is megtalálja, és az működik is. A DDP- és az E1.31-vezérlők megkapják a képet, ha megadod a címüket; cím nélkül az E1.31-hez a gép saját hálózata kell, mert a program egy egész csoportnak küld. Az Art-Net is világít, de a válaszai egy rögzített portra érkeznek (6454, UDP), ezért az oldal nem tudja, hogy rendben van-e. A Goveehoz a gép saját hálózata kell.

**Windowson és Macen Docker nélkül futtasd.** Ott a Docker egy virtuális gépben él, saját hálózattal, ezért nem találná meg a füzéreket, és azok sem tudnának válaszolni. Ha csak meg akarod nézni az oldalt a szimulált fával, ez mindenhol működik:

    docker run --rm -p 8765:8765 ghcr.io/henkosch/magic-fairy-tree

## Jó tudni

**Mit tud még a telepítő parancs**

    node tools/install.js status                  fut-e?
    node tools/install.js remove                  többé nem indul magától; a beállításaid megmaradnak
    node tools/install.js install --port 8080     ha a 8765-ös portot már más használja
    node tools/install.js install --data MAPPA    máshol lévő beállításokkal

Ha rendszergazdaként vagy `sudo`-val telepítetted, ezeket is úgy add ki.

**Frissítés.** Ha `git clone`-nal töltötted le: `git pull` a mappában, aztán újra a telepítő parancs. Ha zipből: csomagold ki az újat a régi mellé, másold bele a régi `data` mappádat, és ott add ki a telepítő parancsot; ez lecseréli a régit, amelynek a mappáját utána törölheted. Ha `--port` vagy `--data` beállítással telepítettél, add meg őket újra, mert a parancs nem jegyzi meg. Dockerrel: `docker compose pull`, majd `docker compose up -d`. Új Node.js telepítése után is add ki újra a telepítő parancsot, mert máshová kerülhetett.

**Költözés másik gépre.** Minden személyes dolog a `data` mappában van: a füzéreid, az elrendezés, a kedvencek, a profilok. Állítsd le a programot, másold a mappát a másik gépen ugyanoda, és indítsd el ott. Dockerbe így kerül, abban a mappában kiadva, ahol a `data` van:

    docker compose down
    docker run --rm --user root -v magic-fairy-tree:/data -v "$PWD/data":/from ghcr.io/henkosch/magic-fairy-tree \
      sh -c 'cp -r /from/. /data && chown -R node:node /data'
    docker compose up -d

**Több fához** is elég egyetlen telepítés, egy gépen. A fák listája és az *Új fa hozzáadása* gomb a *Beállítások* elején van. Onnantól az oldal tetején választod ki, melyik fáról van szó, vagy azt, hogy *Minden fa*: ilyenkor amit kiválasztasz, az mindegyiken egy ütemben megy. A *Fényfüzérek beállítása* panelben egy füzért át is tehetsz egyik fáról a másikra. Minden füzér elvesz egy keveset a gép erejéből, azok a szimuláltak is, amelyek egy még füzér nélküli fán vannak.

**A hálózati portok** akkor számítanak, ha saját szabályokkal működő tűzfalad van. Az utolsó kivételével mind UDP:

| Füzér | Ide küld a program | Ide érkezik a válasz |
|---|---|---|
| Govee | 4001, 4003 | 4002 |
| WLED | 5353 (keresés), 4048 | változó port |
| Art-Net | 6454 | 6454 |
| DDP | 4048 | |
| E1.31 (sACN) | 5568 | |
| WLED, az állapota | 80 (TCP) | |

**Az ffmpeg** csak ahhoz kell, hogy telefonos videóval mérd fel a fát, és hogy videó készüljön a saját effektjeidről. Windowson: `winget install ffmpeg`. Macen: `brew install ffmpeg`. A Docker-változatban benne van.

**A router.** Négy dolog segít, mind a router beállításai között:
- Adj a füzéreknek *állandó címet* (DHCP-foglalás, címfoglalás). A program megtalálja a füzért, ha új címet kapott, de így sosem kap újat.
- A gépnek is adj egyet, hogy az oldal címe ne változzon.
- A legtöbb füzér csak a *2,4 GHz-es* wifit ismeri. A gép és a füzérek legyenek egy hálózatban: egyik se a vendéghálózaton, és ne legyen bekapcsolva a „kliensek elkülönítése”.
- Legyen erős a jel a fánál. A kép másodpercenként harmincszor érkezik. Ha akadozik, először a wifit nézd meg, aztán kösd kábelre a gépet.

**Jelszó**, saját név, fordított proxy: [security.hu.md](security.hu.md). Az oldalt soha ne nyisd meg közvetlenül az internet felé.
