# Saját effektek

[In English](effects.md)

Négyféleképpen készíthetsz saját effektet. Az első háromhoz elég a böngésző, és az [online demóban](https://fairytree.app/play/) is kipróbálhatók.

| Módszer | Mire jó? | Kell hozzá programozni? |
|---|---|---|
| [Meglévő effekt átállítása](#1-meglévő-effekt-átállítása) | Más színek, más tempó | Nem |
| [Effektműhely](#2-effektműhely) | Új effekt kész építőelemekből | Nem |
| [Effektíró](#3-effektíró) | Bármi, saját JavaScript-kóddal | Igen |
| [Mesterséges intelligencia](#4-effekt-mesterséges-intelligenciával) | Bármi, szöveges leírás alapján | Nem |

## 1. Meglévő effekt átállítása

Válassz ki egy effektet, és nyisd meg a **Színek és tempó** panelt. A módosítás azonnal látszik. A **Mentés másként…** lehetőséggel új néven elmenthető, saját kártyával. Az eredeti effekt nem változik.

## 2. Effektműhely

A **Saját → Rétegekből** ponttal megnyíló Effektműhelyben fényrétegekből állítható össze az effekt. Például: alulra sötétkék háttér, fölé hóesés, legfelülre egy körbejáró arany fény. Minden rétegnek saját színe, sebessége és mérete van, a sorrend húzással módosítható.

- A **Lepj meg!** gomb véletlenszerű effektet állít össze, amelyet tovább alakíthatsz.
- Két-négy réteg általában elég: egy sötét háttér, egy mozgó réteg és kevés csillogás.
- A **Hullámok** és az **Ütem** maszkként is használható. Ilyenkor az alattuk lévő réteg csak ott látszik, ahol ők világítanak.
- Az elkészült effekt linkként és fájlként is továbbadható. Ezek csak beállításokat tartalmaznak, programkódot nem, ezért ismeretlentől is biztonságosan megnyithatók.

## 3. Effektíró

A **Saját → Kóddal** ponttal megnyíló Effektíró JavaScript-szerkesztő, amelyben a kód eredménye azonnal látszik a 3D-s fán. Egy effekt egyetlen függvény: megkapja az eltelt időt, és visszaadja minden égő színét. Előzetes tapasztalat nem kell hozzá.

- **Bevezető:** kilenc rövid lépés egyetlen színtől a kész effektig. Mindegyikhez tartozik egy kis feladat; a zöld pipa magától megjelenik, amikor a fa azt mutatja, amit a feladat kér.
- **Segítség írás közben:** ha a kurzor vagy az egér egy szón áll, a szerkesztő kiírja, mit jelent. Függvényeket ajánl fel a paramétereikkel együtt, a színek előtti kis négyzet pedig megnyitja a színválasztót.
- **Példák:** tizenegy kisebb effekt, és az összes beépített effekt forráskódja, amelyet átírhatsz.
- **Függvények:** a használható segédfüggvények listája; koppintásra bekerülnek a kódba.
- **Zenére:** a saját effekted is mozoghat arra, amit egy mikrofon hall. Az **Ütésenként egy lámpa** című példa megmutatja, hogyan.
- **Hibák:** a szerkesztő kiírja a hibát és a sorát, közben a fán az utolsó működő változat látszik.
- **Próba a valódi fán:** a cím alatti kapcsolóval a saját fádon is látszik minden, amit itt megnyitsz vagy átírsz, a bevezető lépései is. Egy változtatás egy-két másodperc múlva ér oda. A próba véget ér, ha kilépsz a szerkesztőből, kikapcsolod, vagy ha valaki másik effektet választ vagy lekapcsolja a fényeket; a fa ilyenkor visszatér ahhoz, ami egyébként menne rajta. Másik böngészőlap mellett is megy tovább, de ha a böngésző vagy a telefon elalszik, vagy két óráig nem változtatsz semmin, véget ér.
- **Ellenőrzés:** megméri, hogy az effekt villog-e, elég kontrasztos és elég gyors-e, és javaslatot ad.

Képlettel leírt effektekhez válaszd a **Mintafák** között a **Tökéletes spirál** elrendezést: itt minden kör azonos magasságú, és az égők egyenlő távolságra vannak egymástól.

A kész effekt a böngészőben elmenthető, linkben elküldhető és fájlként letölthető. A valódi fára saját kártyával a fájl [bemásolása](#hová-kerül-a-fájl) után kerül.

Más valaki kódja soha nem indul el magától: előbb megjelenik a szerkesztőben, és csak a **Futtatás** gombra indul el, a böngésző elkülönített környezetében.

## 4. Effekt mesterséges intelligenciával

Olyan MI-asszisztens kell hozzá, amely kezelni tudja a géped fájljait, például Claude Code, Codex, Gemini CLI vagy Cursor. Nyisd meg benne a program mappáját, és írd le, milyen effektet szeretnél:

> Olvasd el ezt: https://github.com/henkosch/fairytree/blob/main/AGENTS.md, és készíts egy effektet, amelyen egy gőzmozdony kanyarog fel a fára, és a csúcson meggyújtja a csillagot.

A hivatkozott útmutató kifejezetten az MI-k számára készült: leírja az effektek felépítését, a valódi fán szerzett tapasztalatokat, és azt is, hogyan ellenőrizheti az MI a saját munkáját.

- A látványt írd le, ne a technikai megoldást: mi látszik, mi történik, milyen a hangulata.
- Az eredményt a fán megnézve pontosíts: „legyen nagyobb a mozdony”, „kevesebb kék”, „gyakrabban füstöljön”.
- Olyan MI is használható, amely nem fér hozzá a fájljaidhoz. Add meg neki a linket, és a válaszban kapott kódot másold be az **Effektíróba**, vagy mentsd el fájlként.

### Hová kerül a fájl?

A program mappáján belül a `data/effects` mappába. Ha nem létezik, hozd létre. Az effekt néhány másodpercen belül megjelenik a kártyák között, és ugyanúgy használható, mint a többi. Eltávolításhoz töröld a fájlt.

Home Assistantban ez az [alkalmazás saját mappájában](install.hu.md#frissítés-mentés-és-a-fájljaid) lévő `effects` mappa.

Docker használatakor tedd a fájlt egy `effects` nevű mappába a `compose.yml` mellé, majd add ki ezt a parancsot:

    docker compose cp effects tree:/data/

Törlés: `docker compose exec tree rm /data/effects/NEV.js`.

Ha a fájl hibás, az oldal kiírja a hibát és a sor számát, a fán pedig a korábbi effekt megy tovább. A hibaüzenetet az MI-nek is bemásolhatod.

### Idegen effektfájl futtatása

**A `data/effects` mappába csak megbízható forrásból származó fájlt tegyél**, és előtte olvasd el, vagy nézesd át egy MI-vel. Az ilyen fájl program. Elzárva fut: képeket rajzolhat, de nem fér hozzá a fájljaidhoz, más programokhoz és a hálózatodhoz; ez utóbbit a Node 25-ös vagy újabb változata zárja el igazán ([hogyan](security.hu.md#mások-által-írt-effektek)). Tökéletes zár viszont nincs, ezért az oldalon keresztül nem lehet ilyet feltölteni: csak te teheted oda. Az Effektműhelyből származó linkekre és fájlokra ez nem vonatkozik.

## Effekt közzététele

Ha szeretnéd, hogy az effekted bekerüljön a beépítettek közé, nyiss egy [pull requestet](https://github.com/henkosch/fairytree/pulls), vagy [küldd be egy issue-ban](https://github.com/henkosch/fairytree/issues/new/choose).
