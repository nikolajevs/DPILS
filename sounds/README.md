# Звуки шутера

Все записи, кроме моторов двух BMW, — **CC0 1.0** (общественное достояние): их можно использовать без отчислений и без указания автора. Ниже всё равно перечислены источники. Моторы BMW — **CC BY 3.0**: авторы указаны в таблице «Машины» и в титрах игры (`.credit` в [index.html](../index.html)). Нарезает их [tools/sounds.py](../tools/sounds.py): клип начинается с удара, длина фиксированная, в конце затухание, пик на −1 дБ. Затем клип кодируется в MP3. Выстрелы рядом стереофонические, остальные звуки моно: страница сама разносит их по сторонам.

## Выстрелы — The Free Firearm Sound Library

Настоящие записи оружия на стрельбище: 96 кГц / 24 бит, проект студентов, собранный на Kickstarter (2013). Архив `Prepared SFX Library.7z` с [opengameart.org](https://opengameart.org/content/the-free-firearm-sound-library), сайт проекта — freefirearmsfx.com. «Рядом» — запись у стрелка (near distance), «далеко» — дальше от него (mid distance).

| Оружие в игре | Записанное оружие | Рядом (`-1`, `-2`: два выстрела) | Далеко (`-far`) |
|---|---|---|---|
| Автомат (`ak`) | АК-47, 7,62×39 | `C_28P.wav` | `C_31P.wav` |
| Дробовик (`sg`) | Benelli Nova, 12 калибр, помповый | `O_21P.wav` | `O_17P.wav` |
| Снайперская (`sn`) | Tikka T3, .30-06, продольно-скользящий затвор | `W_29P.wav` | `W_24P.wav` |
| Пистолет (`pi`) | Walther PPQ, 9 мм | `X_39P.wav` | `X_31P.wav` |
| Пулемёт (`mg`) | AR-15, 5,56×45 | `D_32P.wav` | `D_24P.wav` |

Записанных стволов пять, в руках девять: голос каждого собирает [src/game/sfx.js](../src/game/sfx.js) (`VOICE`) из этих записей — своя высота тона и эквалайзер, у СВД и винтовок 5.56 подмешан щелчок пули из записи АК (выше 2–3 кГц, пик к пику), автоматика, суббас и эхо улицы синтезируются на странице (описание — в README, «Звуки выстрелов»).

| Ствол в игре | Тело (ближняя запись) | Щелчок из `ak` | Дальняя запись |
|---|---|---|---|
| АК-47 | `ak`, низ поднят | — | `ak-far` |
| Remington 870 | `sg` | — | `sg-far` |
| СВД | `sn` | да | `sn-far` |
| ПМ | `pi`, на 5 % выше | — | `pi-far` |
| FN Minimi | `mg`, на 7 % ниже, низ поднят | слабый | `mg-far`, ниже |
| M4A1 | `mg`, на 6 % выше, низ срезан, верх поднят | сильный | `mg-far`, выше |
| SCAR-L | `mg`, на 3 % ниже, подъём на 520 Гц | средний | `mg-far`, ниже |
| AR-15 | `mg` как есть | средний | `mg-far` |
| РГ-6 | `sg` вдвое ниже + `lowFrequency_explosion` | — | — |

## Попадания и пролёт пули — Freesound (CC0)

| Файл | Что | Источник |
|---|---|---|
| `hit-body-1…4` | пуля в тело (удар без свиста перед ним) | [VisceralBulletImpacts.wav](https://freesound.org/people/u1769092/sounds/423301/), u1769092 |
| `hit-head` | пуля в голову | [Headshot sound](https://freesound.org/people/MadPanCake/sounds/660769/), MadPanCake |
| `hit-wall-1…3` | пуля в стену или бетон рядом (запись рядом с местом попаданий) | [Whipper Snappers/Bullet Hits.wav](https://freesound.org/people/deleted_user_1371021/sounds/161001/) |
| `crack-1`, `crack-2` | щелчок пули, пролетевшей рядом с головой | там же |
| `ricochet` | рикошет | [Ricochet 2.wav](https://freesound.org/people/morganpurkis/sounds/392975/), morganpurkis |
| `hit-ground` | пуля в землю | [Bullet impact ground (subsonic) SFX](https://freesound.org/people/modusmogulus/sounds/789388/), modusmogulus |

С Freesound взяты превью (`cdn.freesound.org/previews/…-hq.mp3`, 128 кбит/с), а не исходные файлы.

## Машины

Моторы звучат через модель выпуска по цилиндрам в [src/game/engine-sound.js](../src/game/engine-sound.js) (описание — в [docs/game.md](../docs/game.md), «Машины»). Записей этих моторов под CC0 нет, а записи под CC BY есть только у двух BMW: холостой ход E39 и E60 и V10 E60 выше ~4500 об/мин на полном и сброшенном газе. Там играет запись, остальное — модель. Шины, удары и двери — записи. Всё нарезает [tools/car-sounds.py](../tools/car-sounds.py): `python tools/car-sounds.py <папка с исходниками> [ffmpeg]` (какие файлы нужны в папке — в начале инструмента).

| Файл | Что | Источник |
|---|---|---|
| `car-squeal` | визг скользящей шины (петля 5 с, ниже 300 Гц срезано) | [Chrysler LHS tire squeal 04](https://freesound.org/people/audible-edge/sounds/71739/), audible-edge |
| `car-gravel` | шины по гравию (петля 6 с) | [Tires on Gravel Road 2](https://freesound.org/people/OBXJohn/sounds/251662/), OBXJohn |
| `car-scrape` | днище, порог или бампер по бордюру (петля 3,2 с): скрежет листа по бетону и гулкий кузов под ним | [Metal Scraping on Concrete](https://freesound.org/people/deleted_user_7146007/sounds/383794/); [metal heavy drag concrete oil drum](https://freesound.org/people/kyles/sounds/452647/), kyles; [Metal scrape on concrete](https://freesound.org/people/Rvgerxini/sounds/488901/), Rvgerxini |
| `car-crash` | авария снаружи (Peugeot 406 в Ford Ka) | [Car Crash_EXT](https://freesound.org/people/PauliusI/sounds/346299/), PauliusI |
| `car-crash-in` | та же авария изнутри машины — сильный удар своей машины | [Car Crash_INT](https://freesound.org/people/PauliusI/sounds/346300/), PauliusI |
| `car-knock` | лязг кузова при сильном ударе (поверх глухого) | [151624](https://freesound.org/people/qubodup/sounds/151624/), qubodup |
| `car-thud` | глухой удар кузова: слабый удар один, сильный — под лязгом | `thud2.wav` из [Metal Impact Sounds](https://opengameart.org/content/metal-impact-sounds), BMacZero (OpenGameArt, CC0) |
| `car-idle-e39` | холостой ход V8 S62 (M5 E39), 883 об/мин, петля 10 циклов (1,36 с); телефонная запись, верх выше 450 Гц убавлен на 7 дБ, низ поднят | [BMW M5 E39 – engine and exhaust sound](https://commons.wikimedia.org/wiki/File:BMW_M5_E39_-_engine_and_exhaust_sound_(YouTube_tcyqi7VrwOs).opus), cz125cz125, **CC BY 3.0** |
| `car-idle-e60` | холостой ход V10 S85 (M5 E60), 1000 об/мин, петля 49 циклов (5,89 с) | [BMW M5 E60 – engine and exhaust sound](https://commons.wikimedia.org/wiki/File:BMW_M5_E60_-_engine_and_exhaust_sound_(YouTube_lFomO9-3vdM).opus), asTUBE, **CC BY 3.0** |
| `car-e60-on-5200` … `-8100` | тот же V10 на полном газу: 5200, 6000, 6800, 7500, 8100 об/мин (петли 0,6–2,4 с) | там же, 26,6–45,6 с: старт и разгон по семи передачам |
| `car-e60-off-5400`, `-6200`, `-7000` | он же со сброшенным газом на седьмой передаче | там же, 46–52,5 с |
| `car-door-open`, `car-door-close` | дверь открывается и захлопывается | [Car Door](https://freesound.org/people/jackthemurray/sounds/433585/), jackthemurray |

Петли холостого хода длиной в целое число циклов мотора (два оборота вала). Стык поставлен туда, где огибающая вспышек совпадает с началом: обороты в записи плавают, поэтому точку ищут в пределах полуцикла. Обороты записи измерены по линиям спектра (порядок вспышек V8 — 4, V10 — 5 на оборот), игра проигрывает запись со скоростью «обороты машины / обороты записи».

Петли V10 под нагрузкой режутся так же, но из разгона, где обороты всё время меняются. Сначала обороты отслеживаются через всю запись: в каждом спектре (93 мс, шаг 10 мс) ищутся обороты, чьи гармоники V10 (каждые 2,5 порядка, 5-й сильнее) выделяются сильнее всего, и путь склеивается алгоритмом Витерби: скачок дороже, чем больше, и не больше 8 % за 10 мс. Проверка: при переключениях обороты падают в 0,70, 0,74, 0,78, 0,83, 0,85, 0,83 раза — это отношения передач SMG E60. Потом каждый кусок, где обороты в пределах 7 % от зоны, пересчитывается по углу коленвала к постоянным оборотам зоны (сигнал берётся в те моменты, когда вал был там, где он был бы при постоянных оборотах). Куски сшиваются там, где огибающая вспышек следующего продолжает предыдущий.

Проверены и не взяты: записи «Жигулей» 1200L (Antti Makkonen, Sounds of Changes, CC BY 4.0) — в «холостом ходе» сетевые тона вместо гармоник мотора, «езда» записана в салоне на одних оборотах; разгоны E39 (YouTube Qc3mPzkAnuc) — шум дороги и ветра; визг шин с OpenGameArt (CC BY 3.0) — щелчок на стыке петли, а `car-squeal` из той же серии записей audible-edge уже есть под CC0.

Петли шин и днища (`car-squeal`, `car-gravel`, `car-scrape`) выровнены по громкости и сведены по краям, а в файл записаны дважды: игра крутит отрезок от ¼ длины на один период, и отступ декодера MP3 в начале не даёт щелчка на стыке (`LOOPS` в [src/game/vehicles.js](../src/game/vehicles.js)). Разовые звуки начинаются с удара, пик на −1 дБ; всё — моно MP3 96 кбит/с.

## Шаги, материалы попадания, взрыв (Kenney)

**CC0 1.0**, [Kenney](https://kenney.nl) — наборы [Impact Sounds](https://kenney.nl/assets/impact-sounds) и [RPG Audio](https://kenney.nl/assets/rpg-audio), формат OGG (Chrome и Firefox декодируют сами; Safari — синтез).

| Файлы | Что |
|---|---|
| `footstep_concrete_000…004.ogg` | шаги по асфальту/бетону (свои и чужие, [src/game/mp.js](../src/game/mp.js)) |
| `footstep_grass_000…004.ogg` | шаги по траве и земле (вне дорог) |
| `impactGeneric_light_000…004.ogg` | попадание по штукатурке/бетону |
| `impactMining_000…004.ogg` | попадание по камню и кирпичу |
| `impactMetal_000…004.ogg` | попадание по металлу |
| `impactWood_medium_000…004.ogg` | попадание по дереву |
| `impactSoft_medium_000…004.ogg` | мягкий грунт, трава |
| `explosionCrunch_000…003.ogg` | взрыв гранаты |
| `lowFrequency_explosion_000…001.ogg` | низкий гул под взрывом |

Материал стены выбирается по стилю фасада (`b.kind`, карта `WALL_MAT` в `mp.js`). Ночной эмбиенс без сверчков: птицы, ветер, вода и транспорт остались, сверчки убраны по просьбе владельца.

Если файлы не загрузились (например, страница открыта как `file://`), выстрелы, попадания, шаги и взрыв синтезируются — игра не немая.
