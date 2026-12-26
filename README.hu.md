<div align="center">

<img src="docs/pictures/banner.hu.webp" alt="Magic Fairy Tree: három karácsonyfa egymás mellett, az egyiken színes fénysíkok, a másikon gyertyafény, a harmadikon sarki fény" width="100%">

**[fairytree.app](https://fairytree.app/hu/)** · **[Kipróbálom a böngészőben](https://fairytree.app/play/)** · [Telepítés](#telepítés) · [Használati útmutató](docs/guide.hu.md) · [Saját effektek](docs/effects.hu.md) · [In English](README.md)

[![Tesztek](https://github.com/henkosch/fairytree/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/test.yml)
[![Telepítés Linuxon és Windowson](https://github.com/henkosch/fairytree/actions/workflows/install.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/install.yml)
[![Docker-image](https://github.com/henkosch/fairytree/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/henkosch/fairytree/actions/workflows/docker.yml)
[![Legújabb verzió](https://img.shields.io/github/v/release/henkosch/fairytree?label=version)](https://github.com/henkosch/fairytree/releases/latest)
[![MIT licenc](https://img.shields.io/github/license/henkosch/fairytree)](LICENSE)

</div>

# Keltsd életre a karácsonyfádat!

Ez a fa történeteket mesél, mert lakik benne valaki. Manók kukucskálnak ki az ágak közül, pislognak egyet, és odébb iszkolnak. Egy tündér csigavonalban felröppen a csillagig, és aranypor hull utána. Füstpamacsok gomolyognak, gyertyák hajladoznak a huzatban, és egy kis gőzös kapaszkodik körbe-körbe a csúcs felé. Ha később újra odanézel, már egészen más történik.

Mindehhez egy olyan fényfüzér kell, amilyen talán már ott is van a fádon: Govee, WLED, Twinkly vagy más, amelynek az égői egyenként vezérelhetők. A varázslat többi része a tiéd. Az **Effektműhelyben** fényrétegeket rakhatsz egymásra, amíg olyan fád nem lesz, amilyen senki másnak nincs, az **Effektíróban** pedig bármit megírhatsz, amit elképzelsz, saját szikrákkal, hullámokkal és füsttel. Az eredményt azonnal látod egy 3D-s fán, aztán a valódin is.

<p align="center">
<img src="docs/pictures/real.webp" alt="Egy igazi karácsonyfa négyszer egymás mellett: sarki fény, fénypengék, színes fénysíkok és szikrák örvénye járja át az ágait" width="100%">
<em>Igazi fa két fényfüzérrel, telefonnal filmezve.</em>
</p>

- **Több mint nyolcvan kész effekt** a kezdéshez, a csendes gyertyafénytől a viharig. Mindegyik átszínezhető.
- **A telefonod a távirányító**, egy 3D-s fával, amely mindig azt mutatja, ami a valódin megy.
- **Az otthonodban fut**, a Home Assistantban vagy bármilyen kis számítógépen. Ingyenes, nyílt forráskódú, regisztráció és felhő nélkül.
- **Govee, WLED, Twinkly és más füzérekhez**, amelyeknek az égői egyenként vezérelhetők. [A teljes lista](#támogatott-füzérek)

**Még nincs hozzá füzéred? [Nézd meg az összes effektet egy 3D-s fán](https://fairytree.app/play/)**, telepítés nélkül.

## Mit tud?

![A kezelőfelület: balra a 3D-s fa, jobbra az effektek kártyái](docs/pictures/page.hu.jpg)

### Saját effektek

![Az Effektműhely telefonon: kész effektek a kezdéshez, és egyikük rétegekre bontva](docs/pictures/guide-lab.hu.jpg)

- **Effektműhely.** Új effekt programozás nélkül: tizenöt építőelem, például sávok, gyűrűk, hóesés és csillogás, rétegenként egymásra rakva.
- **Effektíró.** JavaScript-szerkesztő a böngészőben, saját effektek írásához. Az eredmény gépelés közben látszik a 3D-s fán, példák és bevezető segítik a kezdést.
- **Effekt mesterséges intelligenciával.** A projektben külön [útmutató](AGENTS.md) van az MI-k számára, így egy kérésből is készülhet új effekt.

### Kész effektek

<p>
<img src="docs/pictures/trees.webp" alt="Négy fa egymás mellett: felszálló füstpamacs, huzatban hajladozó gyertyák, az ágak közül pislogó manók és emelkedő víz" width="100%">
</p>

- **Több mint nyolcvan beépített effekt**, köztük tűz, vihar, sarki fény, tűzijáték, fénypengék és becsapódó üstökösök. Hangulat szerint szűrhetők: nyugis, bulis és éjszakai.
- **Saját színek és tempó.** Minden effekt átállítható, a módosított változat új néven elmenthető.
- **Zenére mozgó effektek.** Tíz effekt arra mozog, amit a telefon vagy a számítógép mikrofonja hall, vagy egy kitalált ritmusra, ha egy mikrofon sem figyel. A mikrofonhoz https cím kell, például a Home Assistant Linké (korábbi nevén Home Assistant Cloud), vagy egy böngésző azon a gépen, amelyen a program fut. A hang nem hagyja el a böngészőt. A hangszórók közelébe tett [külön mikrofonos eszközzel](docs/music.hu.md) telefon sem kell.

### Kezelés

- **Vezérlés telefonról.** A kezelőfelület egy weboldal, amely a Home Assistant oldalsávjából vagy bármelyik böngészőből megnyitható. A 3D-s fa mindig azt mutatja, ami éppen a valódi fán megy.
- **Kedvenccsoportok.** Az effektek csoportokba rendezhetők, és egy csoport effektjei maguktól válthatják egymást.
- **Időzítés.** Napszakonként és naponként más-más csoport vagy effekt mehet, saját fényerővel. Például reggel nyugodt fények, este a kedvencek, éjszaka halvány derengés, hajnalban sötét.
- **Fényerő és kikapcsolás**, lágy átmenettel.
- **Home Assistant.** Az egész program futhat ott, alkalmazásként. A fa lámpaként is megjelenik benne, az összes effektjével, így irányítópultokon és automatizmusokban is használható.
- **Több karácsonyfa.** Egy telepítés több fát is kezel, külön effekttel és időzítéssel. Ugyanaz az effekt az összes fán is futhat, szinkronban.
- **Villogásszűrő.** A gyorsan villogó effektek jelölést kapnak, és egy kapcsolóval mindenkinél letilthatók. Ez a fényérzékeny epilepszia miatt fontos.

### A fa felmérése

A program telefonos videókból kiszámolja, hol van a fán minden egyes égő. Három-négy videó kell hozzá különböző irányokból, összesen nagyjából tíz perc. A számítás az otthonodban fut, mesterséges intelligencia nélkül. Felmérés nélkül is használható a program: ilyenkor becsült elrendezéssel dolgozik.

### Megbízhatóság és adatvédelem

- Áramszünet vagy wifihiba után magától újra csatlakozik a füzérekhez.
- A beállítások áramszünet után is megmaradnak.
- Minden az otthonodban fut. Nincs regisztráció, nincs felhő, és a program semmit nem küld az internetre.
- A Home Assistantban csak az nyithatja meg a kezelőfelületet, aki oda belépett. Saját gépen futtatva jelszóval védhető.

Tudja-e ezt is? **[Minden, amit tud](docs/features.hu.md)**, és amit nem. Hogyan kell használni, képekkel: **[Használati útmutató](docs/guide.hu.md)**.

## Telepítés

### Home Assistantban (ezt ajánljuk)

Ha Home Assistant OS fut nálad, ez a legegyszerűbb út. Az a gép úgyis éjjel-nappal megy, semmi mást nem kell telepíteni, és a fa a telefonod Home Assistant alkalmazásából nyitható meg. Akkor is, ha nem vagy otthon, feltéve, hogy a Home Assistantodat kívülről is eléred.

[![A tároló hozzáadása a Home Assistantomhoz](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fhenkosch%2Ffairytree%23homeassistant)

1. Nyomd meg a fenti gombot. Kézzel így adható hozzá a tároló: a Home Assistantban **Beállítások → Alkalmazások → Alkalmazás telepítése**, a három pontos menüben **Tárolók**, és oda írd be, hogy `https://github.com/henkosch/fairytree#homeassistant`. (Az alkalmazások régi neve bővítmény.)
2. Válaszd ki a listából a **Magic Fairy Tree** nevűt, és telepítsd. Kapcsold be a **Megjelenítés az oldalsávban** és a **Watchdog** kapcsolót, majd indítsd el.
3. Nyisd meg az oldalsávból. Először egy szimulált fán fut. Ezen az oldalon (nem a Home Assistant oldalsávjában) válaszd a **Beállítások → Fényfüzérek beállítása** pontot: a program megkeresi a füzéreket a hálózaton, és végigvezet a beállításon.

**A Home Assistant már vezérli a Govee füzéreidet?** Akkor [még egy lépés](docs/install.hu.md#govee-füzérek-amelyeket-a-home-assistant-már-vezérel) kell, különben a program nem találja meg őket.

### Saját gépen

Home Assistant nélkül bármelyik gép megfelel, amely bekapcsolva marad, amíg a fa világít: windowsos, linuxos, Raspberry Pi vagy Mac. A [Node.js](https://nodejs.org) 22.15-ös vagy újabb változata kell hozzá.

    git clone https://github.com/henkosch/fairytree.git
    cd fairytree
    npm ci --omit=dev --ignore-scripts
    node server.js

Ha a Windows megkérdezi, hogy a Node.js használhatja-e a hálózatot, engedélyezd a magánhálózatokon. Aztán nyisd meg a <http://localhost:8765> címet.

Minden út lépésről lépésre, Dockerrel is, automatikus indítással: **[Telepítés](docs/install.hu.md)**.

## Támogatott füzérek

| Füzér | Állapot |
|---|---|
| Govee H80C4 | Kipróbálva: két füzér, összesen 400 égő, Home Assistantból és Windowsról vezérelve |
| Más Govee füzérek, amelyek támogatják a LAN Control funkciót | Típusfüggő, mi még egyet sem próbáltunk. Némelyiknek csak egy része tud világítani: a 30 méteres H70C5-nek [mások mérése szerint](docs/drivers.md#govee-strings-of-more-than-255-leds) az első 44 égője |
| WLED | Valódi eszközön még senki nem próbálta. A keresés megtalálja |
| DDP-, E1.31- (sACN-) vagy Art-Net-vezérlők, például Falcon vagy ESPixelStick | Valódi eszközön még senki nem próbálta |
| WS2812 és APA102 égők a programot futtató Raspberry Pi-re kötve | Valódi eszközön még senki nem próbálta. Home Assistantban és Dockerben nem működik |
| Twinkly | Valódi eszközön még senki nem próbálta. A keresés megtalálja |

A „még senki nem próbálta” azt jelenti, hogy az illesztőprogram a szabvány leírása alapján készült, és egy gépen futó, utánzott vezérlővel teszteltük. Ha van ilyen füzéred, te lennél az első: [írd meg, hogyan ment](https://github.com/henkosch/fairytree/issues/new/choose); magyarul is lehet.

Új füzértípushoz egyetlen fájlt kell írni, ehhez [sablon és leírás](docs/drivers.md) is van (angolul).

Valódi füzérrel eddig Home Assistant OS-en és Windowson futott a program. Linuxon, Macen és Dockerben a telepítést szimulált füzérekkel ellenőriztük.

## Így áll össze

<a href="docs/architecture/architecture.hu.svg?raw=true"><img src="docs/architecture/architecture.hu.svg" alt="A részek fentről lefelé: az oldal a telefon vagy a számítógép böngészőjében a szerverrel beszél, a szerver a lejátszóval, a lejátszó pedig a fényfüzérekkel. A Home Assistant, a mikrofonos eszköz és más fényprogramok a szerverhez csatlakoznak." width="100%"></a>

**Az oldal** a telefonodon vagy a számítógépeden mutatja a fát, és ott választasz effektet. **A szerver** az otthoni gépen fut: eldönti, mi menjen és mikor, és őrzi az összes beállítást. **A lejátszó** megrajzolja a képeket, és kiküldi őket a füzérekre. Kívülről csatlakozhat a Home Assistant, egy mikrofonos eszköz a zenéhez, és más fényprogram, például a LedFx: mind a szerverrel beszél, közvetlenül a fényekkel egyik sem.

Telefonon koppints a képre, hogy nagyban lásd. Részletesen: **[Architektúra](docs/architecture/overview.hu.md)**.

## Dokumentáció

| | |
|---|---|
| [Mit tud a program?](docs/features.hu.md) | A teljes lista, és az is, amit nem tud |
| [Használati útmutató](docs/guide.hu.md) | A kezelőfelület használata, képekkel |
| [Telepítés](docs/install.hu.md) | Home Assistant, Windows, Linux, Raspberry Pi, Mac, Docker |
| [A fa felmérése](docs/scanning.hu.md) | Hogyan készüljenek a videók, és mit jelentenek az üzenetek |
| [Külön mikrofonos eszköz](docs/music.hu.md) | Zenekövetés telefon nélkül: Home Assistant Voice PE, ESP32 WLED-del |
| [Fényműsorok](docs/light-shows.hu.md) | Egy zenére írt műsorok, a zene több készüléken |
| [Más fényprogramok](docs/programs.hu.md) | LedFx (zene) és xLights a fádon |
| [Saját effektek](docs/effects.hu.md) | Átszínezés, effektműhely, effektíró, MI |
| [A fa lámpaként a Home Assistantban](docs/home-assistant.hu.md) | Csatlakoztatás, példa automatizmusok, MQTT |
| [Biztonság](docs/security.hu.md) | Jelszó, távoli elérés |
| [Illesztőprogram írása](docs/drivers.md) | Új füzértípus támogatása (angolul) |
| [Útiterv](https://github.com/users/henkosch/projects/3/views/2) | Ami ezután jön, a GitHubon (angolul) |
| [Felépítés](docs/architecture.md) | A kód szerkezete (angolul) |
| [Webes API](docs/api/openapi.json) | Az oldal összes kérése, saját szkriptekhez (angolul); az `npm run api-docs` Swagger UI-ban mutatja meg |

## Közreműködés

A projektet [Henko](https://github.com/henkosch) és AI haverja, Claude készíti: az ötletek és a fa emberé, a gépelés java már nem. Hibajelentést, új effektet, illesztőprogramot és fordítást is szívesen fogadunk: [Közreműködés](CONTRIBUTING.hu.md). És [mutasd meg a fádat](https://github.com/henkosch/fairytree/discussions/categories/show-and-tell)! A változatok újdonságai a [változásnaplóban](CHANGELOG.md) olvashatók (angolul).

## Licenc

A program [MIT licencű](LICENSE). A Govee, a Twinkly és a WLED fejlesztőitől független projekt. Art-Net™ Designed by and Copyright Artistic Licence.

A felhasznált munkák: a [three.js](https://threejs.org) és a [CodeMirror](https://codemirror.net) (mindkettő MIT), az [Inter](https://rsms.me/inter/) és a [Fraunces](https://github.com/undercasetype/Fraunces) betűtípus (SIL Open Font License), valamint Matt Parker 2021-es karácsonyfájának [koordinátái](https://github.com/standupmaths/xmastree2021) (MIT). A licencszövegek a fájlok mellett találhatók.
