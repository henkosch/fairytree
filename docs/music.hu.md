# Mikrofonos eszköz a fánál

[English version](music.md)

A fa telefon nélkül is tudja követni a zenét: egy kis mikrofonos eszköz áll a hangszórók közelében, és elmondja a fának, mit hall. Amíg zene szól, a fán egy zenére mozgó effekt megy, utána visszatér a megszokott.

**Magához a fához ebből semmi sem kell.** Az összes többi effekt enélkül is működik, a zenére mozgó effektek kipróbálásához pedig elég egy telefon vagy számítógép mikrofonja: [Zenére mozgó fények](guide.hu.md#zenére-mozgó-fények).

**Mennyire van kipróbálva?** Mesterséges zenével, szimulált eszközökkel és szimulált fényfüzérekkel. A Voice PE kiegészítése valódi készüléken még nem futott, csak a számításait fordítottuk le és ellenőriztük számítógépen. Ha kipróbálod, kérjük, [írd meg, hogy ment](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

## Alkalmas eszközök

| Eszköz | Mi kell hozzá? |
|---|---|
| [Home Assistant Voice Preview Edition](#home-assistant-voice-pe) (Voice PE) | a firmware kiegészítése ESPHome-mal |
| [ESP32 mikrofonnal](#esp32-wled-del) | WLED, 0.15-ös vagy újabb; saját kiegészítés nem kell |

Az eszköznek és a fát vezérlő gépnek ugyanazon az otthoni hálózaton kell lennie. A legjobb hely egy hangszóró közelében van, de ne érjen hozzá.

## Bekapcsolás

Az oldalon válaszd a **Bulis** szűrőt, majd a **Zenére mozgó fények** sort, vagy nyisd meg a **Beállítások → Zene** pontot. Ott válaszd a **Mikrofonos eszköz a fánál** lehetőséget, és kapcsold be a **Kövesse a zenét** kapcsolót. Az oldal megmondja, elérhető-e eszköz, és hall-e zenét.

- Ez a fához tartozik, nem a telefonodhoz: az oldal bezárása és áramszünet után is folytatódik. Ha több fád van, mindegyiknek külön kapcsolója van.
- Az utolsó szám után nagyjából húsz másodperccel visszatér a megszokott effekt, a következő számnál pedig újra a zenéé a fa.
- Kikapcsol, ha valaki effektet, csoportot vagy az időzítést választja. A kikapcsolt fények kikapcsolva maradnak, bármi szól is.
- Ha letiltottad a villogó effekteket, az ütések helyett lágyan erősödik fel a fény.
- A beszédet is zenének hallja: a tévé vagy egy hangos beszélgetés is elindíthatja. Ilyenkor vedd lejjebb az **érzékenységet**, vagy csak akkor kapcsold be, amikor szeretnéd, például a Home Assistantból.

**A Home Assistantból:** ha a fa [össze van kötve vele](home-assistant.hu.md), az eszközénél van egy **Zenekövetés** kapcsoló és egy **Effekt zenéhez** lista. Így egy automatizmus bekapcsolhatja, amikor elindul a zenelejátszód, és kikapcsolhatja, amikor leáll.

## Home Assistant Voice PE

Kell hozzá az ESPHome Device Builder, amely a Home Assistant egyik alkalmazása, és egy Voice PE ESPHome 2026.12-vel vagy újabbal.

Amit előtte tudni érdemes: ha átvetted a Voice PE felügyeletét, a frissítései többé nem jönnek maguktól; az ESPHome Device Builderben, az **Update** gombbal telepítheted őket. Az ébresztőszó és minden más ugyanúgy működik, mint addig. A visszaút [lejjebb](#vissza-az-eredeti-firmware-hez) van.

1. A Home Assistantban nyisd meg az **ESPHome Device Builder** alkalmazást. A Voice PE felfedezett eszközként jelenik meg: nyomd meg a **Take control** gombot, és válaszolj a kérdésekre.
2. A kártyáján nyomd meg az **Edit** gombot, és írd be a két megjelölt részt. A `192.0.2.10` helyére a fát vezérlő gép címe kerül; ha a fa a Home Assistant alkalmazásaként fut, az a Home Assistant címe.

   ```yaml
   substitutions:
     tree_address: 192.0.2.10        # ezt írd be

   packages:
     # Az itt lévő sor marad, ahogy van, ez pedig alá kerül:
     tree_music: github://henkosch/magic-fairy-tree/extras/voice-pe-music.yaml@main
   ```

   Ha már van `substitutions:` vagy `packages:` rész, csak a sort írd bele.
3. Nyomd meg az **Install**, majd a **Wirelessly** gombot. Első alkalommal ez néhány percig tart.
4. A Home Assistantban a **Beállítások → Eszközök és szolgáltatások → ESPHome** alatt nyisd meg a Voice PE eszközt, és kapcsold be a **Send music to the tree** kapcsolót. Addig ki van kapcsolva, és olyankor semmit nem számol és nem küld.
5. A fa oldalán válaszd ki az eszközt, ahogy [feljebb](#bekapcsolás) áll.

Jó tudni:

- **Hangot nem küld**, csak azt, hogy 16 hangmagasság-sáv milyen erős, másodpercenként ötvenszer.
- A Voice PE mikrofonja kiszűri azt, amit maga a Voice PE játszik le, és az egyenletes zajok egy részét is. Ezért a más hangszóróból szóló zenét hallja a legjobban; azt, ami magából a Voice PE-ből szól, alig.
- Ha az oldalán lévő kapcsolóval vagy máshogy el van némítva, nem hall semmit, így a fa sem.
- Ha a hangos zene a fán sosem erősebb a halknál, írd a `substitutions` részbe ezt: `tree_music_gain: "4"`. Ha a halk zenét nem hallja, akkor `"16"` legyen.

### Vissza az eredeti firmware-hez

1. Kösd a Voice PE-t egy számítógéphez olyan USB-C-kábellel, amely adatot is átvisz.
2. Chrome-ban vagy Edge-ben nyisd meg [a Voice PE telepítőjét](https://esphome.github.io/home-assistant-voice-pe/), és kövesd a lépéseit. Ez az eredeti firmware, a legújabb változatában.
3. Az ESPHome Device Builderben töröld az eszközt, és ha újra felfedezi, válaszd az **Ignore** lehetőséget. Ezután a frissítések megint maguktól jönnek.

Ha megtartanád a felügyeletét, és csak ezt a kiegészítést vennéd ki, töröld a két sort, és telepítsd újra.

## ESP32 WLED-del

Egy ESP32 digitális mikrofonnal, például INMP441-gyel, és a [WLED](https://kno.wled.ge) ugyanilyen jól figyeli a zenét. Saját fényfüzér nem kell hozzá. Az alkatrészeket és a bekötést [a WLED leírása](https://kno.wled.ge/advanced/audio-reactive/) mutatja meg.

1. Telepítsd a WLED-et, és csatlakoztasd a wifihez.
2. A WLED-ben nyisd meg a **Config → Usermods → AudioReactive** részt: kapcsold be, válaszd ki a mikrofont és a lábait, és állítsd az automatikus erősítést (**AGC**) *Normal* értékre. Indítsd újra az ESP32-t.
3. Ugyanott, a **Sync** alatt a port maradjon 11988, a mód pedig legyen **Send**.
4. A fa oldalán válaszd ki az eszközt, ahogy [feljebb](#bekapcsolás) áll.

Vannak számítógépes programok is, amelyek mikrofon nélkül küldik ugyanezt, például Windowsra az [SR WLED audio server](https://github.com/Victoare/SR-WLED-audio-server-win). Ezeket itt nem próbáltuk ki.

A WLED az egész hálózatnak küld. Ha a fát vezérlő gép másik hálózaton van, mint az ESP32, például az egyik a vendégwifin, akkor nem jut el hozzá.

## Ha nem jön semmi

| Mit ír az oldal? | Mit tegyél? |
|---|---|
| Mikrofonos eszköztől még nem érkezett semmi | Be van kapcsolva az eszköz, és a küldés is? Jó a cím? Nem változott meg? Adj a fát vezérlő gépnek állandó címet a routeren. Dockerben a gép saját hálózata kell (`network_mode: host`), ahogy a `compose.yml` fájlunkban van |
| Az eszköz elérhető, de nem szól zene | Tedd közelebb a hangszóróhoz, vagy vedd feljebb az érzékenységet |
| Egy másik program már figyeli az ilyen eszközöket | A fát vezérlő gépen egy másik program használja a 11988-as portot, például a LedFx. Zárd be |
| A fa csendben is mozog | Vedd lejjebb az érzékenységet. WLED-nél emeld a *Squelch* értékét |

A program csak a saját hálózatodban lévő eszközöket hallja meg. Erről bővebben: [Biztonság](security.hu.md#mikrofonos-eszköz).
