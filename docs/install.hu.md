# Telepítés

[In English](install.md)

A program egy olyan otthoni számítógépen fut, amely bekapcsolva marad, amíg a fának világítania kell. **Ha van Home Assistant OS-ed, azon futtasd:** ez a legegyszerűbb út. Bármelyik PC, Mac vagy Raspberry Pi is megfelel. Az oldala bármelyik telefonon vagy másik gépen megnyitható. Semmit nem küld az internetre, és nem kell hozzá fiók.

Fényfüzér nélkül is elindíthatod. Ilyenkor egy szimulált fán futnak az effektek, és mindent ki lehet rajta próbálni.

| Mid van? | Ezt az utat válaszd |
|---|---|
| Home Assistant OS | [Home Assistant](#home-assistant): ezt ajánljuk |
| Windows | [Windows](#windows) |
| Raspberry Pi vagy más linuxos gép | [Raspberry Pi és Linux](#raspberry-pi-és-linux), vagy a [Docker](#docker), ha már használod |
| Mac | [Mac](#mac) |

## Home Assistant

A Home Assistant OS alkalmazásként (régi nevén bővítményként) futtatja a programot. Ha ilyened van, ezt az utat ajánljuk:

- Semmi mást nem kell telepíteni: a Node.js és az ffmpeg benne van az alkalmazásban.
- Az a gép úgyis éjjel-nappal megy, és az alkalmazás vele együtt indul.
- A fa oldala az oldalsávban van, a telefonod Home Assistant alkalmazásában is. Kívülről is megnyílik, ha a Home Assistantodat onnan is eléred.
- Csak az nyithatja meg, aki belépett a Home Assistantba.
- A Home Assistant biztonsági mentéseiben a beállításaid is benne vannak.

64 bites processzorú gép kell hozzá, például Home Assistant Green, Raspberry Pi 4 vagy mini PC. Ha a Home Assistantod Dockerben fut, abban nincsenek alkalmazások: ilyenkor a fát is [Dockerben](#docker) futtasd, és [kösd össze a kettőt](home-assistant.hu.md).

### Az alkalmazás telepítése

1. Add hozzá a tárolót:

   [![A tároló hozzáadása a Home Assistantomhoz](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fhenkosch%2Ffairytree%23homeassistant)

   Vagy kézzel: **Beállítások → Alkalmazások → Alkalmazás telepítése**, a három pontos menüben **Tárolók**, írd be, hogy `https://github.com/henkosch/fairytree#homeassistant`, és nyomd meg a **Hozzáadás** gombot.
2. Válaszd ki a listából a **Magic Fairy Tree** nevűt, és nyomd meg a **Telepítés** gombot. Ha nincs a listában, töltsd újra az oldalt.
3. Kapcsold be a **Megjelenítés az oldalsávban** kapcsolót és a **Watchdogot**; ez utóbbi újraindítja az alkalmazást, ha valaha összeomlana. Aztán nyomd meg az **Indítás** gombot.
4. Nyisd meg az oldalsávból a **Magic Fairy Tree** oldalt. Először egy szimulált fán fut.
5. Készítsd elő a füzéreket. Govee füzérnél a Govee Home alkalmazásban mindegyiknél kapcsold be a **LAN Control** funkciót. A többi fajtánál az oldal írja le a teendőt. Aztán a fa oldalán nyisd meg a **Beállítások → Fényfüzérek beállítása** pontot. A program megkeresi a füzéreket a hálózaton, mindegyiket meg tudja villogtatni, és megkérdezi, hogyan vannak feltekerve a fára.
6. Ha azt szeretnéd, hogy a fa lámpaként is megjelenjen a Home Assistantban, irányítópultokhoz és automatizmusokhoz: telepítsd és indítsd el a **Mosquitto broker** alkalmazást. Ezután a Home Assistant **Beállítások → Eszközök és szolgáltatások** oldalán megjelenik a felfedezett MQTT: nyomd meg nála a **Hozzáadás** gombot. Végül a fa oldalán válaszd a **Beállítások → Home Assistant → Csatlakozás** gombot. [Bővebben](home-assistant.hu.md)

Az oldal összes funkciója a [használati útmutatóban](guide.hu.md) van.

### Govee füzérek, amelyeket a Home Assistant már vezérel

A Govee füzérek egy rögzített portra küldik a válaszaikat, és egy gépen csak egy program hallhatja őket. Ha a *Govee lights local* integrációt használod, ez a program a Home Assistant. Ilyenkor az alkalmazás nem talál füzért, vagy az oldal azt írja, hogy egy másik program használja őket.

Tiltsd le az integrációt: **Beállítások → Eszközök és szolgáltatások → Govee lights local**, a három pontos menüben **Letiltás**. Aztán indítsd újra az alkalmazást. A fa a fenti 6. lépéssel kerül vissza lámpaként. A Home Assistantban ekkor már más lesz a neve, ezért a régi lámpát használó automatizmusokat át kell írni.

Ha a fa eddig egy másik gépről ment, ott előbb állítsd le: egy füzért egyszerre csak egy program vezérelhet.

### Az oldal Home Assistant nélkül

Ha azt szeretnéd, hogy a telefonokon és táblagépeken a Home Assistantba való belépés nélkül is megnyíljon az oldal, az alkalmazás oldalán, a **Konfiguráció** fülön kapcsold be **Az oldal Home Assistant nélkül is** beállítást, és indítsd újra az alkalmazást. Ezután a `http://A-HOME-ASSISTANT-CÍME:8765` címet az otthoni hálózaton bárki megnyithatja. Ha nem mindenki vezérelheti a fát, aki a wifidet használja, a fa oldalán, a **Beállítások → Jelszó** pontban állíts be jelszót. A Home Assistantban ezt senkitől nem kéri.

### Frissítés, mentés és a fájljaid

- **A frissítések** a Home Assistant **Beállítások** oldalán jelennek meg, ugyanúgy, mint a többi alkalmazáséi. Frissítés közben a fények néhány másodpercre megállnak. Az alkalmazás oldalán az **Automatikus frissítés** kapcsolóval maguktól települnek.
- **Biztonsági mentés:** a Home Assistant mentéseiben az alkalmazás is benne van, minden beállításoddal.
- **A fájljaid** az alkalmazás saját mappájában vannak: az `app_configs` (régebbi változatokban `addon_configs`) mappán belül abban, amelyiknek a neve `magic_fairy_tree` végű. A *Samba share* alkalmazással a hálózatról is eléred. Ahol ezek az útmutatók a `data` mappát említik, ott erről van szó: az effektek az `effects`, az illesztőprogramok a `drivers` mappába kerülnek.
- **Költözés másik gépről:** a régi gépen a fa oldalán nyomd meg a **Beállítások → Mentés és visszatöltés → Mentés fájlba** gombot. Állítsd le ott a programot, és itt ugyanezen az oldalon töltsd vissza a fájlt. Az oldal jelszava, a Home Assistant-kapcsolat, a kártyák videói és a saját illesztőprogramok [nem jönnek át](guide.hu.md#minden-beállítás-mentése-és-visszatöltése). Ha mindent át szeretnél hozni, állítsd le a programot a régi gépen, itt pedig az alkalmazást, másold át a régi `data` mappa teljes tartalmát az alkalmazás mappájába, és indítsd el az alkalmazást.
- **Az időzítés órája** a Home Assistantban beállított időzóna szerint jár.

### Ha valami nem működik

- **Nem találja a füzéreket:** nézd meg fent a [Goveera vonatkozó részt](#govee-füzérek-amelyeket-a-home-assistant-már-vezérel). Más füzért a címével is felvehetsz, a **Valódi füzér felvétele kézzel** alatt.
- **Akadoznak a fények:** nézd meg a *CPU-használatot* az alkalmazás oldalán. Minden füzér minden képkockához kér egy keveset a processzorból; kevesebb képkockával (a fa oldalán: **Beállítások → Képkocka másodpercenként**) ez is kevesebb. Ha processzorból van elég, a fánál lévő wifit ellenőrizd.
- **Frissítés után is a régi oldal látszik:** ha egy ideig senki nem nyúl hozzá, magától újratöltődik. Ha mégsem, zárd be teljesen a telefonon a Home Assistant alkalmazást, és nyisd meg újra.
- Az alkalmazás oldalán a **Napló** megmutatja, mi történik az egyes füzérekkel. A sorok jelentése a [használati útmutatóban](guide.hu.md#miért-sötét-egy-füzér) van.

## Windows

1. A program futtatásához **Node.js** kell. Töltsd le a [nodejs.org](https://nodejs.org) oldalról az LTS jelű változatot, és telepítsd az alapbeállításokkal.
2. **A program:** nyisd meg a [legutóbbi kiadást](https://github.com/henkosch/fairytree/releases/latest), és töltsd le a *Source code (zip)* fájlt. Csomagold ki a saját felhasználói mappádba (`C:\Users\A-NEVED`), ne a Letöltésekbe, mert innen fog futni. A kicsomagolt mappában van még egy, `fairytree-1.1.0` vagy hasonló néven. A program mappája az, ahol a `server.js` fájlt látod.
3. **Indítsd el egyszer kézzel.** Nyisd meg a program mappáját az Intézőben, kattints felül a címsorba, írd be, hogy `cmd`, és nyomj Entert. A fekete ablakba írd be egymás után ezt a kettőt:

       npm ci --omit=dev --ignore-scripts
       node server.js

   Az első letölti az internetről [a csomagokat](#jó-tudni), amelyek a programhoz kellenek. Néhány másodperc, és csak egyszer kell.

   A Windows megkérdezi, hogy a Node.js használhatja-e a hálózatot. **Engedélyezd a magánhálózatokon.** Enélkül a telefonok nem tudják megnyitni az oldalt, és a füzérek válaszai is elvesznek.
4. Nyisd meg a böngészőben a <http://localhost:8765> címet. A fa világítani kezd, az oldal pedig felajánlja, hogy megkeresi a füzéreidet.
5. **Induljon magától.** A fekete ablakban nyomj Ctrl+C-t, aztán írd be:

       node tools/install.js install

   Innentől ablak nélkül elindul, amikor bejelentkezel a Windowsba, és újraindul, ha valaha összeomlana. Ha már bejelentkezés előtt futnia kell, ahhoz rendszergazda kell:
   - Kattints a program mappájának címsorába, és másold ki az útvonalat Ctrl+C-vel.
   - Írd be a Start menübe, hogy `cmd`, és a Parancssornál válaszd a *Futtatás rendszergazdaként* lehetőséget.
   - Ez az ablak máshol indul, ezért először lépj át a mappába. A saját útvonaladat illeszd az idézőjelek közé:

         cd /d "C:\Users\A-NEVED\fairytree-1.1.0"
         node tools/install.js install

   Ez a Windows tűzfalát is megnyitja a Node.js-nek, de csak a saját hálózatod eszközei felé. Olyan mappát használj, amit csak te írhatsz, például a felhasználói mappádat: amit rendszergazdaként futtatsz, azt más ne tudja átírni.

A gép ne aludjon el: *Gépház, Rendszer, Energiagazdálkodás, Alvó állapot: Soha*.

**Nem engedi a tűzfal?** Ha egyszer nemmel válaszoltál a kérdésre: Windows biztonság, Tűzfal, *Alkalmazás átengedése a tűzfalon*, és a Node.js sorában pipáld ki a *Privát* oszlopot. A hálózatodnak is *privátnak* kell lennie: Gépház, Hálózat és internet, a kapcsolatod, *Magánhálózat*.

## Raspberry Pi és Linux

Raspberry Pi 3 vagy újabb kell hozzá, 64 bites rendszerrel. A parancsok Raspberry Pi OS-re, Debianra és Ubuntura valók.

1. Telepítsd a Node.js-t és a többit:

       sudo apt install -y curl
       curl -fsSL https://deb.nodesource.com/setup_26.x | sudo -E bash -
       sudo apt install -y nodejs git ffmpeg

2. Töltsd le a programot, és indítsd el egyszer kézzel:

       git clone https://github.com/henkosch/fairytree.git
       cd fairytree
       npm ci --omit=dev --ignore-scripts
       node server.js

   A harmadik sor letölti [a csomagokat](#jó-tudni), amelyek a programhoz kellenek.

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

Dockerben és a Home Assistant alkalmazásaként nem működik: a program ott nem éri el a lábakat, és Python sincs mellette.

## Mac

1. Telepítsd a [Node.js](https://nodejs.org) LTS változatát.
2. Töltsd le a [legutóbbi kiadás](https://github.com/henkosch/fairytree/releases/latest) *Source code (zip)* fájlját, csomagold ki, és tedd azt a mappát, amelyikben a `server.js` van, egy állandó helyre, például a saját mappádba. (Ne a Dokumentumokba, az Íróasztalra vagy a Letöltésekbe: a Mac ezeket nem engedi olvasni a háttérben futó programoknak.)
3. Nyisd meg a *Terminált*, írd be, hogy `cd ` (szóközzel a végén), húzd az ablakba a mappát, és nyomj Entert. Aztán egymás után ezt a kettőt:

       npm ci --omit=dev --ignore-scripts
       node server.js

   Az első letölti az internetről [a csomagokat](#jó-tudni), amelyek a programhoz kellenek. Csak egyszer kell.

   Ha a Mac megkérdezi, hogy kereshet-e eszközöket a helyi hálózaton, engedd meg: így éri el a füzéreket.
4. Nyisd meg a <http://localhost:8765> címet. A fa világítani kezd, az oldal pedig felajánlja, hogy megkeresi a füzéreidet.
5. Induljon magától. Nyomj Ctrl+C-t, aztán:

       node tools/install.js install

   Elindul, amikor bejelentkezel, és összeomlás után is újraindul. A `sudo node tools/install.js install` paranccsal már a gép indulásakor elindul.

Ha nem találja a füzéreket: Rendszerbeállítások, Adatvédelem és biztonság, *Helyi hálózat*, és kapcsold be a Node-ot (vagy a Terminált). A Mac ne aludjon el: Rendszerbeállítások, Energia.

## Docker

Linuxra és Raspberry Pi-re. Töltsd le a [compose.yml](../compose.yml) fájlt egy mappába. Képernyő nélküli gépen így:

    mkdir magic-fairy-tree && cd magic-fairy-tree
    curl -fsSLO https://raw.githubusercontent.com/henkosch/fairytree/main/compose.yml

**Állítsd be az időzónát:** hozz létre a `compose.yml` mellett egy `.env` nevű fájlt, például ezzel a tartalommal:

    TZ=Europe/Budapest

Enélkül az időzítés a világidő (UTC) szerint jár, így a fa órákkal eltolva kapcsolna be és ki. ([Az összes név](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)) Aztán indítsd el ugyanabban a mappában:

    docker compose up -d

és nyisd meg a `http://CÍM:8765` oldalt. Ha később átírod az `.env` fájlt, add ki újra ugyanezt a parancsot.

A gép saját hálózatát használja (`network_mode: host`), mert a füzérek kereséséhez a hálózat minden eszközét meg kell szólítania, a válaszok pedig egy rögzített portra érkeznek. Ez a Docker saját hálózatán keresztül nem működik.

Ha a gép hálózatát nem használhatod, csak az oldal portját nyisd ki (`-p 8765:8765`), és a `TREE_EVERYBODY` változóban sorold fel a füzéreid címét, vesszővel elválasztva: a program ilyenkor ezeket kérdezi meg a teljes hálózat helyett. A WLED-et így is megtalálja, és az működik is; a Twinklynek is működnie kell, de ezt még senki sem próbálta. A DDP- és az E1.31-vezérlők megkapják a képet, ha megadod a címüket; cím nélkül az E1.31-hez a gép saját hálózata kell, mert a program egy egész csoportnak küld. Az Art-Net is világít, de a válaszai egy rögzített portra érkeznek (6454, UDP), ezért az oldal nem tudja, hogy rendben van-e. A Goveehoz a gép saját hálózata kell.

**Windowson és Macen Docker nélkül futtasd.** Ott a Docker egy virtuális gépben él, saját hálózattal, ezért nem találná meg a füzéreket, és azok sem tudnának válaszolni. Ha csak meg akarod nézni az oldalt a szimulált fával, ez mindenhol működik:

    docker run --rm -p 8765:8765 ghcr.io/henkosch/fairytree

## Jó tudni

**Mit tud még a telepítő parancs**

    node tools/install.js status                  fut-e?
    node tools/install.js remove                  többé nem indul magától; a beállításaid megmaradnak
    node tools/install.js install --port 8080     ha a 8765-ös portot már más használja
    node tools/install.js install --data MAPPA    máshol lévő beállításokkal

Ha rendszergazdaként vagy `sudo`-val telepítetted, ezeket is úgy add ki.

**Frissítés.** Ha `git clone`-nal töltötted le: `git pull` a mappában, aztán újra a telepítő parancs. Ha az új változathoz más csomagok kellenek, ezeket is letölti, és **ehhez a gépnek internet kell**; ha nincs, a parancs kiírja, és a fa úgy megy tovább, mint addig. A telepítő parancs nélkül a program maga tölti le őket, amikor legközelebb a géppel együtt elindul, és amíg nincsenek meg, a fa sötét marad. Ha kézzel indítod a programot, a `git pull` után add ki az `npm ci --omit=dev --ignore-scripts` parancsot; ha szükség van rá, a program kiírja, és addig nem indul el. Ha zipből: csomagold ki az újat a régi mellé, másold bele a régi `data` mappádat, és ott add ki a telepítő parancsot, internettel, mert az új mappában még nincsenek csomagok; ez lecseréli a régit, amelynek a mappáját utána törölheted. Ha `--port` vagy `--data` beállítással telepítettél, add meg őket újra, mert a parancs nem jegyzi meg. Dockerrel: `docker compose pull`, majd `docker compose up -d`. Új Node.js telepítése után is add ki újra a telepítő parancsot, mert máshová kerülhetett.

**A csomagok** nagyjából ötven kis programkönyvtár másoktól (14 MB), a [Fastify](https://fastify.dev) és amire annak szüksége van: a szerver ezzel válaszol az oldalnak. A telepítő parancs magától letölti őket, ha hiányoznak, sérültek vagy régiek, és csak akkor cseréli le a meglévőket, amikor már mind megvan. Mindig pontosan azok a változatok, amelyekkel a programot kipróbáltuk (`package-lock.json`), és telepítés közben semmi nem fut le belőlük. A Dockerben és a Home Assistant alkalmazásában eleve benne vannak. Utána a programnak nem kell internet.

**Biztonsági mentés.** Az oldalon a **Beállítások → Mentés és visszatöltés** minden beállításodat egyetlen fájlba menti, és onnan vissza is tölti. [Mi van benne?](guide.hu.md#minden-beállítás-mentése-és-visszatöltése) A `data` mappa másolatában minden megvan, a jelszó, a videók és a saját illesztőprogramok is.

**Költözés másik gépre.** A legegyszerűbb ezzel a fájllal: mentsd el a régi gépen, állítsd le ott a programot, és töltsd vissza az új gépen megnyitott oldalon. Vagy vigyél át mindent, ami a `data` mappában van: állítsd le a programot, másold a mappát a másik gépen ugyanoda, és indítsd el ott. Dockerbe így kerül, abban a mappában kiadva, ahol a `data` van:

    docker compose down
    docker run --rm --user root -v magic-fairy-tree:/data -v "$PWD/data":/from ghcr.io/henkosch/fairytree \
      sh -c 'cp -r /from/. /data && chown -R node:node /data'
    docker compose up -d

**Több fához** is elég egyetlen telepítés, egy gépen. A fák listája és az *Új fa hozzáadása* gomb a *Beállítások* elején van. Onnantól az oldal tetején választod ki, melyik fáról van szó, vagy azt, hogy *Minden fa*: ilyenkor amit kiválasztasz, az mindegyiken egy ütemben megy. A *Fényfüzérek beállítása* panelben egy füzért át is tehetsz egyik fáról a másikra. Minden füzér elvesz egy keveset a gép erejéből, azok a szimuláltak is, amelyek egy még füzér nélküli fán vannak.

**A hálózati portok** akkor számítanak, ha saját szabályokkal működő tűzfalad van. Az utolsó kivételével mind UDP:

| Füzér | Ide küld a program | Ide érkezik a válasz |
|---|---|---|
| Govee | 4001, 4003 | 4002 |
| WLED | 5353 (keresés), 4048 | változó port |
| Twinkly | 5555 (keresés), 7777 | változó port |
| Art-Net | 6454 | 6454 |
| DDP | 4048 | |
| E1.31 (sACN) | 5568 | |
| WLED, az állapota; Twinkly, minden a keresésen és a képeken kívül | 80 (TCP) | |

**Az ffmpeg** csak ahhoz kell, hogy telefonos videóval mérd fel a fát, és hogy videó készüljön a saját effektjeidről, és azokhoz a fényműsorokhoz, amelyekben film vagy zenére mozgó effekt van. Windowson: `winget install ffmpeg`. Macen: `brew install ffmpeg`. A Docker-változatban és a Home Assistantba telepítettben benne van.

**A router.** Négy dolog segít, mind a router beállításai között:
- Adj a füzéreknek *állandó címet* (DHCP-foglalás, címfoglalás). A program megtalálja a füzért, ha új címet kapott, de így sosem kap újat.
- A gépnek is adj egyet, hogy az oldal címe ne változzon.
- A legtöbb füzér csak a *2,4 GHz-es* wifit ismeri. A gép és a füzérek legyenek egy hálózatban: egyik se a vendéghálózaton, és ne legyen bekapcsolva a „kliensek elkülönítése”.
- Legyen erős a jel a fánál. A kép másodpercenként akár harmincszor is megérkezik. Ha akadozik, először a wifit nézd meg, aztán kösd kábelre a gépet.

**Jelszó**, saját név, fordított proxy: [security.hu.md](security.hu.md). Az oldalt soha ne nyisd meg közvetlenül az internet felé.

## Mennyire próbáltuk ki?

- **Home Assistant OS-en**, valódi fával: két Govee füzérrel, egy ODROID-N2 gépen, Home Assistant 2026.12-vel. Az alkalmazás ott ebből a tárolóból települt, átvette a korábban futó változat beállításait, és ment tovább. Más gépre még senki nem telepítette.
- **Windowson**, ugyanezzel a fával.
- **A GitHub gépein, szimulált füzérekkel:** telepítés, visszatérés összeomlás után, frissítés új mappából és eltávolítás Linuxon, Windowson pedig rendszergazdaként. Macen ugyanez (bejelentkezéskor és a géppel indulva is), az 1.1.0-s verzióval bezárólag. Windowson rendszergazdai jog nélkül csak annyit, hogy létrejön és törölhető a bejelentkezéskor induló feladat. A Docker-változatot PC-n, a Raspberry Pi-re valót pedig a processzorát utánzó környezetben.

A gép újraindítása utáni automatikus indulást és a valódi Raspberry Pi-t még senki nem próbálta ki. Ha megteszed, [írd meg, hogyan ment](https://github.com/henkosch/fairytree/issues/new/choose).
