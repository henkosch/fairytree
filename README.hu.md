# Magic Fairy Tree

[In English](README.md)

Nyílt forráskódú program, amely fényeffekteket játszik le karácsonyfára tett, egyenként vezérelhető LED-füzéreken. Ismeri minden égő térbeli helyét, ezért az effektek a fa egészén mozognak: a láng alulról felfelé csap, a fénysíkok átszelik a fát, az üstökös körbefut rajta.

![Négy effekt egymás mellett: fénypengék, széllökéses lángok, áradás és jégcsengők](docs/pictures/trees.webp)

**[Kipróbálom a böngészőben](https://henkosch.github.io/magic-fairy-tree/)** – egy 3D-s fán minden effekt megnézhető, telepítés és fényfüzér nélkül.

## Mit tud?

![A kezelőfelület: balra a 3D-s fa, jobbra az effektek kártyái](docs/pictures/page.hu.jpg)

### Effektek

- **Több mint hetven beépített effekt**, köztük tűz, vihar, sarki fény, tűzijáték, fénypengék és becsapódó üstökösök. Hangulat szerint szűrhetők: nyugis, bulis és éjszakai.
- **Saját színek és tempó.** Minden effekt átállítható, a módosított változat új néven elmenthető.
- **Effektműhely.** Új effekt programozás nélkül: tizenöt építőelem, például sávok, gyűrűk, hóesés és csillogás, rétegenként egymásra rakva.
- **Effektíró.** JavaScript-szerkesztő a böngészőben, saját effektek írásához. Az eredmény gépelés közben látszik a 3D-s fán, példák és bevezető segítik a kezdést.
- **Effekt mesterséges intelligenciával.** A projektben külön [útmutató](AGENTS.md) van az MI-k számára, így egy kérésből is készülhet új effekt.

### Kezelés

- **Vezérlés telefonról.** A kezelőfelület böngészőben fut, alkalmazást nem kell telepíteni. A 3D-s fa mindig azt mutatja, ami éppen a valódi fán megy.
- **Kedvenccsoportok.** Az effektek csoportokba rendezhetők, és egy csoport effektjei maguktól válthatják egymást.
- **Időzítés.** Napszakonként és naponként más-más csoport vagy effekt mehet, saját fényerővel. Például reggel nyugodt fények, este a kedvencek, éjszaka halvány derengés, hajnalban sötét.
- **Fényerő és kikapcsolás**, lágy átmenettel.
- **Home Assistant.** A fa ott is megjelenik magától, lámpaként, az összes effektjével, és automatizmusokban is használható. Eddig csak színlelt Home Assistanttal próbáltuk ki.
- **Több karácsonyfa.** Egy telepítés több fát is kezel, külön effekttel és időzítéssel. Ugyanaz az effekt az összes fán is futhat, szinkronban.
- **Villogásszűrő.** A gyorsan villogó effektek jelölést kapnak, és egy kapcsolóval mindenkinél letilthatók. Ez a fényérzékeny epilepszia miatt fontos.

### A fa felmérése

A program telefonos videókból kiszámolja, hol van a fán minden egyes égő. Három-négy videó kell hozzá különböző irányokból, összesen nagyjából tíz perc. A számítás a saját gépeden fut, mesterséges intelligencia nélkül. Felmérés nélkül is használható a program: ilyenkor becsült elrendezéssel dolgozik.

### Megbízhatóság és adatvédelem

- Áramszünet vagy wifihiba után magától újra csatlakozik a füzérekhez.
- A beállítások áramszünet után is megmaradnak.
- Minden a saját gépeden fut. Nincs regisztráció, nincs felhő, és a program semmit nem küld az internetre.
- A kezelőfelület jelszóval védhető.

Az összes funkció részletesen, képekkel: **[Használati útmutató](docs/guide.hu.md)**.

## Gyors indulás

Szükséged lesz egy gépre, amely bekapcsolva marad, amíg a fa világít, és rajta a [Node.js](https://nodejs.org) 22.15-ös vagy újabb változatára.

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    node server.js

1. Ha a Windows megkérdezi, hogy a Node.js használhatja-e a hálózatot, engedélyezd a magánhálózatokon.
2. Nyisd meg a <http://localhost:8765> címet. A program először egy szimulált fán fut.
3. A **Beállítások → Fényfüzérek beállítása** pont megkeresi a füzéreket a hálózaton, és végigvezet a beállításon.

Részletes leírás Windowsra, Linuxra, Raspberry Pi-re, Macre és Dockerre, automatikus indítással: [Telepítés](docs/install.hu.md).

## Támogatott füzérek

| Füzér | Állapot |
|---|---|
| Govee H80C4 | Kipróbálva: két füzér, összesen 400 égő, Windowsról vezérelve |
| Más Govee füzérek, amelyek támogatják a LAN Control funkciót | Elvileg működnek, még senki nem próbálta |
| WLED | Valódi eszközön még senki nem próbálta. A keresés megtalálja |
| DDP-, E1.31- (sACN-) vagy Art-Net-vezérlők, például Falcon vagy ESPixelStick | Valódi eszközön még senki nem próbálta |
| WS2812 és APA102 égők a programot futtató Raspberry Pi-re kötve | Valódi eszközön még senki nem próbálta |
| Twinkly | Valódi eszközön még senki nem próbálta. A keresés megtalálja |

A „még senki nem próbálta” azt jelenti, hogy az illesztőprogram a szabvány leírása alapján készült, és egy gépen futó, utánzott vezérlővel teszteltük. Ha van ilyen füzéred, te lennél az első: [írd meg, hogyan ment](https://github.com/henkosch/magic-fairy-tree/issues/new/choose); magyarul is lehet.

Új füzértípushoz egyetlen fájlt kell írni, ehhez [sablon és leírás](docs/drivers.md) is van (angolul).

Valódi füzérrel eddig csak Windowson futott a program. Linuxon, Macen és Dockerben a telepítést szimulált füzérekkel ellenőriztük.

## Dokumentáció

| | |
|---|---|
| [Használati útmutató](docs/guide.hu.md) | A kezelőfelület minden funkciója |
| [Telepítés](docs/install.hu.md) | Windows, Linux, Raspberry Pi, Mac, Docker |
| [A fa felmérése](docs/scanning.hu.md) | Hogyan készüljenek a videók, és mit jelentenek az üzenetek |
| [Más fényprogramok](docs/programs.hu.md) | LedFx (zene) és xLights a fádon |
| [Saját effektek](docs/effects.hu.md) | Átszínezés, effektműhely, effektíró, MI |
| [Home Assistant](docs/home-assistant.hu.md) | Beállítás, példa automatizmusok, MQTT |
| [Biztonság](docs/security.hu.md) | Jelszó, távoli elérés |
| [Illesztőprogram írása](docs/drivers.md) | Új füzértípus támogatása (angolul) |
| [Felépítés](docs/architecture.md) | A kód szerkezete (angolul) |

## Közreműködés

Hibajelentést, új effektet, illesztőprogramot és fordítást is szívesen fogadunk: [Közreműködés](CONTRIBUTING.hu.md). A változatok újdonságai a [változásnaplóban](CHANGELOG.md) olvashatók (angolul).

## Licenc

A program [MIT licencű](LICENSE). A Govee, a Twinkly és a WLED fejlesztőitől független projekt. Art-Net™ Designed by and Copyright Artistic Licence.

A felhasznált munkák: [three.js](https://threejs.org) (MIT), az [Inter](https://rsms.me/inter/) és a [Fraunces](https://github.com/undercasetype/Fraunces) betűtípus (SIL Open Font License), valamint Matt Parker 2021-es karácsonyfájának [koordinátái](https://github.com/standupmaths/xmastree2021) (MIT). A licencszövegek a fájlok mellett találhatók.
