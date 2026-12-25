# A fa felmérése telefonnal

[In English](scanning.md)

Az effektek az égők térbeli helyéből számolnak. Felmérés nélkül a program becsült elrendezéssel dolgozik, ezért a mozgások és a formák a valódi fán csak nagyjából pontosak. A felmérés után a gyűrűk, a fénysíkok és az üstökösök pontosan követik a fát.

A felmérés nagyjából tíz perc. Kell hozzá egy telefon a videókhoz, és az [ffmpeg](https://ffmpeg.org) nevű program azon a gépen, amelyik a fát vezérli. A videók feldolgozása ezen a gépen történik, mesterséges intelligencia nélkül; a program a beolvasás után törli őket.

A módszer körbetekert füzérrel működik, fel-le lógatottal nem. Legalább 15 égő szükséges; ennél kevesebbnél a menetek kézzel jelölhetők meg.

A Home Assistantba telepített változatban és a Docker-változatban az ffmpeg már benne van. Ha hiányzik, az oldal szól. Így telepítheted: Windowson `winget install ffmpeg`, Macen `brew install ffmpeg`, Raspberry Pi-n és más Linuxon `sudo apt install ffmpeg`.

## Lépésről lépésre

1. Nyisd meg a fa oldalát a telefonodon, és válaszd a **Beállítások → A fa felmérése** pontot.
2. Kapcsold le a szobában a lámpákat. Minél sötétebb van, annál jobb.
3. **Villogás indítása.** Most minden égő a saját sorszámát villogja.
4. Vedd fel a fát három-négy helyről, mindenhonnan nagyjából 20 másodpercig. Először szemből, aztán balról és jobbról.

   ![A telefon a fával szemben, aztán tőle balra, aztán jobbra](../frontend/panels/scan/where.svg)

5. **Videók hozzáadása.** Feltöltheted őket egyenként vagy egyszerre. Ha közben a telefon lezárja a képernyőjét, a feltöltés a feloldás után folytatódik.
6. Már az első videó után megjelenik egy térkép, és minden újabbtól pontosabb lesz. Az oldal megmondja, honnan filmezz legközelebb, és azt is, amikor már elég.
7. Nézd körbe a térképet a 3D-s fán. A zöld égők két vagy több irányból látszottak, ezek pontosan ott vannak, ahol mutatja. A narancssárgák csak egy irányból látszottak, a pirosak sehonnan: ezek helyét a program a szomszédos égőkből becsülte.
8. **Alkalmazás a fán.** A korábbi térkép a **Vissza a korábbi térképhez** gombbal állítható vissza.

## Hogyan filmezz jól

![Három telefon: a fa lelóg a képről, pont jó, és túl kicsi](pictures/scan-frame.svg)

- Az egész fa látsszon, minél nagyobban. Ne nagyíts rá.
- Tartsd a telefont függőlegesen és nyugodtan. A legjobb, ha kitámasztod, például egy szék támláján. A kéz apró remegését a program kiegyenlíti, a sétálást nem.
- Minden helyről legalább 20 másodperc kell. 500 vagy több égőnél inkább 30, mert hosszabbak a sorszámok.
- Minél messzebb vannak egymástól a helyek, annál pontosabb a mélység. A fa mögül nem kell felvétel.
- Húzd be a függönyt. A fa tükörképe a sötét ablakban is villog, és a program összekeverheti a fával.
- A videók között ne mozdítsd el a fát, a füzért és az ágakat.

## Ha valami nem jó

| Ezt írja | Ez segít |
|---|---|
| Túlságosan remeg | Támaszd neki a telefont valaminek, és vedd fel újra |
| Túl világos a szoba | Kapcsold le a lámpákat és a tévét, húzd be a függönyt, vagy várd meg az estét |
| A fa egy része lemaradt a képről | Lépj hátrébb, vagy fordítsd függőlegesre a telefont |
| A fa kicsi a képen | Menj közelebb |
| Túl rövid | Legalább 20 másodpercet filmezz |
| Nincs rajta villogó fény | Előbb indítsd el a villogást, és filmezés közben hagyd bekapcsolva |
| Az égők vakító fehérek | Pipáld be a **Halványabban** jelölőt, és vedd fel újra |
| A videók nem illenek jól össze | Valami elmozdult közben, vagy egy ablak vagy tükör egy második fát is mutatott. **Újrakezdés**, új videókkal |
| Kevés égő látszott tisztán | Próbálj egy másik helyet, lehet, hogy egy ág takar. Ha az égők fehér foltok a videón, pipáld be a **Halványabban** jelölőt |
| Akár tükörkép is lehet | A videók két fára is illenek, amelyek egymás tükörképei. Nézz a fádra szemből, kövesd a füzért az első égőjétől, és mondd meg, merre halad. Ha rosszra koppintottál, visszavonhatod |

Egy rossz videó nem ront el semmit: ami nem illik a többihez, azt a program kihagyja. Törölni is tudod.

Ha kicseréled a füzéreket, mérd fel újra a fát, a régi videók már nem számítanak. Ha csak néhány ágat igazítottál meg, a térkép továbbra is jó.

## Telefon nélkül

Ugyanennek az oldalnak az alján kézzel is megjelölheted a meneteket. A fán egyetlen fehér égő világít. Állj a fa elé, és vidd végig a füzéren odáig, ahol a vezeték elöl, a fa közepén halad át. Jelöld meg, menj tovább a következő menetre, és így tovább a füzér végéig. Füzérenként pár perc az egész. Az égők egy-két tenyérnyire lesznek a valódi helyüktől, és ez a legtöbb effekthez elég.

## Hogyan működik

Minden égő kettes számrendszerben mutatja a sorszámát, negyed másodpercenként egy számjegyet, az elejét pedig négy felvillanás jelzi. Minden számjegy után az ellentéte is következik, ezért nem baj, ha a telefon folyton állítgatja a fényerőt, az utolsó számjegy pedig a legtöbb tévedést elárulja.

A program először egymásra illeszti a videó összes képkockáját, hogy a kéz remegése ne mossa el a fényeket, aztán leolvassa a sorszámokat. Egyetlen videóból nem derül ki, milyen messze van egy égő. De minden videó ugyanazt a fát mutatja, két égő között adott hosszúságú a vezeték, és az körbe-körbe fut. A program sokféle fát feltekercsel, több és kevesebb menettel, egyik és másik irányba, megnézi őket mindenhonnan, és kiválasztja azokat, amelyek úgy festenének, mint a te videóid. Aztán újra meg újra arrébb tesz egy kicsit minden égőt és minden telefont, amíg minden össze nem illik. Jó videókból a legtöbb égő fél égőtávolságnál is közelebb kerül a valódi helyéhez.

Egyes füzéreken két-három szomszédos égő mindig egyforma színű, ilyenek például a 255 égősnél hosszabb Govee füzérek. Ezek együtt villogják ugyanazt a sorszámot. A program megkeresi a közepüket, és onnan osztja el őket a vezeték mentén.

A program a `server/scan/` mappában van. A `node tools/check-scan.js` olyan fákat filmez le, amelyek csak a számítógépben léteznek, felméri őket, és kiírja, mekkorát tévedett.
