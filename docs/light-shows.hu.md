# Fényműsorok

[English version](light-shows.md)

A fényműsort egy zenére írják: minden jelenetnek megvan a maga pillanata a zenében. A fa harmincad másodpercre pontosan, mindig ugyanúgy játssza le, a zene pedig telefonokon, tableteken és számítógépeken szól, egyszerre akárhányon.

**Mennyire van kipróbálva?** Szimulált fényfüzérekkel, és egyetlen számítógépen megnyitott oldalakkal. Valódi telefonokkal, vezeték nélküli hangszórókkal és valódi szobában még senki sem próbálta. Ha kipróbálod, kérjük, [írd meg, hogy ment](https://github.com/henkosch/fairytree/issues/new/choose).

## Ami kell hozzá

Műsoronként egy mappa, az [adatmappa](install.hu.md#frissítés-mentés-és-a-fájljaid) `shows` nevű mappájában. A mappa neve a műsoré, és ez van benne:

- a `show.json`, egy kis szövegfájl arról, hogy mikortól melyik effekt látszik,
- a zene, lehetőleg mp3-ban,
- és ha szeretnéd, saját filmek.

Szerkesztő még nincs hozzá az oldalon. A fájl elég egyszerű ahhoz, hogy egy MI megírja: add oda neki [a formátum leírását](contracts/light-shows.md), [az effektek listáját](contracts/effects-list.md) (mindkettő angolul van) és a zene fontos pillanatait, és mondd el, mit szeretnél látni. Nézd meg, mondd meg, mi legyen másképp, és próbálja újra. Ha a program saját mappája is megvan a gépeden, az MI ott maga is ellenőrizheti a munkáját, és képen meg is nézheti.

**Saját filmek.** Egy jelenet effekt helyett filmet is mutathat: olyan képeket, amelyeket te rajzoltál, vagy egy program, akár egy MI készített. A film úgy tekeredik a fa köré, mint egy oszlop köré csavart papír, és a közepe a szoba felé néz. Elég egy kis méretű, 64 x 96 képpontos film, nagy és egyszerű formákkal. Közönséges videó is jó, de pár száz fényen nem sok ismerhető fel belőle. A filmekhez és a zenére mozgó effektekhez a fát vezérlő számítógépre kell az [ffmpeg](install.hu.md). [Amit még tudni érdemes](contracts/light-shows.md#a-film-of-your-own) (angolul)

Csak olyan zenét használj, amelyet szabad. A saját nappalidban ez senkire sem tartozik, de az interneten egy róla készült videó már igen.

## Lejátszás

A **Saját effektjeim → Egy zenére írva** oldal sorolja fel az összes műsort, mindegyiket az egész műsor képével: balról jobbra telik az idő, lentről felfelé látszik a fa. Első alkalommal ennek el kell készülnie a te fádhoz, és ez egy-két percig is eltarthat. Ha módosítod a műsort, vagy újra beméred a fát, megint elkészül. Ha hiba van a fájlban, a lista megmutatja, hol.

A kép melletti gomb indítja és szünetelteti a műsort. Lejátszás közben egy fehér vonal halad végig a képen. Húzd odébb, vagy érintsd meg a képet bárhol, és a fa rögtön azt a pillanatot mutatja, ahol éppen jársz. A zene közben elnémul; amikor elengeded a vonalat, a fa is, a zene is onnan folytatja, minden készüléken.

Ugyanezt olyan műsorral is megteheted, amelyik éppen nem megy: a fa azt a pillanatot mutatja, ahol a vonalat hagytad, és vár. A lejátszás gombbal onnan folytatódik, a **Leállítás** gombbal visszakapod, ami előtte ment. Ha egyiket sem nyomod meg, tíz perc múlva magától visszajön.

A műsor elfedi, ami éppen megy, utána pedig a fa azt folytatja. Ha közben bármi mást választasz, a műsor véget ér. Ha egy csoport effektjei váltják egymást, a váltakozás addig vár.

A futó effekt neve melletti **‹** és **›** a fényműsorokat is ismeri: a **‹** ahhoz visz vissza, ami a műsor előtt ment. Ha ezekkel lépsz vissza egy műsorhoz, az ott várakozik a fán, ahol abbahagytad, így nem szólal meg váratlanul a zene; a képe melletti gombbal indíthatod el.

Ha letiltottad a villogó effekteket, a villogó műsor nem indul el, és az oldal megírja, hányadik másodpercben villogna.

## A zene

Minden készüléken, amelyiken szólnia kell, nyisd meg ugyanezt az oldalt, és nyomd meg az **Itt is szóljon a zene** gombot. Ezután bárhonnan indítod a műsort, mindenhol egyszerre kezdődik. Amelyik később csatlakozik, a megfelelő helyen lép be.

- Hagyd nyitva az oldalt, és bekapcsolva a képernyőt. Az elsötétülő telefon elhallgat, és egyszerű http-n az oldal nem tudja ébren tartani.
- A Bluetooth-hangszórót a szokásos módon kell a telefonhoz vagy a számítógéphez csatlakoztatni.

## Ha a hangszórók nem egyszerre szólnak

A vezetékes hangszórók maguktól egyszerre szólnak. A vezeték nélküliek gyakran késnek, és ilyenkor visszhangot hallasz. Az oldalon minden készüléknek két csúszkája van, és egy helyről mindet beállíthatod:

- **Késés:** ennyivel korábban kezd a készülék. Addig mozgasd, amíg a visszhang el nem tűnik.
- **Hangerő:** hogy egyik se nyomja el a többit.

Mindkettőt maga a készülék jegyzi meg.

**Az oldal be is tudja mérni mindkettőt.** Tegyél egy telefont oda, ahol hallgatni szoktátok, állítsd a készülékeket a szokásos hangerőre, és azon a telefonon nyomd meg a **Késés és hangerő bemérése** gombot. A készülékek egymás után csippannak, a telefon pedig figyel. A leggyorsabb számít pontosnak, ezért legalább az egyik a saját vagy vezetékes hangszóróján szóljon. A mikrofonhoz https-sel kell megnyitni az oldalt, ahogy a [zenére mozgó effektekhez](guide.hu.md#zenére-mozgó-effektek) is; enélkül a csúszkák maradnak.

Ha mindegyik egyformán késik, nincs visszhang, de a zene lemarad a fényektől: ilyenkor mindnek kézzel add meg ugyanazt a késést.
