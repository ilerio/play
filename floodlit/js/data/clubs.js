/* Every club in the invented world: 32 at home, 12 abroad.
   One line each, so names and colours are easy to change.
   name | short | nickname | ground | level | formation | kit style |
   shirt | second colour | shorts | socks | badge | rival | style of play */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  var HOME = [
    'Wexmoor City|WEX|The Kestrels|Skyline Park|79|4-2-3-1|plain|#6cc3e8|#f4f7fa|#f4f7fa|#6cc3e8|bird|RAV|possession',
    'Ravensholt|RAV|The Ravens|Rookery Lane|77|4-3-3|stripes|#262b38|#e6e9f0|#262b38|#262b38|feather|WEX|pressing',
    'Stavering United|STA|The Herons|Heron Quay|76|4-3-3|plain|#cf2f3a|#f4f4f4|#f4f4f4|#cf2f3a|reed|THO|balanced',
    'Thornmoor Albion|THO|The Moorhens|The Thornfield|75|4-4-2|halves|#2460b0|#eef2f6|#eef2f6|#2460b0|thorn|STA|direct',
    'Norbeck Steel|NOR|The Rivets|Furnace Park|74|3-5-2|plain|#e8662c|#2b2b33|#2b2b33|#e8662c|hammer|BRF|pressing',
    'Pellam Dock|PEL|The Dockers|The Dry Dock|72|4-4-2|hoops|#1c3f6e|#f0c33c|#1c3f6e|#f0c33c|anchor|ZEL|direct',
    'Brackwell Forge|BRF|The Anvils|Hammerfield|71|4-4-2|stripes|#c33a35|#2a1c22|#2a1c22|#c33a35|anvil|NOR|counter',
    'Harrowick|HAR|The Ploughmen|Furrow Lane|70|4-5-1|plain|#2e9a5e|#f2f2f2|#f2f2f2|#2e9a5e|wheat|YAR|balanced',
    'Corrin Vale|COR|The Lanterns|Lantern Road|69|4-4-2|halves|#e8b230|#c8791c|#1d2340|#e8b230|lantern|LIN|balanced',
    'Morrowfield|MOR|The Daybreakers|Sunrise Park|69|4-2-3-1|sash|#f4f0f0|#e23f6b|#e23f6b|#f4f0f0|sun|TAR|possession',
    'Ostmere Town|OST|The Tidemen|Tidewall|68|4-3-3|hoops|#e9eef2|#2f86c9|#2f86c9|#e9eef2|wave|DUN|possession',
    'Quenholt Rovers|QUE|The Drovers|Drovers Green|67|4-4-2|plain|#7a1f3d|#8fc7e8|#f2f2f2|#7a1f3d|horn|GRI|direct',
    'Zelland Port|ZEL|The Puffins|Harbour Wall|67|5-3-2|plain|#f2f2f2|#1b1b22|#1b1b22|#ff8a2a|ship|PEL|counter',
    'Lindhollow|LIN|The Woodsiders|Hollow Wood|66|4-3-3|sash|#f0ead6|#7a3b9c|#7a3b9c|#f0ead6|tree|COR|balanced',
    'Grisholt County|GRI|The Badgers|Sett Lane|65|4-5-1|halves|#6b3fa0|#f0e14a|#6b3fa0|#f0e14a|paw|QUE|counter',
    'Dunsmere|DUN|The Boatmen|Mere Side|64|4-4-2|hoops|#2aa198|#f4f4f4|#14403c|#2aa198|boat|OST|direct',
    'Eskmarsh|ESK|The Reeds|Marsh Road|65|4-3-3|plain|#9bc53d|#1e3a2b|#1e3a2b|#9bc53d|reed|FEN|possession',
    'Invergarth|INV|The Beacons|Beacon Hill|64|4-4-2|sash|#1b2a49|#e8463a|#1b2a49|#1b2a49|flame|KES|pressing',
    'Umberholm|UMB|The Rustmen|Ochre Park|63|3-5-2|plain|#b5651d|#f3e2c0|#3b2a1a|#b5651d|gear|HEX|balanced',
    'Farnlow Athletic|FAR|The Farriers|Shoe Lane|63|4-4-2|stripes|#2456a6|#ffffff|#16305c|#2456a6|shoe|CAW|direct',
    'Hexley Park|HEX|The Toolmakers|Park Works|62|4-2-3-1|plain|#f3c623|#20242c|#20242c|#f3c623|hex|UMB|possession',
    'Tarnwold|TAR|The Otters|Tarnside|61|4-5-1|plain|#3b7a78|#e7d7b1|#e7d7b1|#3b7a78|drop|MOR|counter',
    'Yarrowby|YAR|The Shepherds|Fold Gate|61|4-4-2|halves|#d64545|#f5e9d0|#5a2222|#d64545|flower|HAR|balanced',
    'Cawder Mills|CAW|The Weavers|Loom Street|60|4-3-3|hoops|#6a4c93|#f7f3e8|#6a4c93|#6a4c93|cross|FAR|pressing',
    'Kestrow|KES|The Falcons|Perch Road|59|3-4-3|plain|#1a2030|#f0b429|#f0b429|#1a2030|bird|INV|direct',
    'Lunder Bay|LUN|The Lifeboats|Slipway|59|4-4-2|plain|#ff7f2a|#1f3b73|#1f3b73|#ff7f2a|ring|SAL|counter',
    'Fennick Wharf|FEN|The Eels|Wharfside|58|5-3-2|stripes|#0f6e5c|#c9e265|#0f3b33|#0f6e5c|wave|ESK|counter',
    'Glaston Hythe|GLA|The Ferrymen|Ferry Field|57|4-4-2|sash|#f0f0f0|#2c7be5|#2c7be5|#f0f0f0|ship|JAS|balanced',
    'Saltersby|SAL|The Salters|Pan Lane|57|4-5-1|plain|#f6f1e5|#c0392b|#c0392b|#f6f1e5|star|LUN|direct',
    'Ivorstead|IVO|The Tuskers|Great Field|56|4-4-2|plain|#8e2f5c|#f3e9d2|#f3e9d2|#8e2f5c|moon|ORS|balanced',
    'Jastholm|JAS|The Rangers|Longacre|55|4-3-3|halves|#1d7a3e|#101820|#101820|#1d7a3e|arrow|GLA|pressing',
    'Orsley Common|ORS|The Commoners|The Common|54|4-4-2|plain|#9aa3b2|#b3202a|#b3202a|#9aa3b2|leaf|IVO|direct'
  ];
  // abroad: the same, with the country instead of a rival
  var AWAY = [
    'Sporta Montaro|MTO|The Bulls|Plaza Alta|83|4-3-3|plain|#f7f7f7|#c9a227|#f7f7f7|#f7f7f7|sun|Castravia|possession',
    'Union Calvera|CAL|The Embers|Camino Rojo|77|4-4-2|stripes|#d1342f|#ffffff|#24407a|#d1342f|flame|Castravia|counter',
    'Arda Montrevi|AMO|The Vipers|Arena Vecca|81|3-5-2|stripes|#1b2d6b|#0d0f16|#0d0f16|#0d0f16|moon|Tavaro|balanced',
    'Vellano|VEL|The Lilies|Campo Verde|75|4-3-3|plain|#7b3fb0|#f2f2f2|#f2f2f2|#7b3fb0|flower|Tavaro|possession',
    'Stade Morlieu|MLI|The Cocks|Parc Morlieu|78|4-2-3-1|plain|#1d3f94|#e23b3b|#f2f2f2|#e23b3b|star|Lirien|pressing',
    'AS Corvenne|CVN|The Vines|La Treille|72|4-4-2|halves|#2f8f4e|#f3f3f3|#f3f3f3|#2f8f4e|leaf|Lirien|counter',
    'Kesselheim 04|KSH|The Kettles|Kesselbau|80|4-2-3-1|plain|#e6c619|#17181c|#17181c|#e6c619|gear|Ostrel|pressing',
    'Volten Rhode|VOL|The Sparks|Voltenhof|74|3-4-3|sash|#f4f4f4|#cc2a36|#f4f4f4|#cc2a36|arrow|Ostrel|direct',
    'Slavna Krovec|KRO|The Wolves|Krovec Oval|76|5-3-2|hoops|#b3202a|#f4f4f4|#b3202a|#b3202a|paw|Drennow|direct',
    'Torvo Belgrin|TOR|The Smiths|Iron Gate|73|4-4-2|plain|#20242c|#d9dde6|#20242c|#d9dde6|hammer|Drennow|counter',
    'Skarnvik|SKV|The Gannets|Nordkai|74|4-3-3|plain|#2aa7c9|#122b45|#122b45|#2aa7c9|ship|Haldmark|balanced',
    'Frostheim|FRO|The Icemen|Isbanen|71|4-5-1|stripes|#cfe6f5|#1d4e89|#1d4e89|#cfe6f5|star|Haldmark|counter'
  ];

  /* Keeper and change shirts are picked to stand apart from the home shirt. */
  var KEEPER = ['#58b56a', '#d86a9c', '#7fd0d8', '#f08c3a', '#e8e04a', '#a58be0'];
  var CHANGE = [['#f4f4f0', '#8b95a8', '#22283a'], ['#1b2a49', '#6f86b8', '#1b2a49'], ['#e9c33f', '#7a5b12', '#26262c'], ['#c93545', '#f4f4f4', '#f4f4f4'], ['#2fa36b', '#103c2a', '#103c2a'], ['#8fd0ee', '#1d4e89', '#1d4e89'], ['#2a2a30', '#9ba3b4', '#2a2a30'], ['#f08c3a', '#3a2010', '#3a2010']];

  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  /* How different two colours look. Weighted towards lightness, so sides can
     be told apart whatever kind of colour vision you have. */
  function apart(a, b) {
    var p = rgb(a), q = rgb(b), dr = p[0] - q[0], dg = p[1] - q[1], db = p[2] - q[2], light = 0.30 * dr + 0.59 * dg + 0.11 * db;
    return Math.sqrt(light * light * 2.2 + (dr * dr + dg * dg + db * db) * 0.22);
  }
  function body(k) {
    if (k.style === 'plain' || k.style === 'sash') return k.shirt;
    var a = rgb(k.shirt), b = rgb(k.alt), h = '#';
    for (var i = 0; i < 3; i++) h += ('0' + Math.round((a[i] + b[i]) / 2).toString(16)).slice(-2);
    return h;
  }
  /* 0 the same, about 60 and up is comfortable. */
  FL.kitGap = function (a, b) { return Math.min(apart(body(a), body(b)), apart(a.shirt, b.shirt) + 12); };

  function kitOf(style, a, b, c, d) { return { style: style, shirt: a, alt: b, shorts: c, socks: d, trim: c }; }

  /* The change shirt and the keeper's, for any home shirt. */
  FL.spares = function (kit, i) {
    var best = null, bs = -1, k = null, ks = -1;
    CHANGE.forEach(function (c, n) {
      var t = kitOf('plain', c[0], c[1], c[2], c[0]), s = FL.kitGap(t, kit) + ((n * 7 + i * 3) % 8) * 4;
      if (s > bs) { bs = s; best = t; }
    });
    KEEPER.forEach(function (c, n) {
      var t = kitOf('plain', c, c, '#20262f', c), s = Math.min(apart(c, kit.shirt), apart(c, best.shirt)) + ((n * 5 + i) % 6) * 5;
      if (s > ks) { ks = s; k = t; }
    });
    return { change: best, keeper: k };
  };
  FL.kit = kitOf;

  function build(line, i, abroad) {
    var q = line.split('|'), kit = kitOf(q[6], q[7], q[8], q[9], q[10]), more = FL.spares(kit, i);
    return {
      id: i, name: q[0], short: q[1], nick: q[2], ground: q[3], level: +q[4], formation: q[5], kit: kit, change: more.change, keeper: more.keeper,
      badge: q[11], rival: abroad ? '' : q[12], nation: abroad ? q[12] : 'Merrow', style: q[13], division: abroad ? -1 : i < 12 ? 0 : i < 22 ? 1 : 2
    };
  }
  FL.CLUBS = HOME.map(function (l, i) { return build(l, i, false); }).concat(AWAY.map(function (l, i) { return build(l, i + 32, true); }));

  /* What each side wears: the visitors change when the colours are too close. */
  FL.pickKits = function (home, away) {
    var best = away.kit, gap = FL.kitGap(home.kit, away.kit);
    if (gap > 52) return [home.kit, best];
    [away.change].concat(CHANGE.map(function (c) { return kitOf('plain', c[0], c[1], c[2], c[0]); })).forEach(function (k, i) {
      var g = FL.kitGap(home.kit, k);
      if (gap < 52 && g > gap) { gap = g; best = k; }
    });
    return [home.kit, best];
  };
})(typeof window !== 'undefined' ? window : globalThis);
