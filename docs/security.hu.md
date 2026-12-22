# Biztonságban otthon

[In English](security.md)

A program otthoni hálózatra készült. **Soha ne nyisd ki közvetlenül az internet felé** úgy, hogy a routeren megnyitsz hozzá egy portot: nem arra való, hogy mindennek ellenálljon, ami odakint bekopog. Ha máshonnan is el szeretnéd érni a fádat, használj VPN-t az otthonodba (WireGuard, Tailscale, vagy amit a routered tud).

## Jelszó nélkül

A hálózatodon bárki megnyithatja az oldalt, és átállíthatja a fényeket. A legtöbb fánál épp ez a jó benne. Más weboldalak viszont nem tehetik meg, akkor sem, ha közben nyitva vannak az otthoni böngésződben: a tőlük érkező kéréseket a program elutasítja, és azokat is, amelyek idegen néven szólítják meg.

## Jelszóval

    node tools/password.js

Ez kér egyet (legalább 8 karaktereset). Azonnal él, akkor is, ha a szerver közben fut. Innentől belépés nélkül senki nem lát és nem állíthat semmit. A böngészők egy évig belépve maradnak; ha új jelszót adsz meg, mindegyik kilép.

    node tools/password.js --remove

Ez leveszi a jelszót, és ez segít akkor is, ha elfelejtetted. Ha a beállításaid nem a `data/` mappában vannak, tedd hozzá, hogy `--data MAPPA`.

A program csak a jelszó lenyomatát őrzi meg. A böngészőtől idáig viszont úgy utazik, ahogy beírtad, mert az oldalnak nincs saját titkosítása. Ezért ne olyat adj meg, amit máshol is használsz. Ha titkosítást szeretnél, tegyél elé egy fordított proxyt.

## Fordított proxy mögött

A szerver IP-címre, pont nélküli névre (`raspberrypi`), csak otthon létező nevekre (`.local`, `.lan`, `.internal`, `.home.arpa`) és a gép saját nevére válaszol. Minden más nevet elutasít, mert egy weboldal a saját nevét is ráirányíthatná a fádra. Ha te adtál a fádnak ilyen nevet, írd be a `data/settings.json` fájlba; azonnal él:

```json
{ "names": ["tree.example.com"] }
```

A Caddynek ennyi elég is, ezzel a Caddyfile-ban:

    tree.example.com {
        reverse_proxy localhost:8765
    }

Proxy mögül minden látogató ugyanarról a címről érkezik, ezért ha valaki a jelszót próbálgatja, neked is várnod kell.
