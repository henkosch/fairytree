# Home Assistant

[In English](home-assistant.md)

Ez az oldal arról szól, hogyan lesz a fából lámpa a Home Assistantban. Hogyan futhat ott az egész program, azt a [Telepítés](install.hu.md#home-assistant) írja le; a lámpa akkor is működik, ha a program másik gépen fut.

A fa magától megjelenhet a Home Assistantban, lámpaként, az összes effektjével. Onnan is kapcsolhatod, és automatizmusokban is használhatod. A kettő MQTT-n keresztül beszél egymással, ami szinte minden Home Assistantban megvan, vagy pár perc alatt telepíthető.

**Mennyire próbáltuk ki:** egy valódi Home Assistanttal (2026.12) és a Mosquitto brókerével: a lámpát, az effektjeit, a csoportokat és a gombokat. A képet, a *Most látható* részt, a rövid időre kért effekteket, a kártyát, a tervrajzot, a lenti példa automatizmusokat, a titkosított kapcsolatot és a régebbi változatokat csak tesztekben, utánzott brókerrel. Ha nálad valami máshogy működik, [írd meg](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

Home Assistant 2024.11 vagy újabb kell hozzá.

## Kártya az irányítópultra

Ha a fa már ott van a Home Assistantban ([Beállítás](#beállítás)), saját helyet kaphat egy irányítópulton: egy kép arról, ami éppen megy, a fényerő, a kedvenc effektjeid, a csoportok, és visszaút az időzítéshez.

**A rövid út:** nyisd meg a **Beállítások → Eszközök és szolgáltatások → MQTT** oldalt, majd a fádat. Az **Add to… → Add to a dashboard** (hozzáadás egy irányítópulthoz) egyszerre kiteszi az összes részét (Home Assistant 2026.11 vagy újabb).

**A szebb út,** egy szakaszokból álló irányítópulton:

1. Nyomd meg a ceruzát a jobb felső sarokban, majd hozz létre egy új, kézzel összerakott szakaszt (**Create section → Manual section**).
2. Nyomd meg az új szakasz ceruzáját, az ablak menüjében válaszd a **Szerkesztés YAML-ként** pontot, és ezt tedd az ott lévő szöveg helyére:

```yaml
type: grid
cards:
  - type: picture-entity
    entity: image.karacsonyfa_kep
    show_name: false
    show_state: false
    fit_mode: cover
    tap_action: {action: more-info}
    grid_options: {columns: 4, rows: 4}
  - type: tile
    entity: light.karacsonyfa
    state_content: [state, effect]
    features:
      - type: light-brightness
      - type: light-effect
        effects: [Gyertyák, Hóesés, Jégdiszkó]
    grid_options: {columns: 8, rows: 3}
  - type: tile
    entity: sensor.karacsonyfa_most_lathato
    state_content: [state, chosen_by]
    grid_options: {columns: 8, rows: 1}
  - type: tile
    entity: select.karacsonyfa_kedvenccsoport
    features: [{type: select-options}]
    grid_options: {columns: 12}
  - type: tile
    entity: button.karacsonyfa_kovetkezo_effekt
    tap_action:
      action: perform-action
      perform_action: button.press
      target: {entity_id: button.karacsonyfa_kovetkezo_effekt}
    grid_options: {columns: 6}
  - type: tile
    entity: button.karacsonyfa_vissza_az_idoziteshez
    tap_action:
      action: perform-action
      perform_action: button.press
      target: {entity_id: button.karacsonyfa_vissza_az_idoziteshez}
    visibility:
      - {condition: state, entity: button.karacsonyfa_vissza_az_idoziteshez, state_not: unavailable}
    grid_options: {columns: 6}
```

3. Írd bele a saját neveidet. Az eszköz oldalán találod őket: koppints egy részre, majd a fogaskerékre, ott az **Entitásazonosító**. A fa nevétől és a nyelvtől függ, és később nem változik, így származhat a rész egy régebbi nevéből is.
4. Az `effects` sorba azokat írd, amelyeket kéznél szeretnél tartani, pontosan úgy, ahogy a lámpa listájában állnak. E nélkül a sor nélkül az összes választható.

Az effektválasztóhoz a csempén (`light-effect`) Home Assistant 2026.9 kell. Régebbinél hagyd ki a két sorát; ha a csempére koppintasz, ott az összes effekt. Az utolsó gomb csak akkor látszik, ha a fának van időzítése.

## Beállítás

**Ha a program a [Home Assistant alkalmazásaként](install.hu.md#home-assistant) fut**, csak az 1. lépés kell, felhasználót és címet nem kell megadnod. Utána az oldalon, a **Beállítások → Home Assistant** pontban nyomd meg a **Csatlakozás** gombot: a program a Home Assistanttól tudja meg, hol a bróker. Ha már a Mosquitto broker alkalmazást használod az MQTT-integrációval, az 1. lépés is kész. Ha a brókered máshol fut, nyisd meg ott a **Másik bróker** részt, és töltsd ki a mezőket a 2. és a 3. lépés szerint.

**1. A bróker.** Ez egy kis program, amely üzeneteket továbbít. Ha a Home Assistantodban már ott van az MQTT-integráció, folytasd a 2. lépéssel.

- A Home Assistantban nyisd meg a **Beállítások → Alkalmazások** oldalt (régebbi változatokban **Bővítmények**), telepítsd a **Mosquitto broker** nevűt, és indítsd el.
- A **Beállítások → Eszközök és szolgáltatások** oldalon ezután megjelenik a felfedezett MQTT. Add hozzá.

**2. Egy felhasználó a fának.** A **Beállítások → Személyek → Felhasználók** oldalon vegyél fel egy felhasználót, például `fairytree` néven, saját jelszóval. Rendszergazdai jog nem kell neki. Ha nem látod a felhasználókat, kapcsold be a profilodban a haladó módot. A `homeassistant` és az `addons` név foglalt, azokat a bróker használja.

Ne a saját felhasználódat add meg: a programnak eredeti formájában kell tárolnia a jelszót, így el tudja olvasni, aki hozzáfér az adatmappájához.

**3. A fa oldalán** nyisd meg a **Beállítások → Home Assistant** részt, és töltsd ki:

| Mező | Mi kerül bele |
|---|---|
| A bróker címe | A Home Assistant címe, például `homeassistant.local` vagy `192.0.2.10`. Ha a nevet nem találja, az IP-címet add meg |
| Felhasználónév, jelszó | Az új felhasználóé |
| További beállítások: port | 1883, titkosított kapcsolatnál 8883 |
| További beállítások: nevek a Home Assistantban | Milyen nyelven szerepeljenek ott az effektek és a csoportok |

**Csatlakozás.** Néhány másodperc múlva az oldal azt írja, hogy *Kapcsolódva*, a fa pedig ott van a Home Assistantban a **Beállítások → Eszközök és szolgáltatások → MQTT** alatt. Ha mégsem, az oldal megmondja, miért.

## Mit találsz ott

Minden fa egy eszköz, ezekkel a részekkel:

| Rész | Mit csinál |
|---|---|
| A lámpa, amelynek a neve a fáé | Be- és kikapcsolás, fényerő, és az effektek: a programéi és a sajátjaid |
| Most látható | Amit a fa éppen mutat: az effekt, vagy *Kikapcsolva*. Az attribútumaiból az is kiderül, ki döntött így: egy kártyának szövegként (`chosen_by`: *Időzítés szerint*, *Csoportból*, *Kézzel választva*, *Másik program*, *Rövid időre*), az automatizmusoknak minden nyelven azonos szóval (`by`: `timetable`, `group`, `hand`, `program`, `moment`) |
| Kép | Kép az éppen futó effektről, ugyanaz, mint a kártyáján; ha a fa le van kapcsolva, egy sötét fa. Aminek nincs videója, például egy saját effektnek, amelyet még nem vettél fel, ahhoz egy egyszerű fényekkel világító fa látszik |
| Kedvenccsoport | Melyik kedvenccsoport effektjei váltják egymást, vagy *Nincs váltakozás*. Ha a fa le van kapcsolva, a csoport be is kapcsolja |
| Következő effekt | A csoport következő effektje. Ha egyik csoport sem váltakozik, nem történik semmi |
| Időzítés | Be- és kikapcsolja az időzítést. Szürke, amíg a fának nincs időzítése |
| Vissza az időzítéshez | Miután valaki kézzel választott valamit |
| Füzérek kapcsolata | Válaszol-e az összes füzér. A fa nem tűnik el attól, hogy egy füzér nem kap áramot: amit közben választasz, az látszik majd rajta, amikor visszatér |

- **Ugyanaz, mintha az oldalon választanál.** Az időzítés szempontjából kézi választásnak számít: a következő időpontig marad. Amit az oldalon módosítasz, az látszik a Home Assistantban, és fordítva.
- **Egy jelenet,** amelyben a lámpa ki van kapcsolva és egy csoport is szerepel, sötéten hagyja a fát, bármelyik érkezik előbb. Ha viszont a lámpa már eleve ki van kapcsolva, a Home Assistant csak a csoportot küldi el, és az bekapcsolja a fát. Ezért a csoportot hagyd ki az olyan jelenetből, amelyben a fa sötét.
- **Rövid időre, aztán vissza:** egy effektet vagy egy fényerőt néhány másodpercre is lehet kérni. Lásd lent a [csengőt](#példa-automatizmusok).
- **A villogó effektek** nincsenek a listában, amíg a villogó effektek le vannak tiltva, és automatizmus sem tudja elindítani őket.
- **Két azonos nevű effekt** közül a második számot kap: *Hóesés 2*. A program saját effektjeinek a neve nem változik.
- **A fényerő** itt sem lehet 5%-nál kisebb.
- **Az átnevezett és törölt** fák, csoportok és effektek néhány másodperc múlva a Home Assistantban is megváltoznak, illetve eltűnnek. A régi nevet használó automatizmusokat neked kell átírnod, a Home Assistant ezt nem teszi meg.
- **A részeket** a Home Assistantban is átnevezheted. Ha a program új változatában valamelyik jobb nevet kap, az entitásazonosítója nálad a régi marad, és az automatizmusaid tovább működnek.
- **A fa oldalára** az eszköz oldalán lévő **Visit** (megnyitás) gomb visz, ha a program a Home Assistant alkalmazásaként fut (2026.2 vagy újabb). Ezt csak utánzott Home Assistanttal próbáltuk ki.

## Példa automatizmusok

A Home Assistantban nyisd meg a **Beállítások → Automatizmusok és jelenetek → Automatizmus hozzáadása → Új automatizmus létrehozása** oldalt, a jobb felső menüben válaszd a **Szerkesztés YAML-ként** pontot, és illeszd be valamelyiket. A te fád nevei mások lehetnek: az eszköz oldalán látod őket, ha rákoppintasz egy részre, majd a fogaskerékre.

**Napnyugtakor bekapcsol, az éjszakai csoporttal:**

```yaml
alias: A fa napnyugtakor
triggers:
  - trigger: sun
    event: sunset
actions:
  - action: light.turn_on
    target:
      entity_id: light.karacsonyfa
    data:
      brightness_pct: 40
  - action: select.select_option
    target:
      entity_id: select.karacsonyfa_kedvenccsoport
    data:
      option: Jó éjszakát
```

**Éjfélkor kikapcsol:**

```yaml
alias: A fa éjfélkor
triggers:
  - trigger: time
    at: "00:00:00"
actions:
  - action: light.turn_off
    target:
      entity_id: light.karacsonyfa
```

**Amíg szól a zenelejátszó, zenére mozgó effekt megy, utána vissza az időzítéshez** (ha van [külön mikrofonos eszköz](music.hu.md), az effekt azt követi):

```yaml
alias: A fa és a zene
triggers:
  - trigger: state
    entity_id: media_player.nappali
    to: playing
    id: "on"
  - trigger: state
    entity_id: media_player.nappali
    from: playing
    for: "00:01:00"
    id: "off"
actions:
  - if: "{{ trigger.id == 'on' }}"
    then:
      - action: light.turn_on
        target:
          entity_id: light.karacsonyfa
        data:
          effect: Forduló fénysíkok
    else:
      - action: button.press
        target:
          entity_id: button.karacsonyfa_vissza_az_idoziteshez
```

**Ha csengetnek, 20 másodpercig buli, aztán vissza oda, ami előtte volt:**

```yaml
alias: A fa és a csengő
triggers:
  - trigger: state
    entity_id: binary_sensor.csengo
    to: "on"
actions:
  - action: light.turn_on
    target:
      entity_id: light.karacsonyfa
    data:
      effect: Jégdiszkó
      brightness_pct: 100
      flash: long
```

A `flash: long` 20 másodpercig tart, a `flash: short` 5-ig. Utána minden olyan, mint előtte volt: az effekt a színeivel együtt, akkor is, ha nem mentetted el őket, a fényerő, a váltakozó csoport, az időzítés, vagy a lekapcsolt fa. Ha valaki újra csenget, tovább tart; ha közben valaki másik effektet választ, az marad. Ha az időzítés szerint közben más következett, azzal folytatja. Az oldal kiírja, meddig tart, és egy gombbal előbb is véget vethetsz neki.

**Gépelés nélkül:** ugyanez tervrajzként (blueprint) is megvan. A **Beállítások → Automatizmusok és jelenetek → Tervrajzok** oldalon válaszd a tervrajz importálását, és add meg ezt a címet: `https://github.com/henkosch/magic-fairy-tree/blob/main/packaging/homeassistant/blueprints/automation/moment.yaml`. Ezután csak ki kell választanod, mi indítsa el, melyik fán, melyik effekt, milyen fényesen és mennyi időre.

Ha más hosszúságot szeretnél, legfeljebb egy órát, küldd el magad az üzenetet, a `flash` után a másodpercekkel. A téma elejét a fa oldala mutatja meg, a **Beállítások → Home Assistant → Más programok** résznél:

```yaml
actions:
  - action: mqtt.publish
    data:
      topic: magic-fairy-tree/0a1b2c3d/1/set
      payload: '{"effect": "Jégdiszkó", "brightness": 100, "flash": 60}'
```

**Film közben kevés fény, utána mint előtte:**

```yaml
alias: A fa film közben
triggers:
  - trigger: state
    entity_id: media_player.nappali
    to: playing
actions:
  - repeat:
      while:
        - condition: state
          entity_id: media_player.nappali
          state: playing
        - condition: state
          entity_id: light.karacsonyfa
          state: "on"
      sequence:
        - action: mqtt.publish
          data:
            topic: magic-fairy-tree/0a1b2c3d/1/set
            payload: '{"brightness": 10, "flash": 3600}'
        - wait_for_trigger:
            - trigger: state
              entity_id: media_player.nappali
              from: playing
              for: "00:02:00"
          timeout: "00:55:00"
  - action: mqtt.publish
    data:
      topic: magic-fairy-tree/0a1b2c3d/1/set
      payload: '{"flash": 0}'
```

Ez egy egyórás kérés: csak fényerő van benne, effekt nincs, és az automatizmus megismétli, amíg tart a film. A `"flash": 0` vet véget neki. Csak a fényerő változik; az effektek, a csoport és az időzítés megy tovább. Ha film közben új időpont kezdődik az időzítésben, a fa azt mutatja, ugyanolyan halványan, a film után pedig olyan fényesen, ahogy az az időpont kéri. Ha akkor sötétnek kell lennie, lekapcsol, és úgy is marad. A két percnél rövidebb szünet nem számít. Ha a Home Assistant film közben újraindul, a fa egy órán belül magától visszaáll.

**Értesítés, ha egy füzér tíz perce nem válaszol:**

```yaml
alias: Nem válaszol a fa egyik füzére
triggers:
  - trigger: state
    entity_id: binary_sensor.karacsonyfa_fuzerek_kapcsolata
    to: "off"
    for: "00:10:00"
actions:
  - action: persistent_notification.create
    data:
      title: Karácsonyfa
      message: Az egyik füzér nem válaszol. Kap áramot?
```

Ez a Home Assistant értesítései között jelenik meg. Ha a telefonodra kéred, a saját műveletét írd a helyére: `notify.mobile_app_`, utána a telefon neve.

A legjobb, ha csak az egyik dönti el, mikor világít a fa: vagy a program időzítése, vagy az automatizmusok.

## Titkosított kapcsolat

Csak akkor kell, ha valaki lehallgathatja a hálózatodat. A **További beállítások** között kapcsold be a **Titkosított kapcsolat (TLS)** lehetőséget. A port ilyenkor általában 8883, a brókernek pedig tanúsítvány kell.

A program csak olyan tanúsítványt fogad el, amely a megadott címre szól, és amelyet egy ismert hitelesítő igazol. Ha sajátot készítettél, tedd a hitelesítőd tanúsítványát az adatmappába `mqtt-ca.pem` néven, majd nyomd meg a **Mentés** vagy az **Újra próbálom** gombot. Dockerben:

    docker compose cp mqtt-ca.pem tree:/data/

Ha a program a Home Assistant alkalmazásaként fut, az adatmappa [ez](install.hu.md#frissítés-mentés-és-a-fájljaid).

## Home Assistant nélkül

Bármelyik MQTT-t ismerő program vezérelheti a fát, például a Node-RED, az openHAB vagy egy szkript. A témák (topicok) listája angolul: [contracts/mqtt.md](contracts/mqtt.md). Elég hozzá egy bróker, Home Assistant nem kell.

## Hibaelhárítás

| Mit látsz | Mit tegyél |
|---|---|
| Az oldal megírja, miért nincs kapcsolat | Javítsd ki, majd **Újra próbálom**. Ha nálad minden rendben, várj: a program tovább próbálkozik, legalább kétpercenként |
| *Kapcsolódva*, de a fa nincs a Home Assistantban | Hozzá van adva az MQTT-integráció, és ugyanahhoz a brókerhez kapcsolódik? Be van kapcsolva benne a felfedezés, a szokásos `homeassistant` előtaggal? |
| A fa ott van, de szürke | A program nem fut, vagy nincs kapcsolata. A fa oldala megmondja, melyik |
| Egy automatizmus nem indít el egy effektet | Pontosan úgy írtad a nevét, ahogy a listában áll, a választott nyelven? Nem villog az effekt, miközben a villogó effektek le vannak tiltva? A naplóban (Home Assistantban az alkalmazás oldalán, egyébként a `http://CÍM:8765/api/log` oldalon) van egy sor, amely így kezdődik: `mqtt:` |
| A fa a Home Assistantban maradt, pedig itt kikapcsoltad | Akkor éppen nem volt elérhető a bróker. Töröld az eszközt a Home Assistantban |

A **Kikapcsolás** kiveszi a fákat a Home Assistantból. Ha csak a programot állítod le, szürkén ott maradnak, amíg vissza nem tér.
