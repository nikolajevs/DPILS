/* The hedges of OpenStreetMap (barrier=hedge, none of them tagged further) as the street photos show them, for
   tools/city-fences.js (YARDS.hedges): way id → [kind, height, width] in metres. The kinds, as src/landmarks/hedges.js
   draws them:
   - clip: clipped flat-topped (privet, hawthorn, spiraea), dense small leaves — the parks along the paths, the squares;
   - free: a row of shrubs grown free (lilac, mock orange, dogwood), lumpy, a lighter green, taller;
   - conifer: a row of junipers or thujas, dark blue-green, the top a bump to each plant;
   - bush: round clipped shrubs in a row, low, each its own ball.
   The comments: the Mapillary frames (year) and what they show. A way without photos: clip 1.1 m high and 0.8 m wide,
   in a park 1.05 m (as the parks drew them before). */
'use strict';
module.exports = {
  // the fortress
  1236719529: ['clip', 1.0, 0.8],   // 2174392249663021 (2025): light green, clipped, behind a low rubble wall
  1001209071: ['conifer', 0.9, 1.0],   // 1350836578617845 (2020): junipers along the barracks, a cobbled lane
  1001209072: ['conifer', 0.9, 1.0],   // 166313925494028 (2020): the same row
  1001209073: ['conifer', 0.9, 1.0],   // 2595565547413628 (2020): the same row on the far side
  1001209070: ['free', 1.0, 0.9],   // 848158135777741 (2021): bare shrubs at the foot of the wall
  1001209074: ['free', 1.0, 0.9],   // 480099746542964 (2021): the same
  842441059: ['bush', 0.55, 0.6],   // 683409777654142 (2025): a row of round clipped shrubs in front of the barracks
  842441061: ['bush', 0.55, 0.6],   // 627504200303766 (2025): the same row
  842441063: ['bush', 0.55, 0.6],   // 1935561746982626 (2025): the same row
  794304024: ['bush', 0.6, 0.6],   // 1232754027882281 (2024): the same row round the corner
  794304025: ['bush', 0.6, 0.65],   // 716740844135612 (2025): round shrubs by the corner of the barracks
  794304026: ['bush', 0.6, 0.65],   // 1219355793257735 (2025): the same row
  // the square in the middle of the fortress: groups of shrubs grown free round the circle, some gone (2020)
  710673989: ['free', 1.8, 1.6],   // 483206003014510: big lush shrubs
  710673990: ['free', 1.6, 1.4],   // 825164485099599
  710673991: ['free', 1.5, 1.4],   // 473531717197093
  710673992: ['free', 2.0, 1.6],   // 1473443712826155: tall, behind the benches
  710673993: ['free', 1.4, 1.3],   // 480344116605963: a round shrub
  710673994: ['free', 1.2, 1.2],   // 490614528808452
  710673995: ['free', 1.0, 1.1],   // 301472864960918: low spiraea
  710673996: ['free', 1.4, 1.3],   // 533073531035269
  710673997: ['free', 1.4, 1.3],   // 222321595995491
  710673998: ['free', 1.6, 1.4],   // 979576686184250: lush, by the path
  710673999: ['free', 1.2, 1.2],   // 529058234776584: a round shrub
  710674000: ['free', 1.8, 1.5],   // 854722528415811: one big shrub
  710674001: ['free', 1.2, 1.2], 710674002: ['free', 1.2, 1.2], 710674003: ['free', 1.2, 1.2], 710674004: ['free', 1.2, 1.2],
  710674005: ['free', 1.2, 1.2], 710674006: ['free', 1.2, 1.2], 710674007: ['free', 1.2, 1.2], 710674009: ['free', 1.2, 1.2],
  710674010: ['free', 1.0, 1.1], 710674008: ['free', 1.2, 1.2],   // the frames show low shrubs far off, or none
  710674011: ['free', 1.0, 1.1],   // 1962586673889144: low shrubs
  710674012: ['free', 0.8, 1.0],   // 777211612939248: low shrubs
  // Centrālais parks: clipped hedges along the paved alleys, tall ones on the stone wall of the alley
  1305444751: ['clip', 1.2, 0.9],   // 139285774888418 (2020)
  1305444757: ['clip', 1.0, 0.9],   // 510737270054252 (2020): with round clipped shrubs
  1305444758: ['clip', 1.3, 1.0],   // 1135036173661888 (2020)
  1305444759: ['clip', 1.6, 1.0],   // 807475790202964 (2020): behind the stone wall
  1305444760: ['clip', 1.3, 1.0],   // 489794032130221 (2020)
  1305444761: ['clip', 1.0, 0.9],   // 313984820166603 (2020): by the playground
  1305444762: ['clip', 1.2, 0.9],   // 293246149010320 (2020)
  1305444763: ['clip', 1.1, 0.9],   // 228983868984721 (2020): the corner of two alleys
  1028094475: ['bush', 1.0, 1.1],   // 775045609879101 (2020): round clipped shrubs by the playground
  1028094476: ['clip', 1.1, 0.9],   // 1457800927903561 (2020)
  1028094477: ['clip', 1.1, 0.9],   // 271995851280262 (2020)
  1306258191: ['clip', 1.7, 1.0],   // 389502835592674 (2020): on the stone wall of the alley
  1306258197: ['clip', 1.8, 1.0],   // 285886806498056 (2020): the same, along the promenade
  1306258200: ['clip', 1.8, 1.0],   // 495170165261299 (2020): the same
  // the grounds of the university, Parādes iela 1
  856445806: ['clip', 1.0, 0.9],   // 139398031459783 (2020): dark green, both sides of the path
  856445811: ['clip', 1.0, 0.9],   // 307271514191850 (2020)
  856445814: ['clip', 0.9, 0.8],   // 836225506982905 (2020): along the paving
  856445815: ['clip', 0.8, 0.8],   // 8537589552996183 (2024): low, by the car park
  856445817: ['clip', 0.8, 0.8],   // 2882183935279166 (2024): the same
  // elsewhere
  1303593854: ['conifer', 1.6, 1.0],   // 281820580273602 (2020): young junipers along the pavement, Cietokšņa iela
  901238528: ['free', 2.4, 1.6],   // 324930083113965 (2022): a row of shrubs and young trees along the path
  1304420701: ['free', 2.6, 1.8],   // 344033297286825 (2021): big shrubs over the retaining wall of the car park
  891698693: ['free', 2.0, 1.6],   // 1223234641418822 (2020): a big shrub on the island of the pedestrian street
  873108705: ['bush', 0.9, 1.0],   // 1340030853063263 (2020): shrubs in front of the block of flats
  873108706: ['bush', 0.9, 1.0],   // 269763638170053 (2020): the same
  1210066683: ['clip', 0.8, 0.8],   // 153795133375369 (2016): low, behind the white railing
  1210066684: ['clip', 0.8, 0.8],   // 138688988288540 (2016): the same
  859735045: ['clip', 0.7, 0.8],   // 4347683745262317 (2020): low, on the strip by the street
};
