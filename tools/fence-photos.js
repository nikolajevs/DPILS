/* The fences and walls of OpenStreetMap as the street photos of Mapillary show them (2015–2025, CC BY-SA; the image id
   and the year beside each), for tools/industry-fences.js and tools/city-fences.js: way id → [kind, height, colour,
   pier, plinth], the trailing ones left out where the photo shows none.
   - kind: panel (Soviet concrete panels with rhombs), slab (smooth concrete panels between pilasters), euro (cast
     concrete sections with a pattern), plaster (a rendered wall), brick, block (split-face blocks), stone; sheet
     (profiled metal sheet), boards (close boards, upright), slats (horizontal boards), pickets (spaced pickets or metal
     pickets), bars (steel bars, a railing), weld (welded wire panels), chain (chain-link), mesh (chain-link with barbed
     wire on arms), rail (post and rail);
   - colour: the paint of the infill (#rrggbb); none for the kinds whose texture has its own (panel, slab, euro, brick,
     stone);
   - pier: [material, colour] of the piers between the bays: brick, stone, block or plaster (a rendered pier);
   - plinth: [height, material, colour] of the low wall the infill stands on.
   Read off frames that face the fence, from the Mapillary API v4 (images in a box round the way, the frames whose
   camera looks at it). Where the photos show no fence (bushes, night, a field) the way is not listed: its kind comes
   from its tags and its surroundings. */
'use strict';
module.exports = {
  // the industrial grounds, earlier: kind only
  1060315814: ['panel', 2.5],   // 321003319404726: grey panels 2.5 m along the footway
  868731200: ['panel', 2.5],    // 2588050374820897: panels by the tram depot
  804454218: ['bars', 1.8, '#b9bdbd'],   // 1567211773485029: light steel bars on the corner
  1081850720: ['bars', 1.8], 1081850721: ['bars', 1.8], 1083007526: ['bars', 1.8],   // Naftas bāze: 4064626260297200, 3225982101052750, 1243899416146186
  368642580: ['bars', 1.8, '#3f5f8a'],   // 135076192484321: blue steel bars and gate
  // the rest of the city, December 2026
  969859021: ['chain', 1.5, '#3d4a3a', ['brick']],   // 1194979947621436 (2020): old green wire mesh on concrete posts, brick piers
  372451755: ['boards', 1.5, '#8d8a80'],   // 761761661695783 (2022): private street Čerepova, grey boards
  1060315815: ['panel', 2.3],   // 200629238559647 (2021): concrete panels by the footway
  1060315812: ['panel', 2.2],   // 572040717095740 (2021): concrete panels
  904490006: ['bars', 1.6, '#2f5d3a'],   // 2160454010996184 (2024): Priedīte green bars
  108505984: ['slab', 2.4],   // 970797903715000 (2020): hospital smooth concrete panels, stained
  804454219: ['slab', 2.6],   // 187880606540682 (2020): smooth concrete panels with pilasters
  836636765: ['bars', 1.1, '#b9bdbd'],   // 1482578855813495 (2023): railing on the dam top
  372169372: ['slab', 2.5],   // 201075841842097 (2020): concrete panels
  846231242: ['panel', 2],   // 535350134140407 (2020): concrete panels
  1308278099: ['weld', 1.6, '#2f5d3a'],   // 1022391275964306 (2024): Stropu beach
  367780122: ['weld', 1.8, '#2b2b2b'],   // 528538111484541 (2021): dark welded panels, far
  929038607: ['bars', 1.5, '#cfd2d0', ['plaster', '#ecebe6']],   // 2314401372025358 (2022): church -179,1324
  805714758: ['slab', 2.5],   // 509568646852312 (2020): smooth panels pilasters
  1078796319: ['weld', 1.8, '#2f5d3a'],   // 374344937633857 (2021): hospital
  968881488: ['bars', 1.1, '#ecebe6'],   // 1579124053068333 (2025): church Luther, low white rails
  804390375: ['plaster', 2.4, '#c9c6bd'],   // 309497834218716 (2020): smooth monolithic wall
  1006461313: ['chain', 2],   // 948610019267081 (2021): car park, behind cars (chain-link by the tags)
  108505996: ['slab', 2.6],   // 1366212063787846 (2022): panels with pilasters
  1506964815: ['bars', 1.1, '#a9aeae'],   // 296038478670949 (2020): galvanised railing on the dam promenade 
  372022353: ['pickets', 1.3, '#5b3424'],   // 201677972189363 (2022): private Rugeli
  805632586: ['chain', 1.8],   // 524270928601129 (2021): chain-link in the wood (tags)
  1133929646: ['chain', 1.6, '#7d8279'],   // 802885987018523 (2020): sparse posts old wire, industry
  1053675860: ['boards', 1.6, '#5b3424', ['brick']],   // 4134085233516936 (2025): brown boards between brick piers
  1171697933: ['chain', 1.8],   // 4195011060590128 (2021): car park (chain-link by the tags)
  1211032511: ['chain', 1.8],   // 467339441219044 (2020): by the sports centre, in the wood (chain-link by the tags)
  1088412050: ['chain', 1.6, '#7a7f7a'],   // 126215953218572 (2022), 5265721736841837 (2022): rabitsa on metal posts
  409587315: ['boards', 1.7, '#5b3424', ['stone'], [0.5,'stone']],   // 325785155645726 (2020): church -1167,-1990
  884928641: ['weld', 2, '#2f5d3a'],   // 888746628439723 (2021): Latvijas Maiznieks green panels
  1353103132: ['euro', 2],   // 915286299323606 (2020): white brick-pattern concrete sections
  974825732: ['boards', 1.6, '#5b3424'],   // 493657685112070 (2020): hidden on the photos: by the tags
  1506964818: ['bars', 1.1, '#b9bdbd'],   // 991704635303626 (2023): railing on the dam
  1036869792: ['weld', 1.8, '#2f5d3a'],   // 1471094684268028 (2025): TB hospital
  804588187: ['bars', 1.6, '#2b2b2b'],   // 2289868134812843 (2025): church, hidden on the photos: by the tags
  980145594: ['bars', 1.8, '#2b2b2b', ['plaster','#ecebe6'], [0.5,'plaster','#ecebe6']],   // 1805241953010961 (2021): Orthodox cathedral
  979555108: ['pickets', 1.5, '#2e2a26'],   // 1237557431249297 (2025): dark boards along tram street
  175755393: ['plaster', 1, '#bdbab2'],   // 463787294852520 (2016): low concrete wall at ramp
  1078848188: ['weld', 1.5, '#9aa0a2'],   // 2347373218731803 (2021): hospital grey mesh on posts
  161652200: ['bars', 2, '#e8e8e4', null, [0.5,'plaster','#ecebe6']],   // 1098148357376581 (2020): white lattice at market/retail
  1081850718: ['plaster', 2, '#e6e4df'],   // 544616513819063 (2022): white wall with railing on top (Naftas)
  992467225: ['weld', 1.5, '#2f5d3a'],   // 452639549453835 (2021): dog park
  1059321573: ['slab', 2.5],   // 527458778762298 (2022): graffiti concrete panels wastewater
  980145593: ['plaster', 2.4, '#ecebe6', ['plaster','#ecebe6']],   // 507840503900606 (2020): church wall white
  372451791: ['sheet', 1.8, '#8e2f2a'],   // 628036331941822 (2022): red profiled sheet Čerepova
  177395268: ['sheet', 1.8, '#2b2a28', ['block','#d9c39a']],   // 1807186183331884 (2025): dark profiled sheet between yellow brick piers
  372451788: ['sheet', 1.8, '#5b3424', ['brick']],   // 469228758056803 (2022): Čerepova private
  922694480: ['bars', 1.8, '#b9bdbd', ['block','#d8cdb5'], [0.3,'block','#d8cdb5']],   // 213526027001067 (2020): car park (chain-link by the tags)
  372451792: ['sheet', 1.8, '#2f5d3a', null, [0.5,'stone']],   // 606403970898242 (2022): Čerepova private
  1353100879: ['weld', 2, '#2f5d3a'],   // 2187534618044318 (2020): green 3D panels
  722163289: ['chain', 1.8, '#8a8f8c'],   // 2966064293669686 (2021): garages
  968891108: ['sheet', 2.2, '#b8bab4'],   // 656265989861273 (2023): industry painted panels
  1073528246: ['sheet', 1.8, '#2e2b28'],   // 779336223263146 (2022): residential dark
  846231240: ['panel', 2],   // 967558823996449 (2020):
  1006461306: ['bars', 1.8, '#e6e6e2', ['block','#b9b4aa']],   // 152219800199351 (2020): PIK parking white bars
  970941538: ['bars', 1, '#2b2b2b'],   // 505281474039187 (2021), 370782568152604 (2022): low black fence by commercial building
  983273337: ['bars', 1.2, '#a9aeae'],   // 160843476053325 (2021): stadium railing
  922694489: ['slab', 2.4],   // 536474324026341 (2021): dark panels graffiti
  925376950: ['plaster', 2, '#b5b2aa'],   // 1089140753163841 (2025): grey concrete wall by the tags
  1278801113: ['sheet', 2, '#e0e0dc'],   // 1500826666928812 (2020): white profiled sheet
  1073528256: ['sheet', 1.8, '#2e2b28'],   // 757101031636734 (2020): dark far
  1073528286: ['pickets', 1.6, '#3a2e26'],   // 113749671034352 (2021): dark brown boards
  367778035: ['sheet', 2, '#dcd8cc'],   // 488896109025161 (2020): white/cream sheet
  1070664984: ['sheet', 2, '#5b2f22', ['plaster','#b9b6ae']],   // 902547423645769 (2020): brown sheet between rendered piers
  983273339: ['slab', 2.5],   // 463340514738681 (2021): stadium wall
  370355893: ['pickets', 1.5, '#b59a72'],   // 983530322341437 (2022): natural wood pickets by parking
  999838383: ['sheet', 2, '#2f5d3a'],   // 983242062478174 (2020): green sheet
  1071684912: ['slab', 2.3],   // 164033295726967 (2020): panels
  1073528209: ['sheet', 2.2, '#b9bcbc'],   // 1751423611886828 (2022): galvanised sheet
  1107534183: ['bars', 1.1],   // 148395560596103 (2020): hidden on the photos: by the tags
  1194776461: ['rail', 1, '#a9aeae'],   // 485243142807025 (2020): galvanised two-rail railing in yard
  1084666771: ['bars', 1.6, '#2b2b2b', ['plaster','#ecebe6'], [0.5,'plaster','#ecebe6']],   // 849811363978351 (2024): dark bars on a white plinth along the road
  1210066681: ['bars', 1.5, '#a9aeae'],   // 395901304809941 (2016): galvanised arched bars
  891698685: ['boards', 1.8, '#a8b48a', ['plaster','#b9b6ae'], [0.5,'plaster','#b9b6ae']],   // 370766447700467 (2016): pistachio boards
  1073528243: ['sheet', 1.8, '#7a3b2a'],   // 1250226975375715 (2020): terracotta far
  1058956975: ['block', 2, '#d8d2c2'],   // 382490739698314 (2020): light split-face blocks wall
  1073528241: ['sheet', 1.8, '#2e2b28'],   // 372775974134024 (2020): dark far
  837201819: ['plaster', 1, '#b8b5ad'],   // 972397830187595 (2021): low grey wall far
  1073528272: ['sheet', 2, '#5b3424', ['block','#a9a59c']],   // 478997636641778 (2016): brown sheet
  1070664985: ['bars', 2.1, '#2b2b2b', null, [1.6, 'block', '#9a958c']],   // 543071457077981 (2020): grey block wall
  1073528252: ['sheet', 1.8, '#3b3d3f'],   // 165521976049515 (2022): dark grey sheet
  1373644630: ['weld', 1.5, '#8f9494'],   // 1024618265059876 (2021): grey mesh
  1104734140: ['rail', 1, '#4b4f52'],   // 767700117268568 (2020): decorative path railing
  922694488: ['slab', 2.5],   // 2879497242364044 (2020): relief panels
  175755394: ['bars', 1.8, '#2b2b2b', ['brick']],   // 1731933464376114 (2025): dark bars between brick piers (Sakret)
  1058956974: ['bars', 1.6, '#2b2b2b'],   // 764237511125521 (2020): hidden on the photos: by the tags
  1073528262: ['sheet', 2, '#8a3f2a', ['block','#b9b4aa'], [0.5,'block','#b9b4aa']],   // 919288408927019 (2016): terracotta
  1373644628: ['bars', 1.2, '#a9aeae'],   // 178734961713659 (2023): railing on embankment
  1057433011: ['sheet', 2, '#7a3b2a'],   // 873568150032716 (2020): red-brown behind shrubs
  1023298564: ['bars', 1.3, '#2b2b2b'],   // 685845709408816 (2022): black bars yard
  1311367150: ['bars', 1.1, '#a9aeae'],   // 1863435947375480 (2023): railing on retaining wall at ramp
  804390374: ['slab', 2.5],   // 1117760918745401 (2020): mural wall
  983273338: ['brick', 2],   // 466564811103535 (2021): hidden on the photos: by the tags
  1193870233: ['rail', 1, '#5a6266'],   // 516673909356550 (2020): post and rail in a yard
  1193870232: ['rail', 1, '#6b7377'],   // 310599544023308 (2020): grey post and rail yard
  857877489: ['weld', 2, '#2a3530'],   // 1390548754653128 (2020): dark green 3D panels
  372451793: ['weld', 1.6, '#2f5d3a'],   // 391841066392469 (2022): Čerepova green panels
  983273330: ['slab', 2.6],   // 217786383492306 (2016): tall smooth wall
  1074356795: ['boards', 2, '#8d8a80'],   // 214385640242845 (2020): grey weathered boards
  983273345: ['slab', 2.8],   // 271314014738092 (2016): tall smooth wall
  1088412047: ['sheet', 2, '#4a2e22', ['block','#b9b4aa'], [0.6,'block','#b9b4aa']],   // 1022956518612844 (2022): brown sheet on block plinth
  1057189426: ['bars', 1.2, '#6b7377'],   // 229168025207255 (2020): concrete wall graffiti at path
  1194776460: ['rail', 1, '#c9cccc'],   // 790296831620064 (2020): white post and rail
  940280814: ['sheet', 1.8, '#4a2e22', ['block','#d9c39a']],   // 325065945644342 (2020): pickets with white posts
  1088412048: ['pickets', 1.8, '#4a2e22', ['block','#b9b4aa'], [0.5,'block','#b9b4aa']],   // 3118903738321601 (2022): metal pickets brown
  1177771665: ['sheet', 2, '#2c4a36'],   // 304386084614486 (2016): dark green sheet along sidewalk
  1094238844: ['chain', 1.8],   // 1668098404046663 (2024): hidden on the photos: by the tags
  1506964816: ['bars', 1.1, '#b9bdbd'],   // 178517684060624 (2020): railing on dam
  893794818: ['sheet', 2, '#6e2f24', ['brick']],   // 506442437370964 (2020): red-brown sheet
  804588186: ['bars', 1.8, '#2b2b2b', ['block','#b9b4aa'], [0.8,'block','#b9b4aa']],   // 423449758844106 (2020): dark bars on grey block plinth
  944077224: ['plaster', 2.5, '#e8e6de', ['plaster', '#e3c98f']],   // 1731871667015970 (2020): painted white brick wall with yellow pilasters
  876219376: ['rail', 0.8, '#6b4e36'],   // 239675071247919 (2020): log rail cycle path
  1014426901: ['bars', 1.6],   // 297432525256952 (2021): hidden on the photos: by the tags
  1074356798: ['sheet', 2, '#2c5a45'],   // 297238285394591 (2020): green sheet gate
  838248888: ['weld', 1.2, '#2a3530'],   // 160537199346306 (2020): playground
  1084666769: ['bars', 1.8, '#2b2622', ['block','#b9b4aa'], [0.6,'block','#b9b4aa']],   // 1196277598098279 (2024): dark bars on a block plinth
  999838379: ['sheet', 2, '#2d6b45'],   // 154830869928295 (2015): green corrugated
  1353100870: ['weld', 1.8, '#2a3530'],   // 1379421599090392 (2020): dark green panels
  916733938: ['chain', 1.5],   // 139723658174504 (2020): car park, hidden on the photos: by the tags
  1027370646: ['bars', 1.8, '#2b2b2b', ['brick'], [0.5,'brick']],   // 299500619140856 (2023): red brick
  1078848191: ['bars', 1.3, '#2b2b2b', ['brick']],   // 1242745696160958 (2020): hospital
  1138669486: ['boards', 1.8, '#7d776c'],   // 1949699408511883 (2020): old grey boards
  1104734136: ['rail', 0.9, '#a9aeae'],   // 1095296351194378 (2022): low galvanised barrier
  980373719: ['brick', 2],   // 4832847623410704 (2021): brick wall
  1307777432: ['bars', 2, '#dfe2e2'],   // 479023850018436 (2020): white bars (OSM: chain-link)
  977914605: ['boards', 1.8, '#3b2a20', ['brick']],   // 909760316236265 (2020): dark boards brick piers
  846231241: ['panel', 2],   // 805304003453739 (2020): concrete panels, far
  1353100874: ['weld', 2, '#2a3530'],   // 155389876539011 (2020): dark green panels
  1084059964: ['chain', 2.2, '#7a7f7a', null, [1.5, 'brick']],   // 400540890944955 (2020): Latgales alus
  966243652: ['slats', 2, '#7a4a32'],   // 1815212292357889 (2025): horizontal brown boards modern
  1491872632: ['bars', 1.6, '#2b2b2b'],   // 1546242375906499 (2023): hidden on the photos: by the tags
  977914612: ['boards', 2, '#2e2620', ['plaster','#b9b6ae'], [1,'plaster','#e2b98f']],   // 169319045105559 (2020): peach plinth dark boards
  1084666759: ['plaster', 2, '#e8d9a8', ['plaster','#ecebe6']],   // 1288581709234998 (2024): cream panels
  519857976: ['pickets', 1.5, '#6b3a26'],   // 398564388769712 (2022): pickets with white posts
  896259714: ['chain', 1.8, '#6b706c'],   // 1494535224216027 (2020): concrete panels, far
  1083007527: ['bars', 1, '#5b3a2a'],   // 1243899416146186 (2022): low rusty railing
  1506964814: ['bars', 1.1, '#b9bdbd'],   // 704578124810523 (2023): dam railing
  1104734141: ['rail', 1, '#a9aeae'],   // 495895311459389 (2020): pedestrian railing panels
  983273334: ['brick', 2],   // 823077101922679 (2021): stadium wall by the tags
  733906228: ['boards', 1.5, '#6e2f24'],   // 1105010848118926 (2025): red-brown far
  836891137: ['plaster', 2, '#c2683f'],   // 220520769575621 (2021): orange wall round parking
  1027370645: ['plaster', 2],   // 305977624240384 (2020): hidden on the photos: by the tags
  999838380: ['sheet', 2.4, '#2d6b45'],   // 185807620072549 (2015): green sheet
  1058956973: ['bars', 2, '#222222', ['stone'], [0.5,'stone']],   // 381265806508744 (2020): rock-face piers
  1073528221: ['sheet', 1.8, '#5b3424'],   // 608859564195199 (2022): brown
  1073528206: ['boards', 1.8, '#8d8a80'],   // 1030633700954333 (2022): grey boards
  1102894324: ['bars', 1.1, '#1f2224'],   // 307751764236005 (2020): black railing footbridge
  925376948: ['plaster', 2, '#e6e2d8'],   // 1048285747388307 (2025): white decorative wall (OSM: brick)
  1078848192: ['bars', 1.3, '#2b2b2b', ['brick']],   // 1107306196809265 (2022): hospital (as 1078848191)
  1415445448: ['weld', 1.2, '#2f5d3a'],   // 567191860941509 (2021): yard garden mesh
  913429595: ['sheet', 1.8, '#2e2b28'],   // 1171600943337225 (2021): dark far
  1088412046: ['weld', 1.5, '#2f5d3a'],   // 1060108858215887 (2022), 1041541216731541 (2022): green mesh rural
  1014426900: ['pickets', 1.6, '#e6e4de'],   // 575468383420713 (2020): white pickets
  914040426: ['sheet', 2, '#b9bcbc'],   // 156078256516763 (2020): galvanised sheet + boards
  1073528214: ['boards', 2.2, '#8d8a80'],   // 585979096571752 (2022): grey boards
  1073528260: ['sheet', 1.8, '#2e2b28'],   // 472535914003567 (2020): grey concrete wall by the tags
  1073528204: ['sheet', 2, '#b9bcbc'],   // 178522591384824 (2022): galvanised sheet gate
  1073528250: ['sheet', 1.8, '#2e2b28'],   // 1299717460563458 (2022): dark sheet
  991801857: ['bars', 2, '#2f4a3a', ['plaster','#e9dfc4'], [1.2,'plaster','#e9dfc4']],   // 912356309327791 (2020): ornamental iron on plinth
  940280815: ['boards', 2, '#3e5a44'],   // 297637655331736 (2020): old green boards
  940280819: ['sheet', 2, '#8f9496'],   // 300308404906062 (2021): grey sheet
  1073528226: ['sheet', 2, '#6b2228'],   // 762003555106600 (2022): burgundy sheet
  1013065227: ['chain', 1.8],   // 2219142094910389 (2020): hidden on the photos: by the tags
};
