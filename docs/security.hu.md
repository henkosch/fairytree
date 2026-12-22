# Biztonságban otthon

[In English](security.md)

A program otthoni hálózatra készült. **Soha ne nyisd meg közvetlenül az internet felé**, a routeren nyitott porttal: nincs felkészítve mindarra, ami ott kopogtat. Ha kívülről is el akarod érni a fádat, lépj be VPN-nel az otthoni hálózatodra (WireGuard, Tailscale, vagy ami a routeredben van).

**Dockerben** az itteni parancsok a konténeren belül futnak, abból a mappából kiadva, ahol a `compose.yml` van:

    docker compose exec tree node tools/password.js
    docker compose exec tree node tools/password.js --remove

## Jelszó nélkül

A hálózatodon bárki megnyithatja az oldalt, és átállíthatja a fényeket. A legtöbb fánál épp ez a jó benne. Más weboldalak viszont nem, akkor sem, ha otthon épp nyitva vannak egy böngészőben: a program elutasítja az oldalaikról jövő kéréseket, és azokat is, amelyek nem a te neveden szólítják meg.

Ez azt is jelenti, hogy a wifidről bárki beállíthatja az első jelszót, és kizárhat téged. A fát vezérlő gépen, a program mappájában gyorsan visszacsinálhatod:

    node tools/password.js --remove

Ha ilyen vendégeid vannak, inkább állíts be te egyet előbb.

## Jelszóval

    node tools/password.js

Ez kér egy jelszót (legalább 8 karaktert). Azonnal érvényes, akkor is, ha közben fut a szerver. Innentől belépés nélkül senki nem lát és nem állít át semmit. Minden böngésző egy évig marad belépve; új jelszó megadásakor mindegyiknek újra be kell lépnie.

    node tools/password.js --remove

Ez megszünteti a jelszót, így akkor is ezzel jutsz be, ha elfelejtetted. Ha a beállításaid nem a `data/` mappában vannak, tedd hozzá: `--data MAPPA`. A parancs kiírja, melyik mappát használja.

Ha a `settings.json` és a másolata is megsérül, az oldal zárva marad, és ezt ki is írja, mert nem lehet tudni, volt-e jelszó. Ugyanez a két parancs megjavítja. A fények közben mennek tovább.

A jelszónak csak a lenyomatát tárolja a program. A böngészőtől idáig viszont úgy utazik, ahogy beírtad, mert az oldalnak nincs saját titkosítása: ne olyat adj meg, amit máshol is használsz. Ha titkosítást szeretnél, tegyél elé egy fordított proxyt.

## Fordított proxy mögött

A fordított proxytól az oldal saját nevet és titkosítást kap. A szerver IP-címen, pont nélküli néven (`raspberrypi`), csak otthon létező néven (`.local`, `.lan`, `.internal`, `.home.arpa`) és a gép saját nevén válaszol. Minden más nevet elutasít, mert egy weboldal a saját nevét is ráirányíthatná a fádra. Ezért add meg neki a tiédet.

- **Docker nélkül:** vedd fel a `names` sort a `data/settings.json` fájlba, a már ott lévők mellé. Ha nincs ilyen fájl, hozz létre egyet, amiben csak ez van. Azonnal érvényes.

  ```json
  { "names": ["fa.example.com"] }
  ```

- **Dockerben:** abban a mappában, ahol a `compose.yml` van, írd ezt a sort egy `.env` nevű fájlba, aztán add ki a `docker compose up -d` parancsot:

      TREE_NAMES=fa.example.com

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
