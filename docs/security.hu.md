# Biztonság

[In English](security.md)

A program otthoni hálózatra készült. **Soha ne nyisd meg közvetlenül az internet felé**, a routeren nyitott porttal: nem az interneten várható támadásokra készült. Ha kívülről is el szeretnéd érni a fát, csatlakozz VPN-nel az otthoni hálózatodhoz (WireGuard, Tailscale, vagy ami a routeredben van).

**Dockerben** az itteni parancsok a konténeren belül futnak, abból a mappából kiadva, ahol a `compose.yml` van:

    docker compose exec tree node tools/password.js
    docker compose exec tree node tools/password.js --remove

## Jelszó nélkül

A hálózatodon bárki megnyithatja az oldalt, és átállíthatja a fényeket. Más weboldalak viszont nem férnek hozzá, akkor sem, ha közben nyitva vannak a böngésződben: a program elutasítja az onnan érkező kéréseket, és azokat is, amelyek ismeretlen gépnévre hivatkoznak.

Jelszó nélkül a hálózaton bárki beállíthatja az elsőt is, és ezzel kizárhat téged. Ez a fát vezérlő gépen, a program mappájában kiadott paranccsal vonható vissza:

    node tools/password.js --remove

Ha ettől tartasz, állíts be előre egy jelszót.

Aki átállíthatja a fényeket, az Effektíróból kódot is kipróbálhat a fán. A kód az ő böngészőjében fut, elzárt környezetben, ahonnan semmihez nem fér hozzá. A fát vezérlő gépre csak színek érkeznek, program soha, és a gép ezeket sem őrzi meg.

## Más fényprogramok

A **Beállítások → Más fényprogramok** kapcsolóval az xLights, a LedFx és más programok is vezérelhetik a fát. Ez fánként külön kapcsolható, és alapból ki van kapcsolva. Tudni kell róla, hogy ezek a programok a DDP protokollt használják, amelyben nincs jelszó, és az sem derül ki belőle, ki küldi az adatot. Amíg be van kapcsolva, **a hálózatod bármelyik eszköze vezérelheti a fa fényeit, akkor is, ha az oldalnak van jelszava.** Másra nem használható: a program csak színeket fogad, semmit nem őriz meg, és semmire nem válaszol.

- A program csak otthoni címekről fogad képeket (`10.…`, `172.16.…` és `172.31.…` között, `192.168.…`, `169.254.…`, valamint maga a gép). Ha a routeren megnyitod a portot, ez nem véd meg, mert némelyik router eltakarja, honnan jött az adat. Ezért ne nyisd meg.
- Ha sokkal több adat érkezik, mint amennyit egy fényprogram küldeni szokott, a program néhány másodpercig semmit sem fogad.
- Ha letiltottad a villogást, az ezekre a képekre is érvényes.

## Külön mikrofonos eszköz

A **Beállítások → Zene → Külön mikrofonos eszköz** oldalon választható ki, melyik [mikrofonos eszközt](music.hu.md) kövessék a zenére mozgó effektek. A program addig figyeli ezeket az eszközöket, amíg ilyen effekt megy, vagy amíg valakinél nyitva van ez az oldal, hogy a sávok mutassák, mit hallanak. Ahogy fent, itt sincs jelszó a protokollban: ilyenkor a hálózatod bármelyik eszköze mozgathat egy ilyen effektet, mintha zene szólna. Másra nem használható.

- Hang nem érkezik, és semmi sem marad meg: csak az, hogy 16 hangmagasság-sáv milyen erős.
- A program csak otthoni címeket hall meg, a túl sok adatot nem fogadja, semmire nem válaszol, és ami nem villoghat, az nem villog.

## Mások által írt effektek

Az Effektműhelyben készült effekt csak beállításokból áll. A kóddal írt effekt viszont program, és két helyen futhat:

- **A böngészőben**, az Effektíróban. Elzárt környezetben fut, ahonnan sem az oldalhoz, sem a hálózathoz nem fér hozzá, és a linkben kapott kód csak a **Futtatás** gombra indul el.
- **A fát vezérlő gépen**, a `data/effects` mappában lévő fájlként. Ide kétféleképpen kerülhet: beteszi valaki, aki hozzáfér a mappához, vagy valaki az oldalon visszatölt egy [fájlt az összes beállítással](#fájl-az-összes-beállítással).

A `data/effects` mappában lévő fájl külön folyamatban fut, amely képeket rajzolhat, mást nem. A memóriája és az ideje korlátozott, és a program csak színeket vesz át tőle. Ha lefagy, a fán valami más megy tovább.

- **Fájlok és más programok:** két fal van előttük. Az effekt odabent semmit sem talál, amivel elérhetné őket, és a Node az egész folyamatnak megtiltja a használatukat.
- **A hálózat:** a Node 25-ös vagy újabb változatával ugyanez a két fal védi. A 22-es és a 24-es nem tudja megtiltani, ezért ott csak az első fal van meg: ha egy effekt azon átjutna, elérhetné a hálózatodat. A `node --version` parancs kiírja, melyik változat van a gépeden.

**Ez erős zár, de nem garancia.** Arra épül, amit a Node nyújt, és a Node fejlesztői maguk írják, hogy ez nem állítja meg azt, aki ismeri a Node valamelyik hibáját, és ki akar jutni. A szabály ezért marad: csak olyat telepíts, amiben megbízol, és előtte olvasd el. Tartsd frissen a Node-ot. Dockerben a fájlok körül van még egy fal, a hálózat körül nincs, mert a fényeket ott kell megtalálni.

## Fájl az összes beállítással

A **Beállítások → Mentés és visszatöltés** pontban minden beállítás egy fájlba menthető, és onnan visszatölthető.

- **Mi van benne:** a fények címe és azonosítója, a fáid neve, az időzítésed. Ez másra nem tartozik, ezért a fájlt tartsd meg magadnak. Az oldal jelszava nincs benne, és a Home Assistant-kapcsolatról sem tartalmaz semmit.
- A füzérek címe csak az otthoni hálózaté lehet, ahogy a beállításnál is. Így sem egy fájl, sem egy oldal nem érheti el, hogy a program az internetre küldjön valamit.
- **Csak olyan fájlt tölts vissza, amelyet te készítettél.** A program ellenőrzi a fájlt, mielőtt bármit módosítana, és a fájl más mappához nem fér hozzá. Illesztőprogram soha nem jöhet be így, mert az zár nélkül fut. A kóddal írt effektek viszont igen, és rájuk itt is érvényes, amit az előző rész ír.
- **Ha az oldalnak nincs jelszava**, a hálózatodon bárki menthet és visszatölthet ilyen fájlt, és így kóddal írt effektet is feltehet a fát vezérlő gépre. Ha ez sok, állíts be jelszót. A böngésződben megnyitott más weboldalak ezt nem tehetik meg.
- A legutóbbi visszatöltés előtti beállítások az adatmappa `before_restore.json` fájljában vannak.

## Jelszóval

Az oldalon a **Beállítások → Jelszó** pontban állítható be (legalább 8 karakter), vagy a fát futtató gépen ezzel a paranccsal:

    node tools/password.js

Azonnal érvényes, akkor is, ha közben fut a szerver. Innentől belépés nélkül senki nem lát és nem állít át semmit. Minden böngésző egy évig marad belépve; új jelszó megadásakor mindegyiknek újra be kell lépnie. A **Kijelentkezés** csak arra az egy böngészőre érvényes: ha elveszett egy eszközöd, adj meg új jelszót.

    node tools/password.js --remove

Ez megszünteti a jelszót, így akkor is ezzel jutsz be, ha elfelejtetted. Ha a beállításaid nem a `data/` mappában vannak, tedd hozzá: `--data MAPPA`. A parancs kiírja, melyik mappát használja.

Ha a `settings.json` és a másolata is megsérül, az oldal zárva marad, és ezt ki is írja, mert nem lehet tudni, volt-e jelszó. Ugyanez a két parancs megjavítja. A fények közben mennek tovább.

A program a jelszónak csak a lenyomatát tárolja. Az oldal viszont önmagában nem titkosít, ezért a jelszó olvasható formában halad át a hálózaton: ne olyat adj meg, amelyet máshol is használsz. Titkosítás fordított proxyval érhető el.

## A Home Assistant alkalmazásaként

Ha a program a Home Assistant alkalmazásaként fut, az oldalt ott nyithatja meg minden belépett felhasználó, akár rendszergazda, akár nem, és más nem éri el. Az alkalmazás a gép saját hálózatát használja, mert meg kell találnia a füzéreket, így az ugyanígy futó többi alkalmazás is megszólíthatná. Ezek csak annyit tudhatnak meg, hogy fut a program, minden mást elutasít. Ezen az úton a program saját jelszavát sem kéri. Ha az alkalmazás *Az oldal Home Assistant nélkül is* beállítása be van kapcsolva, a 8765-ös portot a hálózatodon bárki használhatja, és arra is érvényes, amit ez az oldal erről ír. Ezért a **Beállítások → Jelszó** pontban állíts be jelszót. A Home Assistantban az oldal ettől még jelszó nélkül megnyílik: ott bármikor módosíthatod vagy törölheted. Az ezen az oldalon lévő parancsok az alkalmazásban nem használhatók, és nincs is rájuk szükség.

## Home Assistant és MQTT

A kapcsolat ki van kapcsolva, amíg be nem kapcsolod, és utána is csak a megadott címre megy.

- **Aki írhat a brókeredre, az vezérelheti a fát,** akkor is, ha az oldalt jelszó védi. De csak azt választhatja meg, mi menjen: beállításokhoz, fájlokhoz nem fér hozzá, és saját effektet sem tud felvenni.
- **A bróker jelszavát** eredeti formájában kell tárolni, az adatmappa `mqtt.json` fájljában és annak másolatában (`mqtt.json.bak`). Az oldal soha nem mutatja meg, és a naplóba sem kerül be. Ha valaki más címet, portot vagy titkosítást ad meg, a jelszót is újra be kell írnia, így senki sem küldetheti el magának. Ennek ellenére adj a fának [saját felhasználót](home-assistant.hu.md#beállítás).
- **Titkosítás nélkül** a jelszó olvashatóan megy át a hálózatodon. TLS-sel csak olyan bróker kapja meg, amelynek a tanúsítványa megbízható.
- Ha az oldalnak nincs jelszava, a hálózatodon bárki be- és kikapcsolhatja ezt a kapcsolatot, ahogy minden mást is.

## Fordított proxy mögött

A fordított proxytól az oldal saját nevet és titkosítást kap. A szerver IP-címen, pont nélküli néven (`raspberrypi`), csak otthon létező néven (`.local`, `.lan`, `.internal`, `.home.arpa`) és a gép saját nevén válaszol. Minden más nevet elutasít, mert egy weboldal a saját nevét is ráirányíthatná a fádra. Ezért add meg neki a tiédet.

- **Docker nélkül:** vedd fel a `names` sort a `data/settings.json` fájlba, a már ott lévők mellé. Ha nincs ilyen fájl, hozz létre egyet, amiben csak ez van. Azonnal érvényes.

  ```json
  { "names": ["fa.example.com"] }
  ```

- **Dockerben:** abban a mappában, ahol a `compose.yml` van, írd ezt a sort egy `.env` nevű fájlba, aztán add ki a `docker compose up -d` parancsot:

      TREE_NAMES=fa.example.com

Az ilyen név a http és a https szokásos portján érvényes. Ha az oldal más porton nyílik meg, vagy ezen a néven csak https-en, írd be helyette a teljes címet: `https://fa.example.com:8443`. Többet vesszővel válassz el, a `names` sorban pedig sorold fel őket. Így egy másik program ugyanezen a néven futó oldala semmit sem tud megváltoztatni.

**A proxy ugyanezen a gépen fut, Docker nélkül.** Caddyhez ez kell a Caddyfile-ba:

    fa.example.com {
        reverse_proxy localhost:8765
    }

**A proxy saját konténerben fut.** Ott a `localhost` a proxy konténere, nem a gép, ezért a fának más a neve. Készíts a proxynak egy mappát ezzel a két fájllal, és ott indítsd el a `docker compose up -d` paranccsal. Az első a `compose.yml`:

```yaml
services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    # Ez a név magát a gépet jelenti, ahol a fa programja fut.
    extra_hosts: ["host.docker.internal:host-gateway"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy:/data
volumes:
  caddy:
```

a második pedig a `Caddyfile`:

```caddy
fa.example.com {
    tls internal
    reverse_proxy host.docker.internal:8765
}
```

A `tls internal` saját tanúsítványt készít egy olyan névhez, ami csak otthon létezik; a böngészők erre egyszer figyelmeztetnek. Hagyd ki ezt a sort, ha a nevet az interneten is ismerik, és a Caddy valódi tanúsítványt tud kérni hozzá.

A proxy jelezze, hogy a böngésző https-en kérdezett (`X-Forwarded-Proto`; a Caddy ezt magától megteszi). Így annak a sütije sem utazik soha titkosítás nélkül, aki belépett.

A névnek a proxyt futtató gépre kell mutatnia: ezt a routeredben vagy a saját névszervereden állíthatod be. Proxy mögött minden látogató egy címről érkezik, ezért ha valaki jelszavakat próbálgat, neked is várnod kell.
