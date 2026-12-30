# Модели

Текстуры готовых GLB дополнительно перекодированы в WebP q80 без потери разрешения ([tools/shrink-models.mjs](../tools/shrink-models.mjs), геометрия уже была упакована meshopt): `fp_ak47.glb` 5,8 → 3,7 МБ, `fp_mg.glb` 0,63 → 0,57 МБ; остальные файлы оказались достаточно плотными и не тронуты. Анимации, скины и материалы сохранены; вид оружия в бою проверен без экрана (`tools/shot-items.mjs`).

В `small/` лежат копии для телефона: та же геометрия, картинки не больше 512 точек. Руками их не правят: после замены модели запусти [tools/small-files.mjs](../tools/small-files.mjs).

## АК-47 (`fp_ak47.glb`)

**CC BY 4.0.** This work is based on "[FPS Character Animation Pack Ak-47](https://sketchfab.com/3d-models/fps-character-animation-pack-ak-47-b95778a564094fc3a49d1d6a3b6a30ab)" by Cristian David Duque Camacho ([DuqueCD7](https://sketchfab.com/DuqueCD7)) licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Руки солдата в перчатках и камуфляжной куртке держат автомат с деревянным цевьём и прикладом. Есть скелет и анимации: покой, ходьба, бег, выстрел, перезарядка, взятие в руки. Скачанный glTF весил 117 МБ при текстурах 4096 px, [tools/fp-ak.mjs](../tools/fp-ak.mjs) собирает из него файл на 6 МБ (3,7 МБ после перекодирования текстур):

- оставлены шесть клипов (`idle`, `walk`, `run`, `fire`, `reload`, `equip`), лишние ключи убраны;
- цвет и нормали автомата сжаты до 2048 px, остальные текстуры до 1024 px, всё в WebP;
- геометрия упакована `EXT_meshopt_compression`;
- добавлен узел `AK47_static`: автомат без рук в позе покоя, упрощённый втрое (9,5 тыс. треугольников).

Руки с анимированным автоматом — вид от первого лица ([src/game/viewmodel.js](../src/game/viewmodel.js)). `AK47_static` держат обеими руками другие игроки ([src/game/avatar.js](../src/game/avatar.js)). Для скачивания с Sketchfab нужен аккаунт и его API-токен.

## Оружие слотов 1–4 (`fp_shotgun.glb`, `fp_sniper.glb`, `fp_pistol.glb`, `fp_mg.glb`)

Все четыре модели — **CC BY 4.0**, атрибуции обязательны:

| Слот | Файл | Модель | Автор | Лицензия |
|---|---|---|---|---|
| 1 Дробовик | `fp_shotgun.glb` | [Remington 870 Shotgun](https://sketchfab.com/3d-models/none-6db0ad4764d14eee8f063eea3600071b) | Andrei Milin | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| 2 Снайперская | `fp_sniper.glb` | [SVD (Dragunov) *Updated*](https://sketchfab.com/3d-models/none-d4a9412275aa4974b146ad8ce9dc5fc2) | WillyG99 | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| 3 Пистолет | `fp_pistol.glb` | [Makarov PM](https://sketchfab.com/3d-models/none-dbf03ce95c834cb7b07edba799dcd46a) | Martin Trafas | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| 4 Пулемёт | `fp_mg.glb` | [LMG (FN Minimi)](https://sketchfab.com/3d-models/none-8c24d7374ea64bdab1c30f49c69d5ed8) | DJMaesen | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |

This work is based on the models above, each by its author, licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

[tools/fp-weapons.mjs](../tools/fp-weapons.mjs) собирает их из скачанных с Sketchfab glTF (`node tools/fp-weapons.mjs <shotgun|sniper|pistol|mg|all> <каталог>`; каталог содержит подпапки `shotgun/`, `sniper/`, `pistol/`, `mg/` с `scene.gltf`). Конвейер:

- вершины поворачиваются и переносятся **при целой иерархии** (дуло вдоль +z, верх +y, рукоять в начале координат, масштаб в метрах), и только потом удаляются лишние узлы, скининг и анимации — иначе bounding box считается по браку;
- у SVD вершины уже в bind-pose, поэтому скин просто снимается, а не запекается; у пистолета удалены подставка, пол, патрон и глушитель;
- текстуры переименовываются `<материал>_<слот>_<base|normal|mr|emissive>` и жмутся в WebP (1024 px, у снайперской 2048; карты metal/rough и emissive — вполовину меньше);
- геометрия упаковывается `EXT_meshopt_compression` (декодер подключается в `avatar.js` и `viewmodel.js`).

Итог: дробовик 0.19 МБ / 6.2 тыс. треугольников, снайперская 1.40 МБ / 40.4 тыс., пистолет 0.60 МБ / 12.1 тыс., пулемёт 0.63 МБ / 26.8 тыс. Модели в метрах (в отличие от старых моделей Quaternius в «единицах солдата»). Где на каждой рукоятка и цевьё, записано в таблице `HOLD` в [src/game/viewmodel.js](../src/game/viewmodel.js). По ней стволы держат обеими руками и руки в перчатках из `fp_ak47.glb` (вид от первого лица), и другие игроки ([src/game/avatar.js](../src/game/avatar.js)). Вспышка выстрела ставится у края дула. Для скачивания с Sketchfab нужен аккаунт и его API-токен.

## Три автомата (`fp_m4.glb`, `fp_scar.glb`, `fp_ar15.glb`)

Все три — **CC BY 4.0**, атрибуции обязательны:

| Слот | Файл | Модель | Автор | Лицензия |
|---|---|---|---|---|
| 5 M4A1 | `fp_m4.glb` | [Assault rifle M4A1](https://sketchfab.com/3d-models/none-1b858701dd7142d9b82bbe3fd121a97b) | bobeer | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| 6 SCAR-L | `fp_scar.glb` | [FN Scar-L Assault Rifle](https://sketchfab.com/3d-models/none-ea1823de59684fd596d9f6726382f948) | Hitansh 3D | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |
| 7 AR-15 | `fp_ar15.glb` | [AR-15 style rifle](https://sketchfab.com/3d-models/none-50d33435445e439c95e3b36e9d4bd798) | SpatialNeglect | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |

This work is based on the models above, each by its author, licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собираются тем же [tools/fp-weapons.mjs](../tools/fp-weapons.mjs) (`node tools/fp-weapons.mjs <m4|scar|ar15> <каталог>`; каталог содержит подпапки `m4/`, `scar/`, `ar15/` с `scene.gltf` после распаковки zip со Sketchfab, скачивание — [tools/sf-dl.mjs](../tools/sf-dl.mjs)). Особенности источников:

- M4A1 приходит в сантиметрах (104 см по стволу) и дулом на +z файла: масштаб 0,0085 (≈0,89 м в игре), поворота нет; начало координат — верх пистолетной рукояти у ствольной коробки;
- SCAR-L уже в метрах (0,98 м), дуло на −z: поворот на 180°; рукоять в начале координат;
- AR-15 в произвольных единицах (6,79 по стволу → 0,90 м, масштаб 0,133), дуло на −z (поворот 180°); из сцены удалены отдельные патроны (`bullets`) и GPS-приёмник (`gps`), прицел ACOG оставлен как часть ствола;
- текстуры 4096 px сжаты в WebP 1024 (карты metal/rough и emissive — 512), геометрия упакована `EXT_meshopt_compression`.

Итог: M4A1 2,04 МБ / 58,6 тыс. треугольников, SCAR-L 0,86 МБ / 21,4 тыс., AR-15 1,07 МБ / 28,5 тыс. Хват обеих рук, площадка коллиматора и место оптики 8x для каждого — в таблицах `HOLD`, `SIGHT_MOUNT` и `OPTIC_MOUNT` ([src/game/viewmodel.js](../src/game/viewmodel.js)); статы — в `WEAPONS` ([server/combat.mjs](../server/combat.mjs) и [src/game/mp.js](../src/game/mp.js)). Все три лежат в рюкзаке с начала боя (`PACK`) и меняются с экипированным стволом клавишами 6–8 или из инвентаря. Для скачивания с Sketchfab нужен аккаунт и его API-токен.

## Ручной гранатомёт РГ-6 (`fp_rg6.glb`)

**CC BY 4.0**, атрибуция обязательна:

| Слот | Файл | Модель | Автор | Лицензия |
|---|---|---|---|---|
| 9 РГ-6 | `fp_rg6.glb` | [RG-6 Grenade Launcher](https://sketchfab.com/3d-models/rg-6-grenade-launcher-d911c28d568c4dec838d67760f323d98) | [Sassiska](https://sketchfab.com/Sassiska) | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) |

This work is based on "RG-6 Grenade Launcher" by Sassiska, licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собирается тем же [tools/fp-weapons.mjs](../tools/fp-weapons.mjs) (`node tools/fp-weapons.mjs rg6 <каталог>`, в каталоге подпапка `rg6/` с `scene.gltf` из zip со Sketchfab). Источник — один меш в произвольных единицах (1295 по длине), дуло уже на +z, верх на +y: масштаб 0,00058 (0,75 м в игре, барабан ≈ 0,2 м), начало координат — верх пистолетной рукояти; текстуры 2048 px сжаты в WebP 1024 (metal/rough — 512). Итог 0,61 МБ / 18,6 тыс. треугольников. Хват: правая рука на пистолетной рукояти, левая на передней вертикальной ручке под стволом (`HOLD` в [src/game/viewmodel.js](../src/game/viewmodel.js)).

## Мушкет гарнизона (`fp_musket.glb`)

**CC BY 4.0**, атрибуция обязательна: [Musket](https://sketchfab.com/3d-models/8dd65888025f4b34bc2d5cf7b8cc0347) — Connor S. Nielsen. This work is based on "Musket" by Connor S. Nielsen (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/). Изменено: масштаб и оси (метры, дуло на +z, начало координат на шейке приклада), текстуры сжаты в WebP. 57 КБ, 1,6 тыс. треугольников. Мушкет держит только гарнизон крепости, игрокам он не выдаётся; собирает его вместе с солдатом [tools/guard.mjs](../tools/guard.mjs).

## Персонажи

Девять выбираемых персонажей игры и две фигуры ботов (прежние мужчина и женщина Quaternius и пешеходы удалены). Тела и анимации — **CC BY 4.0** (Sketchfab), атрибуции ниже. Сборка — [tools/character.mjs](../tools/character.mjs) (обобщён из [tools/soldier.mjs](../tools/soldier.mjs)): штатное оружие и витринные подставки вырезаны, текстуры сжаты в WebP ≤1024 px, клипы ретаргетятся на скелет каждого тела (Mixamo напрямую, 2B — через таблицу костей 3ds Max biped; руки клипа Carry — по абсолютной мировой ориентации источника), файл пакуется meshopt. Клипы тела после этого пересобраны [tools/char-clips.mjs](../tools/char-clips.mjs) (от bind-позы, с клипами шагов во все стороны и приседа — ниже). **Модели не перекрашиваются** — текстуры сохраняются как есть ради качества; в будущем у двух команд будут свои модели.

| Файл | Персонаж | Автор | Лицензия | Итог |
|---|---|---|---|---|
| `Soldier.glb` | [S.W.A.T. Operator](https://sketchfab.com/models/9e82fabf26194896b5ad4a364d864eab) — каска с ПНВ, маска, форма | SpatialNeglect | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 2,5 МБ, 35 тыс. трис, рост 1,8 м |
| `Spartan.glb` | [Spartan Armour MKV — Halo Reach](https://sketchfab.com/3d-models/spartan-armour-mkv-halo-reach-57070b2fd9ff472c8988e76d8c5cbe66) — броня спартанца (фан-арт) | McCarthy3D | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 3,6 МБ, 40 тыс. трис, рост 2,0 м |
| `Alien.glb` | [Free Mixamo retextured Model](https://sketchfab.com/3d-models/free-mixamo-retextured-model-62990b050faf48dd8590d5d15872857c) — пришелец в скафандре | JonnyMANSON | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,4 МБ, 40 тыс. трис, рост 1,9 м |
| `Mask.glb` — **только боты** | [Military tactical suit (LowPolyGameReady)](https://sketchfab.com/3d-models/military-tactical-suit-lowpolygameready-ef698ce36b1545a78ce592dd3db4c7ed) — олива, кепка, наушники, маска | [1799danly](https://sketchfab.com/1799danly) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 2,2 МБ, 32 тыс. трис, рост 1,78 м |
| `Bundeswehr.glb` — **только боты** | [German Bundeswehr soldier - rigged](https://sketchfab.com/3d-models/german-bundeswehr-soldier-rigged-3d7944fea17b494abf220cc11ddabfd1) — флектарн, каска, рюкзак | [42manako](https://sketchfab.com/42manako) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,5 МБ, 7,6 тыс. трис, рост 1,8 м |
| `Guard.glb` — **только гарнизон крепости** | [Infantry - rigged for UE4/5 - free download](https://sketchfab.com/3d-models/771050587ce248498178aee2c2f88f36) — пехотинец 1812 года: кивер, ранец, белые ремни | Andy Woodhead | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 0,9 МБ, 21 тыс. трис, рост 1,87 м с кивером |
| `2B.glb` | [NieR:Automata 2B](https://sketchfab.com/3d-models/nierautomata-2b-cec89dce88cf4b3082c73c07ab5613e7) — платье, повязка, юбка на костях (риг LeoZack) | Negin | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,1 МБ, 40 тыс. трис, рост 1,68 м |
| `Stalker.glb` | [Stalker (Mercenary)](https://sketchfab.com/models/4d1c5aa051aa4914b973596e576577af) — респиратор, рюкзак, камуфляж | [KpecT18](https://sketchfab.com/KpecT18) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,7 МБ, 23 тыс. трис, рост 1,8 м |
| `Gunslinger.glb` | [Gunnar the Gunslinger (rigged, motions)](https://sketchfab.com/models/1bb1864f3e414215850e3b37d3c65db2) — шляпа, шейный платок, жилет | [tegnemaskin](https://sketchfab.com/tegnemaskin) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 3,6 МБ, 52 тыс. трис, рост 1,92 м |
| `Ninja.glb` | [Tsukuyomi Ninja](https://sketchfab.com/models/aef866a40515448698e91c0865d97b62) — маска, татуировки | [tnnv](https://sketchfab.com/tnnv) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,7 МБ, 24 тыс. трис, рост 1,8 м |
| `Striker.glb` | [Jumpsuit Low Poly Game Ready (Striker14)](https://sketchfab.com/models/da288adbddf949aa85962968732f0999) — комбинезон, кепка, маска | [DanlyVostok](https://sketchfab.com/1799danly) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 1,7 МБ, 13 тыс. трис, рост 1,86 м |
| `Fox.glb` | [Asher](https://sketchfab.com/models/17679fa31a184a6699d3c19a3e93ae24) — белый лис в разгрузке | [AKM](https://sketchfab.com/AKM_Models) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 0,8 МБ, 17 тыс. трис, рост 1,95 м |

This work is based on "Stalker (Mercenary)" by KpecT18, "Gunnar the Gunslinger (rigged, motions)" by tegnemaskin, "Tsukuyomi Ninja" by tnnv, "Jumpsuit Low Poly Game Ready (Striker14)" by DanlyVostok and "Asher" by AKM (Sketchfab, links above), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/). Эти пять добавлены 23.12.2026, выбрал владелец. Изменено: скелеты разных программ (Rigify, Character Creator, Unreal, Mixamo, свой) переведены на один стандартный из 52 костей ([tools/char-rig.mjs](../tools/char-rig.mjs)), клипы авторов заменены клипами игры, мечи ниндзя и лиса убраны, сетки упрощены, текстуры сжаты до 1024 px. У страйкера экспорт Sketchfab разнёс части по разным масштабам (голова над воротником, перчатки у колен): сборка ставит их на место по весам костей (`fit` в `character.mjs`). У стрелка рубашке прибавлена шероховатость (была гладкой, как пластик), а волосы под шляпой срезаны; чисто белый мех лиса приглушён, чтобы не выгорал на солнце.

Файлы всех персонажей, кроме оператора, качаются, только когда персонажа кто-то выбрал ([src/game/wardrobe.js](../src/game/wardrobe.js)), а портреты всех девяти для карточек лобби лежат готовыми в `models/portraits/`. После пересборки модели портрет переснимает `node tools/portraits.mjs <ключ>`, без ключа — все.

This work is based on "Military tactical suit (LowPolyGameReady)" (https://sketchfab.com/3d-models/military-tactical-suit-lowpolygameready-ef698ce36b1545a78ce592dd3db4c7ed) by 1799danly (https://sketchfab.com/1799danly) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Модель ботов, игрокам не предлагается; наушники сборка опускает на кепку (экспорт оставил их над головой).

This work is based on "German Bundeswehr soldier - rigged" (https://sketchfab.com/3d-models/german-bundeswehr-soldier-rigged-3d7944fea17b494abf220cc11ddabfd1) by 42manako (https://sketchfab.com/42manako) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Вторая модель ботов, игрокам не предлагается.

This work is based on "Infantry - rigged for UE4/5 - free download" by Andy Woodhead (Sketchfab, link above), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/). Солдат гарнизона крепости, выбрал владелец 27.12.2026. Изменено: британский красный мундир перекрашен в русский тёмно-зелёный с красным воротником и обшлагами, номера полка на ранце и фляге закрашены, десять текстур сведены в одну 2048 px, скелет Unreal переведён на стандартный, клипы взяты у `Ninja.glb`, кисти сжаты по тонкому ложу мушкета. Сборка: `npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`, затем `node tools/guard.mjs <тело.glb> <мушкет.glb>` ([tools/guard.mjs](../tools/guard.mjs)). Оба источника взяты из открытого архива Objaverse (Hugging Face, `allenai/objaverse`), аккаунт Sketchfab для него не нужен.

Скачивание источников — [tools/sf-dl.mjs](../tools/sf-dl.mjs) (токен аккаунта в `sketchfab.token`, uid и команды в шапке `character.mjs`).

**Анимации** — Mixamo-клипы со Sketchfab, все **CC BY 4.0**, атрибуции обязательны:

| Клип во всех файлах персонажей | Источник | Автор |
|---|---|---|
| Idle, Carry | [Rifle Idle](https://sketchfab.com/3d-models/rifle-idle-d9ed346ee92c4606baca727b0ad6ed7b) | fauze |
| Walk | [ST Pistol Walk](https://sketchfab.com/3d-models/st-pistol-walk-94486ec326714092aec96746e3315c3c) | fauze |
| Jump | [Jumping](https://sketchfab.com/3d-models/jumping-9d8127cec9f04c3db3287cab301b4529) | fauze |
| Death | [Falling Back Death(1)](https://sketchfab.com/3d-models/falling-back-death1-61732876c5ad4d548c433252be7f2d25) | fauze |
| WalkL, WalkR — шаг вбок | [Walk Left](https://sketchfab.com/models/78cb1d884e43412e9f3ed7a73ae5424f), [Walk Right](https://sketchfab.com/models/9a272afe0d3f442e886d2c1a2b1ba1d5) | fauze |
| Crouch — на колене с оружием | [ST Idle Crouching Aiming](https://sketchfab.com/models/f2cf924280234133abb31688626a597f) | fauze |
| Run — бег вперёд | [Synth Running Forward 2.0](https://sketchfab.com/models/6826f3a868fc4071aac3de237bb3f577) | [vadimfedenko](https://sketchfab.com/vadimfedenko) |
| RunL, RunR — бег боком (R — зеркало L) | [Synth Strafe Left 2.0](https://sketchfab.com/models/10c339229d6d4f3f9344aa6d6c46711a) | [vadimfedenko](https://sketchfab.com/vadimfedenko) |
| RunB — бег спиной вперёд | [Synth Running Backward 2.0](https://sketchfab.com/models/794a943660ee4b0f92c4db8d8874c43a) | [vadimfedenko](https://sketchfab.com/vadimfedenko) |
| WalkB — шаг назад | [Walking Backwards](https://sketchfab.com/models/244e1a6443bd43019243e13713ebbf58) | [Appsbypaulhamilton](https://sketchfab.com/Appsbypaulhamilton) |
| CrouchF — ходьба вприсядку (назад — она же задом наперёд) | [Crouched Walking character](https://sketchfab.com/models/a06d785a52184d7e86f77debcbc18e51) | [merks11](https://sketchfab.com/merks11) |
| CrouchL, CrouchR — вприсядку вбок (R — зеркало L) | [Crouched Sneaking Left](https://sketchfab.com/models/f2f87e2623c547b489d761cff0948d81) | [roffa](https://sketchfab.com/roffa) |

This work is based on "Walk Left", "Walk Right", "ST Idle Crouching Aiming" by fauze, "Synth Running Forward 2.0", "Synth Strafe Left 2.0", "Synth Running Backward 2.0" by vadimfedenko, "Walking Backwards" by Appsbypaulhamilton, "Crouched Walking character" by merks11 and "Crouched Sneaking Left" by roffa (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Клипы тел (всё, кроме Carry) ретаргетит [tools/char-clips.mjs](../tools/char-clips.mjs): `node tools/char-clips.mjs <каталог клипов>` перезаписывает их во всех файлах персонажей (или только в названных: `… Stalker Fox`) (исходники качаются `tools/sf-dl.mjs` под именами из таблицы `SRC` в шапке скрипта). Поворот каждого сустава переносится от **bind-позы** скина (обратные bind-матрицы — чистая T/A-поза с прямыми ногами), а не от поз узлов файла: те — кадр чужой анимации (спартанец стоял с согнутыми коленями, 2B — полусидя с поднятыми руками), и прежний ретаргет `character.mjs` переносил эту разницу во все клипы (у 2B ноги разлетались в стороны при ходьбе и висели в воздухе в приседе). Высота таза подбирается так, чтобы нижняя ступня цели была над землёй ровно на столько, на сколько у источника, — ноги стоят на земле при любой длине. У клипов шагов в extras записаны скорость по земле, фаза постановки и отрыва левой ступни и направление; у прыжка — моменты отрыва, вершины и касания (см. шапку скрипта и «Движения в бою» в [docs/game.md](../docs/game.md)). Файлы выросли на 0,03–0,37 МБ: оператор 2,5 МБ, спартанец 3,6, пришелец 1,4, 2B 1,1.

Используется в [src/game/avatar.js](../src/game/avatar.js): реестр `CHARS` (файл, имя в панели, рост, поворот), выбор ездит в протоколе ключом `char`. Чтобы добавить персонажа, достаточно собрать его файл `tools/character.mjs` и добавить строку в `CHARS` (и в список сервера `server/game.mjs`). Ставь `late: true`, чтобы файл не грузился вместе с городом. Карточке нужны портрет (`tools/portraits.mjs`) и строка в `LORE` ([src/ui/lobby.js](../src/ui/lobby.js)). Новые модели сначала показываются владельцу на согласование.

Старые стволы Quaternius (`Pistol.glb`, `Rifle.glb`, `Shotgun.glb`, `Sniper.glb` — CC0, наборы Zombie Apocalypse Kit и Toon Shooter Game Kit) заменены моделями `fp_*` выше и больше не загружаются; файлы оставлены в репозитории как запасные.

## Цветы (`ez-tree/`)

**MIT**, автор — Daniel Greenheck ([ez-tree](https://github.com/dgreenheck/ez-tree)); текст лицензии — `ez-tree/LICENSE.txt`.

| Файл | Что |
|---|---|
| `flower_blue.glb`, `flower_white.glb`, `flower_yellow.glb` | цветы в сантиметрах (масштаб ×0.01) |

Инстансятся по газонам парков в [src/landmarks/flora.js](../src/landmarks/flora.js), минуя дорожки, клумбы и площадки. Текстуры земли `textures/ground_grass.webp` и `textures/ground_dirt.webp` — оттуда же (MIT).

Детальные карты земли `textures/detail_grass|gravel.webp` — серые, 512 px, из фотографий [ambientCG](https://ambientcg.com) (**CC0**: Grass001, Gravel021). Из травы убраны 17 тёмных листьев: на газоне они повторялись пятнами. Яркость умножается на цвет вершин в `groundMaterial` (серый 128 = «без изменений»), подгружаются из `detailTex` ([src/render/textures.js](../src/render/textures.js)); пока файл не пришёл, стоит процедурный шум. Они же дают рельеф травы и щебня: `groundMaterial` берёт серое как высоту (0,05 м × доля цвета) и наклоняет нормаль по разности текстуры вдоль осей мира. Рельеф гаснет с расстоянием (20–90 м), чтобы дальняя земля не мерцала.

Фактура асфальта, плитки, земли и стен вблизи — `textures/grain.webp` (яркость и оттенок относительно среднего) и `textures/grain_n.webp` (нормали, OpenGL), по шесть плиток 1024 px. Сканы [ambientCG](https://ambientcg.com), **CC0**: Asphalt023S (камни асфальта), Concrete049 (мытый бетон плитки, лицо кирпича), Ground062S (земля), Asphalt020L и Asphalt026A (пятна и трещины старой улицы), PaintedPlaster017 (штукатурка), Wood062 (доски). Пересобрать: `python3 tools/gen-grain-textures.py <папка с распакованными 2K-JPG>` ([tools/gen-grain-textures.py](../tools/gen-grain-textures.py)). Устройство — [docs/graphics.md](../docs/graphics.md#асфальт-плитка-и-земля-вблизи) «Асфальт, плитка и земля вблизи» и «Фасады вблизи».

Кирпич фасадов рисует шейдер по одному кирпичу ([src/render/wall-grain.js](../src/render/wall-grain.js)). `textures/brick_red.webp` (ambientCG, **CC0**: Bricks097) осталась картинкой образца в настройках графики.

Материалы частых фасадов — `textures/facade_wood|boards|logs|metal|concrete|block.webp` (вагонка, доски сарая, бревно, профлист, бетонные стеновые панели, шлакоблок; 256 px, без потерь) — нарисованы скриптом [tools/gen-facade-textures.py](../tools/gen-facade-textures.py), готовых бесшовных плиток «одна ячейка = пролёт × этаж» в CC0-каталогах нет. В пикселе R — серое альбедо, G — высота, B — доля тона здания (где B < 255, видна голая древесина, ржавчина или блок под облупившейся побелкой). Пересобрать: `python tools/gen-facade-textures.py [имена] [--preview <папка>]`. Устройство — [docs/graphics.md](../docs/graphics.md#самые-частые-фасады) «Самые частые фасады».

Рельеф фасадов: `facadeMaterial` ([src/render/materials.js](../src/render/materials.js)) берёт серое цветового атласа за высоту (швы, наличники и рамы — ниже) и наклоняет нормаль по разности двух выборок атласа на касательном базисе из uv стены. На стёклах рельефа нет, с 15 до 80 м он гаснет. Сила — `FACADE_RELIEF`.

Кора берёзы: `textures/bark_birch.webp` (512 px, белая с чёрными горизонтальными чечевичками и тёмными пятнами) делается скриптом [tools/gen-birch-bark.py](../tools/gen-birch-bark.py) — готовой бесшовной берёзовой коры в CC0-каталогах нет. Ствол и ветки берёзы в `treeGeo` ([src/world/trees.js](../src/world/trees.js)) получают uv цилиндра (в `aCard.xyz` сплошных частей), целое число повторов по окружности, 0,7 м на повтор; пятна из геометрии убраны. Дальние деревья-импостеры по-прежнему с гладким стволом.

## Машины для езды (`car_*.glb`)

Одиннадцать машин для транспорта игроков: подробные, с текстурами и отдельными колёсами. Пять первых не урезаны: треугольники, салон и текстуры остаются как у автора. Десять — **CC BY 4.0**, а Subaru Impreza — **CC BY-NC 4.0**: её нельзя использовать, если игра станет коммерческой. Атрибуции обязательны:

| Файл | Модель | Автор | Лицензия | Итог |
|---|---|---|---|---|
| `car_uaz469.glb` | [U469](https://sketchfab.com/3d-models/u469-b5a9f983a5a143f2a6994e083ef2b867) — УАЗ-469, армейский, потёртый, тент | buh | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 2,0 МБ, 49 тыс. трис, 7 вызовов |
| `car_vaz2107.glb` | [Lada 2107](https://sketchfab.com/3d-models/lada-2107-55bd23c141284e758e4eacc01df14037) — ВАЗ-2107, серебристый, с салоном | Aslan | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 2,8 МБ, 107 тыс. трис, 21 вызов |
| `car_gaz24.glb` | [GAZ 24 Volga](https://sketchfab.com/3d-models/gaz-24-volga-19074d0e6287462ea5e2be3e0a115665) — Волга ГАЗ-24, зелёная, с салоном | maxdragonn | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 1,4 МБ, 36 тыс. трис, 25 вызовов |
| `car_e39.glb` | [BMW E39 Free](https://sketchfab.com/3d-models/bmw-e39-free-531a5a93da5d493d9918eb36f011c20d) — BMW M5 E39, красный, салон в бежевой коже | Black Snow | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 2,0 МБ, 287 тыс. трис на экране (239 тыс. в файле: одинаковые диски хранятся один раз), 15 вызовов |
| `car_e60.glb` | [2009 BMW M5](https://sketchfab.com/3d-models/2009-bmw-m5-f4e5d063bbd9473c89b5fc5f17283982) — BMW M5 E60, синий, с подробным салоном без ремня безопасности | lostbobcat4952812 | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 3,7 МБ, 270 тыс. трис, 33 вызова |
| `car_m3.glb` | [2010 BMW M3 (E92)](https://sketchfab.com/3d-models/2010-bmw-m3-e92-1b61f48d5ebc4d9d94ac5f76ef1aede4) — BMW M3 E92, синее купе с карбоновой крышей и антикрылом, с салоном, четыре места | ilvskf | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 2,7 МБ, 287 тыс. трис, 15 вызовов (у автора 37 МБ, 968 тыс. трис, 327 мешей) |
| `car_quattro.glb` | [1980 Audi Ur Quattro](https://sketchfab.com/3d-models/1980-audi-ur-quattro-b9ccdd8ddc154ee99ab153794042fd07) — раллийная Audi Quattro, каркас безопасности, два места | Robert Doman | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 1,3 МБ, 149 тыс. трис, 13 вызовов |
| `car_impreza.glb` | [Rally Car](https://sketchfab.com/3d-models/rally-car-e0dfd3b6d19947df85002fd8de0a3a02) — раллийная Subaru Impreza, белая, с салоном, два места | SpatialNeglect | [CC-BY-NC-4.0](http://creativecommons.org/licenses/by-nc/4.0/) | 3,8 МБ, 135 тыс. трис, 22 вызова |
| `car_outlander.glb` | [Outlander quad bike](https://sketchfab.com/3d-models/outlander-quad-bike-068e9e38826b4a4aab4fa9a8f3e6c2f5) — квадроцикл, красный | Mariks14 | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 1,4 МБ, 149 тыс. трис, 7 вызовов |
| `car_niva.glb` | [Lada Niva](https://sketchfab.com/3d-models/lada-niva-26ebf5872bce4ff4ad2baee41882d6b2) — ВАЗ-2121 «Нива», старая, с ржавчиной, с салоном | Greg McKechnie | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 3,5 МБ, 72 тыс. трис, 10 вызовов |
| `car_niva1600.glb` | [Lada NIVA (1600)](https://sketchfab.com/3d-models/lada-niva-1600-2c50095886bd4b679f06b3d85225b999) — «Нива» 1600, песочная, с полосами 4x4, без груза автора на крыше | zhe_kan | [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) | 1,4 МБ, 97 тыс. трис, 14 вызовов (у автора 32 МБ, 530 тыс. трис) |

This work is based on "U469" (https://sketchfab.com/3d-models/u469-b5a9f983a5a143f2a6994e083ef2b867) by buh (https://sketchfab.com/buh-late) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "Lada 2107" (https://sketchfab.com/3d-models/lada-2107-55bd23c141284e758e4eacc01df14037) by Aslan (https://sketchfab.com/Aslan_) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "GAZ 24 Volga" (https://sketchfab.com/3d-models/gaz-24-volga-19074d0e6287462ea5e2be3e0a115665) by maxdragonn (https://sketchfab.com/maxdragon) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "BMW E39 Free" (https://sketchfab.com/3d-models/bmw-e39-free-531a5a93da5d493d9918eb36f011c20d) by Black Snow (https://sketchfab.com/BlackSnow02) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "2009 BMW M5" (https://sketchfab.com/3d-models/2009-bmw-m5-f4e5d063bbd9473c89b5fc5f17283982) by lostbobcat4952812 (https://sketchfab.com/lostbobcat4952812) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "2010 BMW M3 (E92)" (https://sketchfab.com/3d-models/2010-bmw-m3-e92-1b61f48d5ebc4d9d94ac5f76ef1aede4) by ilvskf (https://sketchfab.com/ilvskf) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "1980 Audi Ur Quattro" (https://sketchfab.com/3d-models/1980-audi-ur-quattro-b9ccdd8ddc154ee99ab153794042fd07) by Robert Doman (https://sketchfab.com/RDoman) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "Rally Car" (https://sketchfab.com/3d-models/rally-car-e0dfd3b6d19947df85002fd8de0a3a02) by SpatialNeglect (https://sketchfab.com/jeandiz) licensed under CC-BY-NC-4.0 (http://creativecommons.org/licenses/by-nc/4.0/).

This work is based on "Outlander quad bike" (https://sketchfab.com/3d-models/outlander-quad-bike-068e9e38826b4a4aab4fa9a8f3e6c2f5) by Mariks14 (https://sketchfab.com/Mariks14) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "Lada Niva" (https://sketchfab.com/3d-models/lada-niva-26ebf5872bce4ff4ad2baee41882d6b2) by Greg McKechnie (https://sketchfab.com/mckechniegreg6) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

This work is based on "Lada NIVA (1600)" (https://sketchfab.com/3d-models/lada-niva-1600-2c50095886bd4b679f06b3d85225b999) by zhe_kan (https://sketchfab.com/zhe_kan) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

Собирает [tools/car.mjs](../tools/car.mjs): `node tools/car.mjs [.claude/car-src] [uaz469|vaz2107|gaz24|e39|e60|m3|quattro|impreza|outlander|niva|niva1600|all]`, исходники — `scene.gltf` в подпапках `uaz469/`, `vaz2107/`, `gaz24/`, `e39/`, `e60/`, `quattro/`, `impreza/`, `outlander/`, `niva/`, `niva1600/`, у M3 — `m3/scene.glb` (файл из `source/` архива) (скачивание — `node tools/sf-dl.mjs <uid> <zip> gltf`, uid в шапке скрипта). Что делает:

- **оси города**: метры, нос вдоль +x, верх +y, сторона водителя (левая) −z, низ шин на y = 0, середина колёсной базы и колеи в начале координат. Масштаб берётся из настоящей колёсной базы (УАЗ 2,38 м, ВАЗ 2,424 м, Волга 2,80 м, E39 2,83 м, E60 2,888 м), а не из длины; длина вышла 4,02 / 4,14 / 4,80 м (по паспорту 4,025 / 4,145 / 4,735);
- **узлы**: `car` → `body` (всё неподвижное, слито по материалам), `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr` (шина, диск, колпак, тормоз; узел стоит в ступице: качение — поворот вокруг локальной z, руление передней пары — вокруг y), `steer` (руль со спицами у ВАЗа и Волги, узел в ступице руля; у УАЗа руль слит с салоном и отдельно не крутится). Колесо — всё, что лежит внутри диска шины и отцентровано по ступице;
- **размеры для кода езды** — в extras узла `car` (в three.js это `userData`): `length`, `width` (вместе с зеркалами), `height`, `box`, `wheelbase`, `track`, `wheelR`, `hubs` (четыре ступицы), `steerHub`, `steerAxis`;
- **материалы**: `KHR_materials_transmission` (стекло Волги — в three.js это лишний рендер всей сцены), specular и clearcoat сняты, стекло — обычное полупрозрачное; материалы без текстур слиты в палитру, детали каждого узла — в один меш на материал (у Волги было 136 мешей и 400 вызовов отрисовки, стало 25);
- **E60**: отдельный ремень безопасности (`RightSetabelt1Mtl`) убран вместе с его картами base и normal: это уменьшило GLB с 5,06 до 3,84 МБ; остальные детали салона и кузова сохранены. Ступицы и рычаги подвески были покрашены служебными цветами автора (розовый, фиолетовый, оранжевый) — они стали тёмной сталью (`metal` в `CFG`); подсветка (emissive) осталась только у приборки и дневных огней, эмблемы, строчка и винты ночью больше не светятся (`glow`). Руль у E60 слит с салоном в общие меши по материалам, поэтому он не поворачивается; у E39 руль отдельный и крутится.
- **M3 E92**: у автора миллион треугольников и 109 мелких материалов. Детали, лежащие дважды на одном месте, оставлены по разу (`once`); подвеска под днищем, служебные слои подсветки и вторые стёкла убраны (`drop`, `dropNode`); картинки одного ровного цвета заменены этим цветом (`flat`), чёрные «металлы» стали лаком и пластиком (`dull`), приборы, значки, кнопки, шины и тормозные диски сложены в один атлас 2048 px (`atlas`). Каждая деталь упрощена с учётом нормалей (`slim`), поэтому блики на кузове не изломаны. Вышло 5 материалов и 15 вызовов отрисовки;
- **Quattro**: колёса и руль у автора слиты с кузовом по материалам. Скрипт режет такие меши на связные куски (`split`), колёса собирает по четырём углам машины (`corners`), руль берёт по номерам кусков;
- **Impreza**: экипаж, блокнот штурмана и ремни убраны; суппорты и пружины, которых почти не видно, прорежены (`thin`); в 2048 px оставлены только главные карты (`fine`), остальные — 1024 и 512 px;
- **квадроцикл**: вместо руля — `bars`: ось колонки и точка на ней заданы числами, узел `steer` — руль с ручками и рычагами;
- **«Нива» ВАЗ-2121**: у автора она песочная с синими дверью и задней дверцей. Краска сведена к одному светлому цвету (`wash` в [tools/car-paint.mjs](../tools/car-paint.mjs)), ржавчина, грязь и царапины остались; тени в складках ушли в картинку цвета;
- **«Нива» 1600**: багажник, палатка, канистры, запаска на крыше, люстра и прочий груз автора убраны (`dropNode`), мелкие материалы собраны в одну картинку (`atlas`), колёса, дворники и буквы упрощены (`slim`), немецкий номер заменён латвийским DP-1600 (`plate`);
- **краска**: у ВАЗ-2107, Волги, УАЗа, квадроцикла и обеих «Нив» отмечено, где лежит краска, чтобы машины города были разных цветов ([«Цвета»](../docs/game.md#цвета-машин-города));
- **нормали**, смотревшие против обхода граней, развёрнуты (у Волги правая задняя дверь блестела серым вместо зелёного — 16 таких деталей);
- текстуры WebP: цвет и нормали до 2048 px, остальное до 1024 px; геометрия — `EXT_meshopt_compression`.

Их грузят гараж ([src/game/garage-view.js](../src/game/garage-view.js)) и езда в бою ([src/game/vehicles.js](../src/game/vehicles.js), см. [«Езда на машинах гаража»](../docs/game.md#езда-на-машинах-гаража)): модель грузится, когда машина появилась в бою, колёса крутятся и поворачиваются по узлам `wheel_*`, руль — по `steer`. Размеры кузова и место водителя для физики, пуль и наезда — `CAR_SPEC` в [server/vehicles.mjs](../server/vehicles.mjs), сняты с тех же моделей.

## Предметы (`item_*.glb`)

Все пять — **CC-BY-4.0** со Sketchfab, атрибуция обязательна:

| Файл | Что | Откуда |
|---|---|---|
| `item_ammo.glb` | ящик патронов: советский деревянный ящик с трафаретной маркировкой, замками и ручками (крышка закрыта) | [Soviet Weapons Ammo Crate Box Animated Low Poly](https://sketchfab.com/3d-models/soviet-weapons-ammo-crate-box-animated-low-poly-e8566467ba3f4dffb686a669add07b3f), автор [lil_bentley](https://sketchfab.com/lil_bentley) |
| `item_nade.glb` | граната M67 в сборе: чека, кольцо и рычаг на месте, жёлтая маркировка корпуса | [M67](https://sketchfab.com/3d-models/m67-52dc34ff97984927b0322326e3171467), автор [Firewarden](https://sketchfab.com/Firewarden) |
| `item_med.glb` | аптечка: белый кейс с красным крестом и чёрной ручкой | [Medical Kit](https://sketchfab.com/3d-models/medical-kit-1c5c0905f9f34b939309cff3ecd00870), автор [tediuminteractive](https://sketchfab.com/tediuminteractive) |
| `item_smoke.glb` | дымовая граната M18: оливковый цилиндр с маркировкой SMOKE, рычаг и кольцо на месте | [M18 Smoke Grenade](https://sketchfab.com/3d-models/m18-smoke-grenade-6dbb48151a9147b4830aa7bf55fc8282), автор [RedRogueXIII](https://sketchfab.com/RedRogueXIII) |
| `item_napalm.glb` | напалм: зажигательная граната AN-M14 (красный цилиндр с рычагом, как в CS2) | [Incendiary grenade](https://sketchfab.com/3d-models/incendiary-grenade-0043414960304fa58e83a7cd4caeae36), автор [davidthe19th](https://sketchfab.com/davidthe19th) (The Blyat man) |

This work is based on "Soviet Weapons Ammo Crate Box Animated Low Poly" by lil_bentley, "M67" by Firewarden, "Medical Kit" by tediuminteractive, "M18 Smoke Grenade" by RedRogueXIII and "Incendiary grenade" by davidthe19th (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собираются [tools/items.mjs](../tools/items.mjs): у гранаты в сцене две копии (одна с вынутой чекой) — берётся собранная; у ящика удалена анимация открытия крышки; вершины запекаются в мировые координаты и сливаются по материалу, модель центрируется (дно в y=0) и нормируется в метры (ящик 0.55 м по длине, граната 0.2 м в высоту, аптечка 0.26 м, дымовая 0.29 м, напалм 0.3 м — вдвое крупнее настоящих, как и M67); лежащий вдоль Z исходник напалма ставится вертикально (`tilt`); краска исходника напалма лежит в `KHR_materials_pbrSpecularGlossiness` (diffuseTexture) — конвейер берёт её как baseColor, glossiness переводит в roughness; текстуры жмутся в WebP (1024 px), геометрия — `EXT_meshopt_compression`. `ONLY=smoke,napalm` собирает только названные виды. Итог: ящик 0.40 МБ / 6.0 тыс. треугольников, граната 0.29 МБ / 5.0 тыс., аптечка 0.08 МБ / 1.6 тыс., дымовая 0.12 МБ / 2.5 тыс., напалм 0.14 МБ / 11.1 тыс.

Загружаются один раз в [src/game/props.js](../src/game/props.js) и клонируются на каждый предмет на карте ([src/game/inventory.js](../src/game/inventory.js)) и на летящую гранату ([src/game/nades.js](../src/game/nades.js)); пока модель едет, рисуется прежний фолбэк из боксов. Проверка без экрана — [tools/shot-items.mjs](../tools/shot-items.mjs).

## Прицелы (`item_sight.glb`, `item_mro.glb`, `item_optic.glb`)

Все три — **CC-BY-4.0** со Sketchfab, атрибуция обязательна:

| Файл | Что | Откуда |
|---|---|---|
| `item_sight.glb` | открытый коллиматор Holosun 510C: тонкая рамка над низким корпусом, солнечная панель, маркировка HOLOSUN | [Collimator Sight Holosun 3D Model](https://sketchfab.com/3d-models/collimator-sight-holosun-3d-model-e287e52d07a843799fa57a541630a487), автор [seahamster_art](https://sketchfab.com/seahamster_art) |
| `item_mro.glb` | коллиматор-трубка Trijicon MRO на высоком кронштейне, барабанчик сверху | [Trijicon MRO Compatible Reflex Sight](https://sketchfab.com/3d-models/trijicon-mro-compatible-reflex-sight-fd0494a607074e89b2676ad87d12ea8c), автор [aleksfotoart](https://sketchfab.com/aleksfotoart) |
| `item_optic.glb` | оптический прицел 8x Night-Force: длинная труба, нумерованные барабанчики поправок, кольца крепления, просветлённая линза объектива | [Night-Force Scope](https://sketchfab.com/3d-models/night-force-scope-8348839d996f4cf9a7443f92b92d10c8), автор [Steven Janes](https://sketchfab.com/Ebethrone) |

This work is based on "Collimator Sight Holosun 3D Model" by seahamster_art, "Trijicon MRO Compatible Reflex Sight" by aleksfotoart and "Night-Force Scope" by Steven Janes (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собираются [tools/sights.mjs](../tools/sights.mjs) (`ONLY=sight,mro` — только названные) тем же конвейером, что и предметы: вершины запекаются в мировые координаты с поворотом на игровую конвенцию (смотрит вдоль +z, верх +y, низ крепления в y=0, центр по x/z), сливаются по материалу; текстуры WebP 1024 px, геометрия `EXT_meshopt_compression`. Размер настоящий: 510C 8,3 × 5,8 × 4,4 см, MRO 6,6 × 8,1 × 4,4 см (длина, высота, ширина), оптика 36 см; лежащий на карте коллиматор рисуется вдвое крупнее, как гранаты (`fillBody` в [src/game/inventory.js](../src/game/inventory.js)). До 24.12.2026 на месте коллиматора стоял EOTech EXPS3 длиной 16 см, в 1,6 раза больше настоящего и батарейным отсеком к лицу.

У обоих коллиматоров стекло в исходнике непрозрачное, частью общей текстуры: узел `szybka` у 510C и плоские грани в плоскостях линз у MRO конвейер выносит в отдельный материал `lens` (BLEND, альфа 0.14), иначе сквозь прицел не видно. У MRO убрана планка Пикатинни и вдвое сокращены треугольники. Итог: 510C 0,18 МБ / 1,0 тыс. треугольников, MRO 0,30 МБ / 6,1 тыс., оптика 0,29 МБ / 7,4 тыс. Красную точку рисует страница (`#mpDot`). Середина окна каждого коллиматора и расстояние от глаза до него в прицеливании — `DOT_VIEW` в [src/game/viewmodel.js](../src/game/viewmodel.js).

## Ножи (`item_knife0…3.glb`)

Четыре ножа, выбранные владельцем 30.12.2026. Все **CC-BY-4.0** со Sketchfab, атрибуция обязательна:

| Файл | Что | Откуда |
|---|---|---|
| `item_knife0.glb` | штык-нож АКМ (6Х4) | [AKM Type II Bayonet](https://sketchfab.com/3d-models/akm-type-ii-bayonet-70c48bcf87e34ee8abf26d838cec3457), автор [3D-Models-Geek](https://sketchfab.com/3D-Models-Geek) |
| `item_knife1.glb` | штык-нож M9 | [M9 Bayonet knife](https://sketchfab.com/3d-models/m9-bayonet-knife-eb61a59f65e449d2a2eabbaef76a4a43), автор [Michael Karel](https://sketchfab.com/michaelkarel) |
| `item_knife2.glb` | финка НР-40 | [Red Army Knife](https://sketchfab.com/3d-models/red-army-knife-4e878f4ce94b4a858ac87fe76e0a28de), автор [tnnv](https://sketchfab.com/tnnv) |
| `item_knife3.glb` | керамбит | [Karambit](https://sketchfab.com/3d-models/karambit-dfd7606f189a413681305a39b8841ce8), автор [Diamonddogkz](https://sketchfab.com/Diamonddogkz) |

This work is based on "AKM Type II Bayonet" by 3D-Models-Geek, "M9 Bayonet knife" by Michael Karel, "Red Army Knife" by tnnv and "Karambit" by Diamonddogkz (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собираются [tools/knife.mjs](../tools/knife.mjs): середина рукояти в начале координат, клинок вдоль +z, обух вверх (+y), метры. Ножны и кобура убраны, красный пластик АКМ затонирован в бакелит, текстуры WebP 1024 px, геометрия сжата meshopt. Позы рук считаются от этой же системы координат ([src/game/knife-pose.js](../src/game/knife-pose.js)).

## Груз (`cargo.glb`)

**CC-BY-4.0** со Sketchfab, атрибуция обязательна:

| Файл | Что | Откуда |
|---|---|---|
| `cargo.glb` | ящик снабжения на деревянном поддоне под крылом парашюта: зелёный ящик с трафаретом SUPPLIES, ремни, белые стропы и купол | [Supply drop with parashute](https://sketchfab.com/3d-models/supply-drop-with-parashute-9d507612169a421db08833fa4646c72e), автор [hatorya](https://sketchfab.com/hatorya) |

This work is based on "Supply drop with parashute" by hatorya (Sketchfab), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/).

Собирается [tools/cargo.mjs](../tools/cargo.mjs) тем же конвейером, что и предметы: исходник — 627 воксельных кубов в трёх материалах, `material_0` — купол и стропы, остальные — ящик с поддоном. Две группы запекаются в мировые координаты и сливаются по материалу в **два именованных узла, `crate` и `chute`**: страница складывает купол на ящик при приземлении, масштабируя узел `chute` ([src/game/cargo.js](../src/game/cargo.js)). Ящик центрируется (дно в y=0, x/z по центру ящика — купол свисает за него) и нормируется так, что ящик стоит 1,35 м, купол наверху ~3 м; alphaMode MASK воксельных текстур сохраняется, текстуры WebP 1024 px, геометрия `EXT_meshopt_compression`. Итог: 0,12 МБ / 5,6 тыс. треугольников. Загружается в [src/game/props.js](../src/game/props.js) (`prop('cargo')`), пока файл не приехал — фолбэк из боксов. Исходник качается `node tools/sf-dl.mjs 9d507612169a421db08833fa4646c72e .claude/cargo-src/hatorya.zip gltf` и распаковывается в `.claude/cargo-src/hatorya` (gitignored); для скачивания нужен аккаунт и его API-токен.

## FPV-дрон камикадзе (`drone.glb`)

**CC-BY-4.0** со Sketchfab, атрибуция обязательна:

| Файл | Что | Откуда |
|---|---|---|
| `drone.glb` | FPV-дрон камикадзе ивента «Горячие небеса»: рама с четырьмя моторами, аккумулятор, снизу примотана боевая часть | [FPV kamikaze drone Low-poly](https://sketchfab.com/3d-models/fpv-kamikaze-drone-low-poly-87f5bbb5b08641b782bc084ddd4082a7), автор [Kvasovich](https://sketchfab.com/Kvasovich) |

This work is based on "FPV kamikaze drone Low-poly" (https://sketchfab.com/3d-models/fpv-kamikaze-drone-low-poly-87f5bbb5b08641b782bc084ddd4082a7) by Kvasovich (https://sketchfab.com/Kvasovich) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

Собирается [tools/drone.mjs](../tools/drone.mjs) тем же конвейером, что и предметы: четыре винта отделяются в узлы `prop0`…`prop3` с осью на своём моторе (страница крутит их), остальное — узел `body`; нос вдоль +z, 0,5 м между моторами по диагонали. Итог: 0,42 МБ / 24,5 тыс. треугольников. В полёте дрон рисуется в 1,4 раза крупнее (`SIZE` в [src/game/drones.js](../src/game/drones.js)), чтобы его было видно на фоне неба.

## Общественный транспорт (`transit/`)

Свои модели, без чужих файлов: пять трамваев, Scania Citywide (12 м и сочленённый), междугородний автобус и дизель-поезд. Описаны кодом в [tools/transit/](../tools/transit/), собираются `node tools/transit/build.mjs`. В `<имя>.glb` — полная модель (`near` — кузов с салоном, `glass` — стёкла), в `far.glb` — лёгкие модели всего парка. Текстур в файлах нет: цвет, вид и подвижная часть записаны в вершинах. Подробно — [docs/city-streets.md](../docs/city-streets.md#модели-транспорта).
