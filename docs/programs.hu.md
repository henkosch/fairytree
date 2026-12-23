# Más fényprogramok

[In English](programs.md)

A LedFx, az xLights és más fényprogramok is vezérelhetik a fádat, bármilyen füzérrel, amelyhez van illesztőprogram. A LedFx zenéből csinál fényeket, az xLights pedig egy-egy dalhoz megrajzolt fényjátékot játszik le. Számukra a fa olyan vezérlőnek látszik, amely a WLED-hez hasonlóan érti a DDP protokollt.

**A valódi programokkal ezt még senki nem próbálta.** A teszteléshez a [DDP leírása](http://www.3waylabs.com/ddp/) alapján írtunk egy küldőt, az alábbi lépések pedig a két program dokumentációját és forráskódját követik. Ha nálad valami másképp néz ki, vagy ha működik, [írd meg nekünk](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

## Bekapcsolás

1. Nyisd meg a **Beállítások → Más fényprogramok** pontot, és kapcsold be a **Más programok is játszhatnak ezen a fán** kapcsolót. Alapból ki van kapcsolva.
2. Az oldal megmutatja, mit kell beírni a másik programba: az IP-címet, a portot és az **égők számát**. Ez a fa összes füzérének égőit jelenti együtt, két 200 égős füzérnél például 400-at.
3. Ha a másik program másik gépen fut, a fát vezérlő gép tűzfalának be kell engednie a 4048-as UDP-portot. Windowson elég, ha a Node.js a magánhálózatokon engedélyezve van.

Ezután az otthoni hálózat bármelyik eszköze jelszó nélkül vezérelheti a fa fényeit, mert a protokollban nincs jelszó. Erről bővebben: [Biztonság](security.hu.md#más-fényprogramok).

## LedFx: fények zenére

A nevek a LedFx 3-as változatából valók, a régebbiek oldala másképp néz ki.

1. A LedFxben nyisd meg a **Devices** oldalt, és nyomd meg az **Add a device** gombot.
2. A **Choose a type** részben válaszd a **DDP** típust. A LedFx magától nem találja meg a fát.
3. Írd be az **IP address** és a **Number of LEDs** mezőbe azt, amit a mi oldalunk mutat. A port maradjon 4048, a „destination ID” pedig 1, hacsak a mi oldalunk nem ír más portot.
4. Nyomd meg az **Add device** gombot, nyisd meg az új fényt, és válassz effektet. Elsőre olyat, amelyikhez nem kell hang, például a **Rainbow** nevűt.
5. Ha ez megjelenik a fán, az **Audio** oldalon válaszd ki, mit hallgasson a LedFx, aztán válassz egy zenére mozgó effektet.

## xLights: dalokhoz rajzolt fényjáték

1. Nyisd meg a **Controllers** fület, nyomd meg az **Add Ethernet** gombot, és jelöld ki az új sort.
2. A **Protocol** legyen **DDP**, az **IP Address** pedig az, amit a mi oldalunk mutat. A gyártót és a típust hagyd üresen.
3. Kapcsold ki a **Keep Channel Numbers** beállítást. Különben az xLights a többi vezérlőd után folytatja a számozást, és a fa sötét marad, vagy csak a közepétől világít.
4. A **Channels** értéke az égők számának háromszorosa legyen: 400 égőnél 1200. Ha az **Auto Size** be van kapcsolva, az xLights a vezérlőhöz kötött modellekből számolja ki.
5. Nyomd meg a **Save** gombot.
6. A **Layout** fülön készíts egy modellt annyi égővel, amennyi a fán van, RGB színsorrenddel, és kösd ehhez a vezérlőhöz.
7. Kapcsold be az **Output To Lights** gombot. A **Tools → Test** ablakban kipróbálhatod, megérkeznek-e a színek.

Az xLights mindig a 4048-as portra küld. Ha több fád van, csak az érhető el belőle, amelyiké ez a port. Minden fának saját portja van, ezeket az oldalon átírhatod.

## Milyen sorrendben vannak az égők?

Az 1-es az első füzér első égője, utána a vezeték mentén a füzér többi égője jön, aztán a második füzér és így tovább, ugyanabban a sorrendben, mint a **Fényfüzérek beállítása** oldalon. A másik program nem tudja, hol vannak az égők a fán, egyetlen hosszú sort lát.

## Kié a fa?

- Amíg képek érkeznek, azok látszanak a saját effekted helyett. Közben a háttérben minden megy tovább: az időzítés és a váltakozó csoport is. Az utolsó kép után három másodperccel fokozatosan visszatér az effekted.
- Egyszerre egy program vezérelheti a fát, az, amelyik előbb kezdte.
- Ha valaki az oldalon effektet választ, az kerül a fára. A másik program csak akkor folytathatja, ha néhány másodpercre leáll, vagy ha a **Beállítások → Más fényprogramok** oldalon megnyomod a **Most mehet a fára** gombot.
- A kikapcsolt fények kikapcsolva maradnak, akár te kapcsoltad ki őket, akár az időzítés.
- Az oldalon beállított fényerő ezekre a képekre is érvényes.
- Ha letiltottad a villogást, a program az érkező képeket is figyeli: mielőtt egy másodpercen belül harmadszor is felvillanna a fa, vagy hirtelen az egész kivilágosodna, visszatér a saját effekted. A zenéhez készült effektek közül sok villog.
- Az oldalon a 3D-s kép továbbra is a saját effektedet mutatja. Kiírja, hogy másik program vezérli a fát, és azt is, milyen címről, de a képeit nem tudja megjeleníteni.

## Ha nem történik semmi

A **Beállítások → Más fényprogramok** oldalon látszik, mi érkezik éppen.

| Ezt írja | Mit tegyél? |
|---|---|
| Most nem érkezik semmi | Ellenőrizd a másik programban a címet és a portot, azt, hogy egyáltalán játszik-e valamit, és a tűzfalat. |
| Kevesebb vagy több égőnek küld színt, mint amennyi a fán van | Írd be az oldalon látható égőszámot. |
| Kihagyja a fa elejét | Az xLightsban kapcsold ki a **Keep Channel Numbers** beállítást. |
| Ezt a portot már egy másik program használja | Egy gépen két program nem figyelhet ugyanazon a porton. Adj meg másikat itt és a fényprogramban is. |

A zene kicsit megelőzi a fényeket? Egy kép a megérkezése után 10–20, ritkán 40 ezredmásodperccel indul el a füzér felé, de ehhez a wifi és maga a füzér is hozzáad valamennyit. Sok zenelejátszóban a hang kicsit késleltethető.
