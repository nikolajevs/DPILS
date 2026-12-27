# Данные города

Источники данных и авторы, границы карты и как пересобрать файлы данных (`citydata.js`, `parking.js`, `yards.js`, расписания). Обзор проекта и карта документации — в [README](../README.md).

## Содержание

- [Границы города: квадрат 7 × 7 км](#границы-города-квадрат-7--7-км)
- [Источники данных](#источники-данных)
- [Как пересобрать `citydata.js`](#как-пересобрать-citydatajs)
- [Как обновить стоянки `parking.js`](#как-обновить-стоянки-parkingjs)
- [Как обновить дворы `yards.js`](#как-обновить-дворы-yardsjs)
- [Как обновить междугородние автобусы `intercity.js`](#как-обновить-междугородние-автобусы-intercityjs)
- [Как обновить расписание поездов `trains.js`](#как-обновить-расписание-поездов-trainsjs)
- [Как обновить расписание `transit.js`](#как-обновить-расписание-transitjs)
- [Как обновить лестницы для ботов сервера `ladders.js`](#как-обновить-лестницы-для-ботов-сервера-laddersjs)

## Границы города: квадрат 7 × 7 км

Город — квадрат 7 × 7 км вокруг начала координат `citydata.js`: x и z от −3500 до 3500 м (`hx`, `hy`). Сначала он был 12,5 × 12,8 км, потом 10 × 10 км. 7 км — самый маленький квадрат, в котором остаются все места списка «Переместись», все девять арен и поле штурма крепости. На востоке ближе всех к краю стоит региональная больница на Vasarnīcu iela (x ≈ 3200), на западе — край поля штурма (x ≈ −3380). Внутри остаются центр, крепость, Грива, Пороховка, Форштадт и западный берег Стропского озера с пляжем. Снаружи остались окраины: Вецстропы, Калкуне, посёлок Стропы и бо́льшая часть Стропского озера. В городе 31 450 из 48 600 домов; на 10 × 10 км было 39 993.

Данных грузится на треть меньше: 4,6 МБ вместо 6,1 МБ (`citydata.js` 3,5 → 2,7 МБ, `terrain.js` 0,67 → 0,33 МБ, `lidar-trees.js` 0,84 → 0,52 МБ).

- **Как обрезано.** [tools/crop-city.js](../tools/crop-city.js) режет готовые данные, ничего не скачивая заново: OpenStreetMap, кадастр и расписания с тех пор изменились. Обе обрезки сделаны им: сначала `5000`, потом `3500`.
  - Дома — только те, что целиком внутри квадрата. Их измерения в `lidar.js` перенумерованы.
  - Участки, вода, улицы, рельсы, ручьи и стены обрезаны по квадрату, расширенному на 150 м, как `tools/process.js` резал по прежнему краю. Поэтому Стропское озеро кончается прямой кромкой в 150 м за краем.
  - Отдельные деревья, деревья из лидара (65 тыс. из 147 тыс.) и именованные места — только внутри.
  - Парковки и парки, лежащие целиком снаружи, убраны вместе с проездами, местами и дорожками. Сетка `terrain.js` — узлы над квадратом (352 × 352 вместо 502 × 502).
  - Заправки за краем не строятся: список `FUEL` в [src/landmarks/fuel-plan.mjs](../src/landmarks/fuel-plan.mjs) берёт только станции внутри квадрата.
- **Транспорт.** Рейсы трамваев, городских и междугородних автобусов обрезаны на краю. Там, где рейс пересекает край, у него безымянная остановка, время которой рассчитано по расстоянию между соседними остановками. Автобус въезжает с края и уезжает за него. Павильона на такой остановке нет. Рейсы, которые не останавливаются внутри, убраны. Пути поездов от вокзала тоже кончаются на краю: дальше поезд не рисуется.
- **Игра.** Игрок и свободная камера не выходят за квадрат (`HX`, `HY` из `citydata.js`). На выезде по 18. novembra iela край закрыт карантинным постом с лесом и туманом ([city-places.md](city-places.md#край-карты-карантинный-пост-на-18-novembra-iela)), в остальных местах это невидимая стена. Сервер держит то же поле 3500 × 3500 (`HX`, `HY` в [server/game.mjs](../server/game.mjs)). Первый круг «Шторма» охватывает его углы: 5010 м от центра.

Обрезать иначе: `node tools/crop-city.js <половина стороны в метрах>` в корне репозитория. Инструмент переписывает файлы на месте и режет только уже обрезанное: увеличить город он не может и с краем больше нынешнего не запускается. Без аргумента край — 3500.

## Источники данных

- **Модели персонажей** (онлайн-шутер): оператор SWAT — «S.W.A.T. Operator» SpatialNeglect, спартанец MKV — McCarthy3D, пришелец — JonnyMANSON, 2B — Negin (риг LeoZack), сталкер — KpecT18, стрелок — tegnemaskin, ниндзя — tnnv, страйкер — DanlyVostok, лис — AKM, пехотинец 1812 года гарнизона крепости — Andy Woodhead, его мушкет — Connor S. Nielsen, анимации — fauze, vadimfedenko, Appsbypaulhamilton, merks11, roffa (все Sketchfab, CC BY 4.0); оружие слотов 1–4 — Andrei Milin, WillyG99, Martin Trafas, DJMaesen, автоматы M4A1 / SCAR-L / AR-15 — bobeer, Hitansh 3D, SpatialNeglect (Sketchfab, CC BY 4.0); ручной гранатомёт РГ-6 — Sassiska (Sketchfab, CC BY 4.0); FPV-дрон камикадзе — Kvasovich (Sketchfab, CC BY 4.0); цветы парков — Daniel Greenheck / ez-tree, MIT; звуки шагов, попаданий по материалам и взрыва — Kenney, CC0 1.0 — [models/README.md](../models/README.md), [sounds/README.md](../sounds/README.md).
- **OpenStreetMap** © участники OpenStreetMap, ODbL: улицы, вода, зелень, контуры зданий, названия.
- **Кадастр Латвии** — Государственная земельная служба (VZD), открытые данные [data.gov.lv](https://data.gov.lv/dati/lv/dataset/kadastra-informacijas-sistemas-atvertie-dati), CC BY 4.0: контуры зданий, этажность, год постройки, материал стен и покрытие крыши. По ним выбираются высота дома, стиль фасада (кирпич, силикатный кирпич, панели, дерево) и форма крыши.
- **Лидар LGIA** — облака точек аэролазерной съёмки 2013–2019, Латвийское агентство геопространственной информации (Digitālā augstuma modeļa pamatdati, CC0): высоты карнизов и коньков и формы крыш зданий ([lidar.js](../lidar.js), собирается `tools/lidar.js`; см. «Высоты и крыши зданий по лидару»). По точкам земли и воды той же съёмки собраны сетка рельефа 5 м и её детализация 1 м — раздел «Рельеф».

- **Ортофото LGIA** — 6-й цикл, 25 см на пиксель, CC0: цвет земли на укреплениях крепости ([textures/fort_land.webp](../textures/fort_land.webp), собирается `tools/fort-land.py`), по нему же обведены её мощёные дворы, площади и стоянки. По точкам земли лидара посчитан и рельеф её валов и рвов ([fortress-relief.js](../fortress-relief.js), собирается `tools/fort-relief.mjs`; см. [city-places.md](city-places.md#динабургская-крепость-валы-рвы-и-ворота)).
- **Сканы Poly Haven** (CC0) — кладка, булыжник, гранит, кирпич, доски и старая штукатурка крепости (`tools/gen-fort-textures.py`).
- **Сканы ambientCG** (CC0) — фактура асфальта, бетона, земли, штукатурки и дерева вблизи (`tools/gen-grain-textures.py`), трава и щебень. Список — в [models/README.md](../models/README.md).
- **Уличные фотографии Mapillary** — по ним сняты размеры и цвета домов внутри крепости ([src/fortress/town-data.mjs](../src/fortress/town-data.mjs)): снимки разворачивались в прямой вид стены, с него считаны места окон и дверей. В игру попали только числа, самих фотографий и их кусков нет. По ним же сделаны экспонаты двора арсенала, белый конь, мортира и флаги ([src/fortress/furnish.js](../src/fortress/furnish.js)); их места — из OSM и с ортофото LGIA. Так же, по кадрам 2019–2025 годов, сняты 57 домов Rīgas iela ([src/landmarks/rigas-data.mjs](../src/landmarks/rigas-data.mjs)): числа, цвета и тексты вывесок. По кадрам 2020–2024 годов — дома, тротуар и ограды Parādes iela ([src/landmarks/parades-data.mjs](../src/landmarks/parades-data.mjs), [parades-street.mjs](../src/landmarks/parades-street.mjs)).
- **Расписание транспорта** — официальный GTFS «Daugavpils satiksme» ([satiksme.daugavpils.lv/saraksti/GTFS.zip](https://satiksme.daugavpils.lv/saraksti/GTFS.zip)): трамвайные и автобусные маршруты, остановки и время каждого рейса. Трамваи и автобусы в городе едут по этому расписанию по времени Риги; часы можно перематывать и ускорять.
- **Расписание поездов** — GTFS внутренних поездов Vivi, публикует VSIA Autotransporta direkcija на [data.gov.lv](https://data.gov.lv/dati/lv/dataset/iekszemes-dzelzcela-vilcienu-kustibas-saraksts-gtfs-formata) ([vivi.lv/uploads/GTFS.zip](https://vivi.lv/uploads/GTFS.zip)): рейсы через Даугавпилс, их время и линии; обустройство станции — из OpenStreetMap. Сборка — `tools/trains.js` → [trains.js](../trains.js).
- **Междугородние и пригородные автобусы** — GTFS VSIA Autotransporta direkcija (все региональные автобусы Латвии, [data.gov.lv](https://data.gov.lv/dati/lv/dataset/atd-gtfs)). Сайт atd.lv из облака не отвечает, поэтому взята копия из каталога Mobility Database. Сборка — `tools/intercity.js` → [intercity.js](../intercity.js).

## Как пересобрать `citydata.js`

1. Скачать OpenStreetMap через Overpass API запросами из [tools/queries](../tools/queries) в файлы `build.json`, `rest.json`, `rel.json` (одна папка).
2. Скачать с data.gov.lv кадастровые SHP для Даугавпилса (`0002000_kk_shp.zip`) и Аугшдаугавского края (`0022000_kk_shp.zip`), распаковать; из `building.zip` взять XML этих же территорий.
3. Собрать здания кадастра:
   ```bash
   node tools/cadastre.js cadastre.json kk_shp kk_shp2 -- Building/0002000_*/*.xml Building/0022000_*/*.xml
   ```
4. Собрать город:
   ```bash
   node tools/process.js osm cadastre.json citydata.js
   ```

## Как обновить стоянки `parking.js`

Выгрузить город квадратами OSM API (Overpass из облака не отвечает) и собрать:
```bash
mkdir -p osm-parking && cd osm-parking
for i in 0 1 2 3 4 5 6; do for j in 0 1 2 3 4 5; do
  w=$(echo "26.44+$i*0.03" | bc); s=$(echo "55.825+$j*0.02" | bc)
  curl -sS -o "t_${i}_${j}.osm" "https://api.openstreetmap.org/api/0.6/map?bbox=$w,$s,$(echo "$w+0.03" | bc),$(echo "$s+0.02" | bc)"; sleep 1
done; done
cd .. && node tools/parking.js citydata.js parking.js osm-parking/*.osm
```
Если API ответит на квадрат ошибкой 400 (больше 50 тыс. точек), его надо разделить на четыре.

## Как обновить дворы `yards.js`

Те же квадраты OSM, что для `parking.js`; районы — границы OSM (relation), их можно перечислить несколько:
```bash
node tools/yards.js citydata.js yards.js --relation 5464161 osm-parking/*.osm
```

Заборы промзон и заборы и стены остального города ([city-districts.md](city-districts.md#заборы-и-стены-города)) берутся из всех 42 квадратов, сначала промзоны, потом город: город пропускает то, что уже взяли промзоны.
```bash
node tools/yards.js citydata.js yards.js --industry osm-parking/*.osm
node tools/yards.js citydata.js yards.js --city osm-parking/*.osm
```
Вид забора по фото — таблица [tools/fence-photos.js](../tools/fence-photos.js) (номер линии OSM → вид, высота, цвет, столбы, цоколь; номер кадра Mapillary в комментарии). Новый забор с фото добавляется туда строкой, потом обе команды запускаются заново. `--city` пишет и живые изгороди `YARDS.hedges` ([city-districts.md](city-districts.md#живые-изгороди)); их вид по фото — [tools/hedge-photos.js](../tools/hedge-photos.js) (номер линии → вид, высота, ширина). `--city` пишет ещё `tools/private-grounds.json` — нежилые территории OSM с домами частного типа, где палисадников и дворов не будет.

Порядок сборки заборов: сначала эти две команды, потом палисадники `node tools/fences.mjs` и дворы `node tools/gardens.mjs` в тёплом браузере ([city-districts.md](city-districts.md#заборы-частного-сектора)). Заборы OSM не зависят от `fences.js`, поэтому второй круг не нужен.

## Как обновить междугородние автобусы `intercity.js`

Скачать и распаковать GTFS ATD ([atd.lv](https://www.atd.lv/sites/default/files/GTFS/gtfs-latvia-lv.zip) или копию [Mobility Database](https://storage.googleapis.com/storage/v1/b/mdb-latest/o/lv-riga-valsts-sia-autotransporta-direkcija-atd-gtfs-992.zip?alt=media)), затем:
```bash
node tools/intercity.js gtfs citydata.js intercity.js
```

## Как обновить расписание поездов `trains.js`

Скачать и распаковать GTFS поездов ([vivi.lv/uploads/GTFS.zip](https://vivi.lv/uploads/GTFS.zip)) и выгрузить OSM вокруг вокзала ([api.openstreetmap.org/api/0.6/map?bbox=26.52158,55.87172,26.53279,55.87756](https://api.openstreetmap.org/api/0.6/map?bbox=26.52158,55.87172,26.53279,55.87756)), затем:
```bash
node tools/trains.js gtfs citydata.js station.osm trains.js
```

## Как обновить расписание `transit.js`

Скачать и распаковать свежий GTFS «Daugavpils satiksme», затем:
```bash
node tools/transit.js gtfs citydata.js transit.js
```

## Как обновить лестницы для ботов сервера `ladders.js`

Пожарные лестницы ставит страница, когда строит город ([src/buildings/ladders.js](../src/buildings/ladders.js)): в выборе места участвуют заборы, фонари, проезжие части и нарисованные крыши, которых сервер не знает. Боты онлайн-сервера лазят по тем же лестницам ([server/bots.mjs](../server/bots.mjs)), поэтому их список выгружается из собранного города в `ladders.js` в корне (8 чисел на лестницу: x, z, нормаль, земля у подножия, верх стены, крыша за ней, скатная ли), а [server/world.mjs](../server/world.mjs) читает его при старте. Странице файл не нужен (в `vite.config.mjs` его нет), она расставляет лестницы при сборке города. Перегенерировать, когда меняются правила лестниц, дома, крыши, заборы или фонари:
```bash
python -m http.server 8765 --bind 127.0.0.1   # в другом окне, в корне репозитория
node tools/ladders.js                          # headless Chromium (как tools/shots.js), 1–2 минуты на GPU
```
Без файла сервер работает, просто боты онлайн не лазят на крыши.
