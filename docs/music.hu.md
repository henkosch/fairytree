# Külön mikrofonos eszköz

[English version](music.md)

A fa telefon nélkül is tudja követni a zenét: egy kis mikrofonos eszköz áll a hangszórók közelében, és elmondja a fának, mit hall. Amíg küld, a [zenére mozgó effektek](guide.hu.md#zenére-mozgó-effektek) ezt követik. Az eszköznek a hangszórók közelében a helye, mindegy, hol áll a fa.

**Magához a fához ebből semmi sem kell.** Mikrofon nélkül ezek az effektek kitalált ritmusra mennek, zenével pedig egy telefon vagy számítógép mikrofonjával is kipróbálhatók: [Zenére mozgó effektek](guide.hu.md#zenére-mozgó-effektek).

**Mennyire van kipróbálva?** Egy estén át, egyetlen Voice PE-vel (a 8 MB-os változattal, ESPHome 2026.12-vel), telefonról szóló zenével és valódi fával. Azóta a fa magától megszokja a szobát, a Voice PE pedig az érintetlen hangot figyeli; ezeket még alig próbáltuk ki. Hogy közben mennyire jól működik az ébresztőszó, azt nem vizsgáltuk. Az ESP32-t WLED-del csak szimuláltuk. Ha kipróbálod, kérjük, [írd meg, hogy ment](https://github.com/henkosch/fairytree/issues/new/choose).

## Alkalmas eszközök

| Eszköz | Mi kell hozzá? |
|---|---|
| [Home Assistant Voice Preview Edition](#home-assistant-voice-pe) (Voice PE) | a firmware kiegészítése ESPHome-mal |
| [ESP32 mikrofonnal](#esp32-wled-del) | WLED, 0.15-ös vagy újabb; saját kiegészítés nem kell |
| [Más küldők](#más-küldők), például a Music Assistant | csak a saját beállításaik; még egyiket sem próbáltuk |

Az eszköznek és a fát vezérlő gépnek ugyanazon az otthoni hálózaton kell lennie. A legjobb hely egy hangszóró közelében van, de ne érjen hozzá.

## Kiválasztás

Az oldalon nyomd meg a kártyák fölötti hangjegyes gombot, majd a **Zene és mikrofon** sort, vagy nyisd meg a **Beállítások → Zene** pontot. Válassz ott egy effektet, utána pedig a **Külön mikrofonos eszköz** lehetőséget. Az oldal megmondja, elérhető-e eszköz, és hall-e valamit. Bekapcsolni semmit sem kell: amíg egy eszköz küld, a zenére mozgó effektek követik.

**Működik?** Nyolc sáv élőben mutatja, mit hall az eszköz, a mély hangoktól a magasakig. Bármelyik effekt megy is, a sávok mozognak, így előbb kipróbálhatod az eszközt:

- **Nem érkezik semmi:** a sávok laposak és szürkék. [Mit tegyél?](#ha-nem-jön-semmi)
- **Csend van:** a sávok alacsonyak, de látszanak: az eszköz működik.
- **Hall valamit:** a sávok együtt ugrálnak a hanggal, és a fények követik.

A fa magától megszokja a szobádat: megtanulja, milyen ott a csend, és éppen milyen hangos a zene, bárhol áll az eszköz, és bármit hallgatsz. Ha a zene sokkal hangosabb vagy halkabb lesz, a fények néhány másodperc múlva megint a teljes tartományukban mozognak. Egy ventilátor vagy páraelszívó néhány másodperc múlva már csendnek számít. Az **érzékenység** középen szinte mindenkinek jó. Feljebb véve egy hangnak kevésbé kell kiemelkednie abból, ami mindig hallatszik, lejjebb véve jobban.

Ha több eszköz küld, mindegyiknek saját sávjai vannak: tapsolj az egyik mellett, és látod, melyik az. Amíg a fények mikrofont követnek, a fa képén is van egy gomb apró sávokkal; ez a mikrofon kiválasztásához visz.

- Ez a fához tartozik, nem a telefonodhoz: az oldal bezárása és áramszünet után is folytatódik.
- Az effekt mindenre mozdul, amit az eszköz hall, akár zene, akár nem, csendben pedig nyugodtan megy tovább. Ha másfél másodpercig semmi nem jön az eszköztől, az effekt fokozatosan áttér egy kitalált ritmusra.
- A többi effektet az eszköz nem befolyásolja. Amíg olyan effekt megy, a fa nem is figyel rá.
- Az oldalon a 3D-s fa közben ugyanazt mutatja, mint a valódi, nagyjából ugyanabban a pillanatban.
- Ha letiltottad a villogó effekteket, az ütések helyett lágyan erősödik fel a fény.
- A beszélgetésre is mozdul. Ha ez zavar, vedd lejjebb az **érzékenységet**.

**Ha több eszközöd van:** a **Melyik eszközt kövesse?** listában válaszd ki, melyiket kövesse ez a fa. A listában minden eszköz szerepel, amelytől az elmúlt tíz percben érkezett valami. A Voice PE azzal a névvel látszik, amelyet eredetileg a Home Assistantban kapott, például *Home Assistant Voice 0a1b2c*; egy ESP32 WLED-del a címével szerepel. Az **Amelyik éppen elérhető** beállítással a fa az elsőt követi, amelyik küld, amíg három másodpercig el nem hallgat; ha közben egy telefon vagy számítógép is figyel, az az első. Ha kiválasztottál egy eszközt, az megy elöl, és ha ki van kapcsolva, a fa nem vált át egy másikra: az effekt kitalált ritmusra megy, és ezt az oldal is kiírja. Ha több fád van, mindegyik másik eszközt követhet.

**Egy számítógép mikrofonja** is használható: nyisd meg az oldalt egy böngészőben azon a számítógépen, ott válaszd az **Ez az eszköz** lehetőséget, és hagyd nyitva az oldalt. Ezt a böngészők csak https címen engedik, vagy azon a gépen, amelyen a program fut: [ezek a megoldások működnek](guide.hu.md#zenére-mozgó-effektek). Maga a program nem figyeli annak a gépnek a mikrofonját, amelyen fut.

**A Home Assistantból:** ha a fa [össze van kötve vele](home-assistant.hu.md), a zenére mozgó effektek ugyanúgy ott vannak a lámpája listájában, mint a többi. Így egy automatizmus kiválaszthat egyet, amikor elindul a zenelejátszód, és visszatérhet az időzítéshez, amikor leáll.

## Home Assistant Voice PE

Kell hozzá az ESPHome Device Builder, amely a Home Assistant egyik alkalmazása, és egy Voice PE ESPHome 2026.12-vel vagy újabbal.

Amit előtte tudni érdemes:

- Ha átvetted a Voice PE felügyeletét, a frissítéseit az ESPHome Device Builderben, az **Update** gombbal telepítheted. Ha a Home Assistant mégis felajánl hozzá egyet, az a gyári firmware: ha azt telepíted, ez a kiegészítés kikerül belőle. Az ébresztőszó és minden más ugyanúgy működik, mint addig. A visszaút [lejjebb](#vissza-az-eredeti-firmware-hez) van.
- **A Voice PE-nek két változata van**, az egyikben 16 MB, a másikban 8 MB hely van a firmware-nek, és mindegyiknek a sajátja kell. A másikéval nagy valószínűséggel el sem indulna. Az ESPHome Device Builder magától a megfelelő sort írja a konfigurációba, ezért **azt a sort soha ne írd át, és máshonnan se másolj ilyet**. Ha a Voice PE neve úgy kezdődik, hogy `ha-voice-8mb`, a sor végén `home-assistant-voice.8mb.yaml` kell hogy álljon.

1. A Home Assistantban nyisd meg az **ESPHome Device Builder** alkalmazást. A Voice PE felfedezett eszközként jelenik meg: nyomd meg a **Take control** gombot, és válaszolj a kérdésekre.
2. A kártyáján nyomd meg az **Edit** gombot, és írd be a két megjelölt részt. A `192.0.2.10` helyére a fát vezérlő gép címe kerül; ha a fa a Home Assistant alkalmazásaként fut, az a Home Assistant címe.

   ```yaml
   substitutions:
     tree_address: 192.0.2.10        # ezt írd be

   packages:
     # Az itt lévő sor pontosan úgy marad, ahogy van, ez pedig alá kerül:
     tree_music: github://henkosch/fairytree/packaging/voice-pe/voice-pe-music.yaml@main
   ```

   Ha már van `substitutions:` vagy `packages:` rész, csak a sort írd bele.
3. Nyomd meg az **Install**, majd a **Wirelessly** gombot. Első alkalommal ez néhány percig tart.
4. A Home Assistantban a **Beállítások → Eszközök és szolgáltatások → ESPHome** alatt nyisd meg a Voice PE eszközt, és kapcsold be a **Send music to the tree** kapcsolót. Addig ki van kapcsolva, és olyankor semmit nem számol és nem küld. Ha magától visszakapcsol, kevés a szabad memória a Voice PE-ben; ezt a naplója is megírja.
5. A fa oldalán válaszd ki az eszközt, ahogy [feljebb](#kiválasztás) áll.

Jó tudni:

- **Hangot nem küld**, csak azt, hogy 16 hangmagasság-sáv milyen erős, másodpercenként ötvenszer.
- **A Voice PE beszédhez tisztítja meg a hangot, és ehhez a zene is csak zaj.** Ezért amíg be van kapcsolva a küldés, és senki sem beszél az eszközhöz, a fa úgy kapja a hangot, ahogy a mikrofon hallja, a hangasszisztens csatornáján. Az ébresztőszóra vagy a gombra az asszisztens azonnal visszakapja a csatornáját, és amíg nem végzett, a fa nem hall semmit. Az ébresztőszónak saját csatornája van, az nem változik. Ez a megoldás új, még alig próbáltuk ki.
- A fa mindent hall, amit a mikrofon: azt is, amit maga a Voice PE játszik le, és azt is, ha beszélgettek.
- Ha a Home Assistantban be van állítva, hogy még egyszer ellenőrizze a Voice PE ébresztőszavát, akkor az asszisztensnek mindig kell a csatornája. Ilyenkor a fa a megtisztított hangot kapja, amelyben sokkal kevesebb marad a zenéből.
- Ha az oldalán lévő kapcsolóval vagy máshogy el van némítva, nem hall semmit, így a fa sem.
- Ha a hangos zene a fán sosem erősebb a halknál, írd a `substitutions` részbe ezt: `tree_music_gain: "8"`. Ha a halk zenét nem hallja, akkor `"32"` legyen. Amíg a fa hall valamit, a Voice PE naplójában félpercenként ott van, milyen hangos volt a leghangosabb rész. Ha onnan mintákat le kellett vágni (*cut off*), túl nagy az érték.

### Vissza az eredeti firmware-hez

A legegyszerűbb mindkét változatnál: töröld a két sort, és telepítsd újra. Ekkor a gyári firmware fut rajta, továbbra is a te felügyeleteddel.

Ha a felügyeletet is visszaadnád:

1. **Ha a neve úgy kezdődik, hogy `ha-voice-8mb`:** a Home Assistantban telepítsd a Voice PE-hez felajánlott frissítést. A következő sorban lévő telepítőt ne használd: abban csak a 16 MB-os firmware van.

   **Egyébként:** kösd a Voice PE-t egy számítógéphez olyan USB-C-kábellel, amely adatot is átvisz, Chrome-ban vagy Edge-ben nyisd meg [a Voice PE telepítőjét](https://esphome.github.io/home-assistant-voice-pe/), és kövesd a lépéseit.
2. Az ESPHome Device Builderben töröld az eszközt, és ha újra felfedezi, válaszd az **Ignore** lehetőséget. Ezután a frissítések megint maguktól jönnek.

## ESP32 WLED-del

Egy ESP32 digitális mikrofonnal, például INMP441-gyel, és a [WLED](https://kno.wled.ge) ugyanilyen jól figyeli a zenét. Saját fényfüzér nem kell hozzá. Az alkatrészeket és a bekötést [a WLED leírása](https://kno.wled.ge/advanced/audio-reactive/) mutatja meg.

1. Telepítsd a WLED-et, és csatlakoztasd a wifihez.
2. A WLED-ben nyisd meg a **Config → Usermods → AudioReactive** részt: kapcsold be, válaszd ki a mikrofont és a lábait, és állítsd az automatikus erősítést (**AGC**) *Normal* értékre. Indítsd újra az ESP32-t.
3. Ugyanott, a **Sync** alatt a port maradjon 11988, a mód pedig legyen **Send**.
4. A fa oldalán válaszd ki az eszközt, ahogy [feljebb](#kiválasztás) áll.

A WLED az egész hálózatnak küld. Ha a fát vezérlő gép másik hálózaton van, mint az ESP32, például az egyik a vendégwifin, akkor nem jut el hozzá.

## Más küldők

A fa mindent követ, ami a WLED *UDP Sound Sync* üzeneteit küldi a 11988-as portra, és ehhez mikrofonos eszköz sem feltétlenül kell. **Ezek közül még egyiket sem próbáltuk ki;** ha te igen, kérjük, [írd meg, hogy ment](https://github.com/henkosch/fairytree/issues/new/choose).

- **A [Music Assistant](https://www.music-assistant.io/plugins/wled-audio-sync/)** bővítménye a *WLED Audio Sync*, amely ott még kísérleti. Azt küldi, amit éppen lejátszik, közvetlenül a zenéből, így a beszélgetés sem zavarja a fényeket. A port maradjon 11988.
- **A [WLED alkalmazás](https://github.com/Moustachauve/WLED-App) Androidon** azt tudja küldeni, amit a telefon hall. A beállításaiban kapcsold be a *Sound Sync (Beta)* lehetőséget, és válaszd a *Multicast* módot.
- **Az [SR WLED audio server](https://github.com/Victoare/SR-WLED-audio-server-win)** azt küldi, amit egy windowsos számítógép játszik le.

A fa oldalán ugyanúgy a címükkel szerepelnek a listában, mint egy ESP32 WLED-del.

## Ha nem jön semmi

| Mit ír az oldal? | Mit tegyél? |
|---|---|
| Mikrofonos eszköztől nem érkezik semmi | Be van kapcsolva az eszköz, és a küldés is? A Voice PE-n erre a *Send music to the tree* kapcsoló való. Jó a cím? Nem változott meg? Adj a fát vezérlő gépnek állandó címet a routeren. Dockerben a gép saját hálózata kell (`network_mode: host`), ahogy a `compose.yml` fájlunkban van |
| A kiválasztott eszköztől most nem érkezik semmi | Be van kapcsolva az eszköz, és a küldés is? Ha másikat szeretnél, válaszd ki a listából. Ha egy WLED-es eszköz új címet kap, a fának az új eszköz: adj neki állandó címet a routeren |
| Egy Voice PE csak címmel szerepel a listában, név nélkül | A kiegészítés régebbi változata fut rajta: telepítsd újra az ESPHome Device Builderben |
| Az eszköz elérhető, és csend van, pedig szól a zene | Ha a sávok alacsonyak maradnak, tedd közelebb a hangszóróhoz. Ha mozognak, a fények viszont alig, vedd feljebb az érzékenységet |
| Egy másik program már figyeli az ilyen eszközöket | A fát vezérlő gépen egy másik program használja a 11988-as portot, például a LedFx. Zárd be |
| A fa csendben is mozog | Vedd lejjebb az érzékenységet. WLED-nél emeld a *Squelch* értékét |

A program csak a saját hálózatodban lévő eszközöket hallja meg. Erről bővebben: [Biztonság](security.hu.md#külön-mikrofonos-eszköz).
