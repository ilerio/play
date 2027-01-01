/* Every club in the world: 32 in England, 74 abroad in eleven countries.
   Each is a real place in its real colours, and is called after the place:
   never a club's own name. Where a town has two clubs
   they are told apart by their colour or their part of town. One line each,
   so names and colours are easy to change.
   name | short | nickname | ground | level | formation | kit style |
   shirt | second colour | shorts | socks | rival | style of play
   A club abroad has its country where the others have a rival. The badges are
   in js/data/badges.js, by the same three letters.
   Levels are the game's own scale, so that a season is as hard as it was:
   the first twelve are the First Division, the next ten the Second, the
   last ten the Third. Each of the first forty-four stands where a club of
   the invented world stood and has its formation and way of playing (and at
   home its level), so that the matches play as they did. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  var HOME = [
    'Manchester Blue|MNB|The Citizens|Eastlands|79|4-2-3-1|plain|#6cabdd|#f4f7fa|#f4f7fa|#6cabdd|MNR|possession',
    'Liverpool|LIV|The Reds|Anfield|77|4-3-3|plain|#c8102e|#f6eb61|#c8102e|#c8102e|EVE|pressing',
    'North London|NLN|The Gunners|Ashburton Grove|76|4-3-3|plain|#ef0107|#ffffff|#ffffff|#ef0107|TOT|balanced',
    'Chelsea|CHE|The Blues|Stamford Bridge|75|4-4-2|plain|#034694|#ffffff|#034694|#ffffff|FUL|direct',
    'Manchester Red|MNR|The Red Devils|Old Trafford|74|3-5-2|plain|#da291c|#fbe122|#ffffff|#1b1b1b|MNB|pressing',
    'Tottenham|TOT|The Lilywhites|White Hart Lane|72|4-4-2|plain|#f4f6fa|#132257|#132257|#f4f6fa|NLN|direct',
    'Newcastle|NEW|The Magpies|Gallowgate|71|4-4-2|stripes|#241f20|#f5f5f5|#241f20|#241f20|SUN|counter',
    'Aston|AST|The Lions|Villa Park|70|4-5-1|plain|#670e36|#95bfe5|#f4f4f4|#95bfe5|BIR|balanced',
    'Brighton|BRI|The Seagulls|Falmer|69|4-4-2|stripes|#0057b8|#ffffff|#0057b8|#ffffff|CRO|balanced',
    'West Ham|WHM|The Hammers|Stratford|69|4-2-3-1|plain|#7a263a|#1bb1e7|#f4f4f4|#7a263a|CHE|possession',
    'Everton|EVE|The Toffees|Bramley-Moore Dock|68|4-3-3|plain|#003399|#ffffff|#ffffff|#ffffff|LIV|possession',
    'Nottingham|NOT|The Tricky Trees|City Ground|67|4-4-2|plain|#dd0000|#ffffff|#ffffff|#dd0000|DER|direct',
    'Croydon|CRO|The Eagles|Selhurst Park|67|5-3-2|stripes|#1b458f|#c4122e|#1b458f|#1b458f|BRI|counter',
    'Leeds|LEE|The Whites|Elland Road|66|4-3-3|plain|#f7f7f7|#1d428a|#f7f7f7|#f7f7f7|SHE|balanced',
    'Fulham|FUL|The Cottagers|Craven Cottage|65|4-5-1|plain|#f5f5f5|#1b1b1b|#1b1b1b|#f5f5f5|BRE|counter',
    'Brentford|BRE|The Bees|Lionel Road|64|4-4-2|stripes|#e30613|#ffffff|#1b1b1b|#1b1b1b|FUL|direct',
    'Bournemouth|BOU|The Cherries|Dean Court|65|4-3-3|stripes|#da291c|#1b1b1b|#1b1b1b|#1b1b1b|SOU|possession',
    'Wolverhampton|WOL|The Wolves|Molineux|64|4-4-2|plain|#fdb913|#231f20|#231f20|#fdb913|WBA|pressing',
    'Leicester|LEI|The Foxes|Filbert Way|63|3-5-2|plain|#003090|#fdbe11|#ffffff|#003090|COV|balanced',
    'Southampton|SOU|The Saints|St Marys|63|4-4-2|stripes|#d71920|#ffffff|#1b1b1b|#d71920|POR|direct',
    'Sunderland|SUN|The Black Cats|Stadium of Light|62|4-2-3-1|stripes|#eb172b|#ffffff|#211e1f|#211e1f|NEW|possession',
    'Burnley|BUR|The Clarets|Turf Moor|61|4-5-1|plain|#6c1d45|#99d6ea|#ffffff|#6c1d45|BLA|counter',
    'Sheffield|SHE|The Blades|Bramall Lane|61|4-4-2|stripes|#ee2737|#ffffff|#1b1b1b|#1b1b1b|LEE|balanced',
    'Middlesbrough|MID|The Smoggies|Riverside|60|4-3-3|plain|#e11b22|#ffffff|#e11b22|#e11b22|SUN|pressing',
    'West Bromwich|WBA|The Baggies|The Hawthorns|59|3-4-3|stripes|#122f67|#ffffff|#ffffff|#122f67|WOL|direct',
    'Norwich|NOR|The Canaries|Carrow Road|59|4-4-2|plain|#fff200|#00a650|#00a650|#fff200|IPS|counter',
    'Ipswich|IPS|The Tractor Boys|Portman Road|58|5-3-2|plain|#0044a9|#ffffff|#ffffff|#0044a9|NOR|counter',
    'Coventry|COV|The Sky Blues|Foleshill|57|4-4-2|plain|#7ab8e8|#ffffff|#7ab8e8|#7ab8e8|LEI|balanced',
    'Birmingham|BIR|The Bluenoses|St Andrews|57|4-5-1|plain|#183b90|#ffffff|#ffffff|#183b90|AST|direct',
    'Derby|DER|The Rams|Pride Park|56|4-4-2|plain|#f4f4f4|#1b1b1b|#1b1b1b|#f4f4f4|NOT|balanced',
    'Blackburn|BLA|The Riversiders|Ewood Park|55|4-3-3|halves|#009ee0|#ffffff|#ffffff|#009ee0|BUR|pressing',
    'Portsmouth|POR|Pompey|Fratton Park|54|4-4-2|plain|#001489|#ffffff|#ffffff|#e2001a|SOU|direct'
  ];

  // abroad: the same, with the country instead of a rival (theirs are in
  // FOES, below). The first twelve stand where the twelve clubs abroad of the
  // invented world stood, so that a career begun then finds its clubs again.
  var AWAY = [
    'Madrid|MAD|The Whites|Bernabeu|83|4-3-3|plain|#f7f7f7|#c9a227|#f7f7f7|#f7f7f7|Spain|possession',
    'Madrid Red|MDR|The Mattress Makers|Metropolitano|75|4-4-2|stripes|#cb3524|#ffffff|#262e61|#cb3524|Spain|counter',
    'Milan Blue|MIB|The Black and Blues|San Siro|77|3-5-2|stripes|#0068a8|#0d0f16|#0d0f16|#0d0f16|Italy|balanced',
    'Florence|FLO|The Purples|Campo di Marte|67|4-3-3|plain|#592d8c|#f2f2f2|#592d8c|#592d8c|Italy|possession',
    'Paris|PAR|The Parisians|Parc des Princes|78|4-2-3-1|plain|#004170|#da291c|#004170|#004170|France|pressing',
    'Saint-Etienne|STE|The Greens|Geoffroy-Guichard|61|4-4-2|plain|#009e60|#f3f3f3|#f3f3f3|#009e60|France|counter',
    'Dortmund|DOR|The Black and Yellows|Westfalenstadion|74|4-2-3-1|plain|#fde100|#17181c|#17181c|#fde100|Germany|pressing',
    'Leipzig|LPZ|The Saxons|Zentralstadion|70|3-4-3|plain|#f4f4f4|#dd0741|#dd0741|#f4f4f4|Germany|direct',
    'Belgrade Red|BGR|The Red and Whites|Marakana|63|5-3-2|stripes|#e1001a|#ffffff|#e1001a|#e1001a|Serbia|direct',
    'Belgrade Black|BGB|The Black and Whites|Topcider|61|4-4-2|stripes|#1b1b1b|#f5f5f5|#1b1b1b|#1b1b1b|Serbia|counter',
    'Bodo|BOD|The Yellow Horde|Aspmyra|63|4-3-3|plain|#ffe600|#1b1b1b|#1b1b1b|#ffe600|Norway|balanced',
    'Trondheim|TRO|The Troll Children|Lerkendal|58|4-5-1|plain|#f5f5f5|#1b1b1b|#1b1b1b|#f5f5f5|Norway|counter',
    // Spain
    'Barcelona|BAR|The Blaugrana|Camp Nou|81|4-3-3|stripes|#a50044|#004d98|#004d98|#004d98|Spain|possession',
    'Bilbao|BIL|The Lions of Biscay|San Mames|69|4-2-3-1|stripes|#ee2523|#ffffff|#1b1b1b|#1b1b1b|Spain|direct',
    'Villarreal|VIL|The Yellow Submarine|El Madrigal|69|4-4-2|plain|#ffe667|#005187|#ffe667|#ffe667|Spain|counter',
    'San Sebastian|SSN|The White and Blues|Anoeta|68|4-3-3|stripes|#0067b1|#ffffff|#ffffff|#0067b1|Spain|possession',
    'Seville|SEV|The Nervion Men|Nervion|66|4-3-3|plain|#f5f5f5|#d4021d|#f5f5f5|#1b1b1b|Spain|balanced',
    'Valencia|VAL|The Bats|Mestalla|65|4-4-2|plain|#f5f5f5|#ee7623|#1b1b1b|#f5f5f5|Spain|counter',
    // Italy
    'Naples|NAP|The Little Donkeys|Fuorigrotta|76|4-3-3|plain|#12a0d7|#ffffff|#ffffff|#12a0d7|Italy|possession',
    'Turin|TUR|The Old Lady|Continassa|74|3-5-2|stripes|#f5f5f5|#0d0f16|#f5f5f5|#f5f5f5|Italy|balanced',
    'Milan Red|MIR|The Red and Blacks|San Siro|70|4-3-3|stripes|#fb090b|#0d0f16|#f5f5f5|#0d0f16|Italy|counter',
    'Rome|ROM|The Yellow and Reds|Stadio Olimpico|70|3-4-3|plain|#8e1f2f|#f0bc42|#8e1f2f|#8e1f2f|Italy|balanced',
    'Bergamo|BER|The Goddess|Stadio di Bergamo|70|3-4-3|stripes|#1e71b8|#0d0f16|#0d0f16|#0d0f16|Italy|pressing',
    'Bologna|BOL|The Red and Blues|Stadio Comunale|66|4-2-3-1|stripes|#a21c26|#1a2f48|#f5f5f5|#1a2f48|Italy|pressing',
    // France
    'Marseille|MAR|The Phocaeans|Velodrome|70|4-2-3-1|plain|#f5f5f5|#2faee0|#f5f5f5|#f5f5f5|France|pressing',
    'Monaco|MON|The Monegasques|Fontvieille|69|4-4-2|halves|#e51b22|#f5f5f5|#e51b22|#f5f5f5|France|counter',
    'Lille|LIL|The Mastiffs|Grand Stade|68|4-2-3-1|plain|#e01e13|#20325f|#20325f|#e01e13|France|balanced',
    'Lyon|LYO|The Kids|Decines|67|4-3-3|plain|#f5f5f5|#da001a|#f5f5f5|#f5f5f5|France|possession',
    'Nice|NIC|The Eaglets|Saint-Isidore|66|3-4-3|stripes|#cc0000|#0d0f16|#0d0f16|#0d0f16|France|counter',
    'Lens|LEN|The Blood and Gold|Bollaert|65|3-4-3|stripes|#ec1c24|#fff200|#1b1b1b|#ec1c24|France|pressing',
    // Germany
    'Munich|MUN|The Bavarians|Frottmaning|80|4-2-3-1|plain|#dc052d|#ffffff|#dc052d|#dc052d|Germany|possession',
    'Leverkusen|LEV|The Works Eleven|Bismarckstrasse|73|3-4-3|plain|#e32221|#0d0f16|#0d0f16|#e32221|Germany|possession',
    'Frankfurt|FRA|The Eagles of the Main|Waldstadion|69|3-4-3|plain|#1b1b1b|#e1000f|#1b1b1b|#1b1b1b|Germany|direct',
    'Stuttgart|STU|The Swabians|Neckarstadion|68|4-2-3-1|plain|#f5f5f5|#e32219|#f5f5f5|#f5f5f5|Germany|pressing',
    'Bremen|BRM|The River Islanders|Weserstadion|64|3-5-2|plain|#1d9053|#ffffff|#ffffff|#1d9053|Germany|balanced',
    'Hamburg|HAM|The Red Shorts|Volksparkstadion|63|4-3-3|plain|#f5f5f5|#0a3f86|#e2001a|#0a3f86|Germany|direct',
    // Serbia
    'Novi Sad|NSD|The Old Lady of the North|Karadjordje|54|4-4-2|halves|#e2231a|#ffffff|#ffffff|#e2231a|Serbia|balanced',
    'Backa Topola|TOP|The Dairymen|Gradski Stadion|52|4-4-2|plain|#1d4ea0|#ffffff|#1d4ea0|#1d4ea0|Serbia|counter',
    // Norway
    'Molde|MOL|The Blue and Whites|Reknes|60|4-4-2|plain|#005baa|#ffffff|#ffffff|#005baa|Norway|possession',
    'Bergen|BGN|The Fire|Nymark|59|4-3-3|plain|#e2001a|#ffffff|#ffffff|#e2001a|Norway|direct',
    'Stavanger|STV|The Dark Blues|Jattavagen|57|4-3-3|plain|#1b2a5b|#ffffff|#1b2a5b|#1b2a5b|Norway|counter',
    'Oslo|OSL|The Bohemians|Valle Hovin|55|4-4-2|plain|#0a3f86|#e2001a|#ffffff|#e2001a|Norway|balanced',
    // The Netherlands
    'Eindhoven|EIN|The Farmers|Frederiklaan|69|4-3-3|stripes|#ed1c24|#ffffff|#1b1b1b|#ffffff|Netherlands|possession',
    'Rotterdam|ROT|The Pride of the South|De Kuip|68|4-3-3|halves|#e2001a|#ffffff|#1b1b1b|#1b1b1b|Netherlands|pressing',
    'Amsterdam|AMS|The Sons of the Gods|Bijlmer|67|4-3-3|band|#f5f5f5|#d2122e|#f5f5f5|#f5f5f5|Netherlands|possession',
    'Alkmaar|ALK|The Cheese Heads|Kooimeer|64|4-3-3|plain|#e2001a|#ffffff|#ffffff|#e2001a|Netherlands|balanced',
    'Enschede|ENS|The Tukkers|Diekman|63|4-2-3-1|plain|#d6001c|#ffffff|#ffffff|#d6001c|Netherlands|direct',
    'Heerenveen|HEE|The Frisians|Abe Lenstra|60|4-3-3|stripes|#0055a4|#ffffff|#ffffff|#0055a4|Netherlands|counter',
    // Portugal
    'Lisbon Green|LSG|The Lions of Lisbon|Alvalade|72|3-4-3|hoops|#00843d|#ffffff|#1b1b1b|#00843d|Portugal|pressing',
    'Lisbon Red|LSR|The Eagles of Lisbon|Estadio da Luz|71|4-4-2|plain|#e30613|#ffffff|#ffffff|#e30613|Portugal|possession',
    'Porto|OPO|The Dragons|Estadio do Dragao|70|4-3-3|stripes|#00428c|#ffffff|#00428c|#ffffff|Portugal|direct',
    'Braga|BRA|The Warriors of Minho|Pedreira|65|4-3-3|plain|#d10a11|#ffffff|#ffffff|#d10a11|Portugal|balanced',
    'Guimaraes|GUI|The Conquerors|Afonso Henriques|61|4-3-3|plain|#f5f5f5|#1b1b1b|#1b1b1b|#f5f5f5|Portugal|counter',
    'Funchal|FUN|The Green and Reds|Barreiros|57|4-4-2|stripes|#00843d|#d10a11|#ffffff|#00843d|Portugal|counter',
    // Scotland
    'Glasgow Green|GLG|The Hoops|Parkhead|65|4-3-3|hoops|#018749|#ffffff|#ffffff|#ffffff|Scotland|possession',
    'Glasgow Blue|GLB|The Light Blues|Ibrox|63|4-2-3-1|plain|#1b458f|#ffffff|#ffffff|#1b1b1b|Scotland|direct',
    'Edinburgh Maroon|EDM|The Jam Tarts|Tynecastle|58|3-5-2|plain|#7d1631|#ffffff|#ffffff|#7d1631|Scotland|balanced',
    'Edinburgh Green|EDG|The Cabbage|Easter Road|57|4-4-2|plain|#00843d|#ffffff|#ffffff|#00843d|Scotland|pressing',
    'Aberdeen|ABE|The Dons|Pittodrie|57|4-2-3-1|plain|#e2001a|#ffffff|#e2001a|#e2001a|Scotland|balanced',
    'Dundee|DUN|The Tangerines|Tannadice|55|4-4-2|plain|#f58220|#1b1b1b|#1b1b1b|#f58220|Scotland|counter',
    'Motherwell|MOT|The Steelmen|Fir Park|54|4-4-2|plain|#f9a01b|#7b1c3a|#f9a01b|#f9a01b|Scotland|direct',
    'Kilmarnock|KIL|Killie|Rugby Park|53|4-4-2|stripes|#0a3f86|#ffffff|#ffffff|#0a3f86|Scotland|direct',
    // Ireland
    'Dublin Green|DBG|The Southsiders|Tallaght|54|4-3-3|hoops|#00843d|#ffffff|#ffffff|#00843d|Ireland|possession',
    'Dublin Red|DBR|The Northsiders|Dalymount|52|4-4-2|stripes|#e2001a|#1b1b1b|#1b1b1b|#1b1b1b|Ireland|pressing',
    'Derry|DRY|The Candystripes|Brandywell|51|4-4-2|stripes|#e2001a|#ffffff|#1b1b1b|#1b1b1b|Ireland|balanced',
    'Cork|CRK|The Rebel Army|Turners Cross|49|4-4-2|plain|#00843d|#e2001a|#ffffff|#00843d|Ireland|direct',
    'Galway|GAL|The Tribesmen|Terryland|48|4-5-1|plain|#7d1631|#ffffff|#7d1631|#7d1631|Ireland|counter',
    'Sligo|SLI|The Bit of Red|The Showgrounds|46|4-4-2|plain|#e2001a|#ffffff|#ffffff|#e2001a|Ireland|direct',
    // The United States
    'Miami|MIA|The Herons|Fort Lauderdale|62|4-3-3|plain|#f7b5cd|#231f20|#231f20|#f7b5cd|USA|possession',
    'Los Angeles|LAX|The Black and Gold|Exposition Park|62|4-3-3|plain|#111111|#c39e6d|#111111|#111111|USA|pressing',
    'Columbus|CLB|The Hard Hats|Arena District|60|3-4-3|plain|#fef200|#1b1b1b|#1b1b1b|#fef200|USA|possession',
    'Seattle|SEA|The Rave Green|Pioneer Square|60|4-2-3-1|plain|#5d9741|#005595|#005595|#5d9741|USA|balanced',
    'New York|NYC|The Pigeons|The Bronx|59|4-3-3|plain|#6cace4|#041e42|#6cace4|#6cace4|USA|possession',
    'Atlanta|ATL|The Five Stripes|Downtown|58|3-4-3|stripes|#80000a|#221f1f|#221f1f|#221f1f|USA|counter'
  ];

  /* The league each country plays, and the countries in the order they are
     shown. England's three divisions have names of their own (the calendar). */
  FL.LEAGUES = { England: 'English League', Spain: 'Spanish League', Italy: 'Italian League', Germany: 'German League', France: 'French League', Portugal: 'Portuguese League', Netherlands: 'Dutch League', Scotland: 'Scottish League', Norway: 'Norwegian League', Serbia: 'Serbian League', USA: 'American League', Ireland: 'Irish League' };
  FL.HOME = 'England';
  /* Countries whose clubs do not play in the European Cup. */
  FL.OVERSEAS = { USA: 1 };
  /* Who a club abroad most wants to beat, where there is somebody: the other
     half of its town, or the old enemy. A match is a derby if either side
     names the other. */
  var FOES = {
    MAD: 'BAR', BAR: 'MAD', MDR: 'MAD', BIL: 'SSN', SSN: 'BIL', VIL: 'VAL', VAL: 'VIL',
    MIB: 'MIR', MIR: 'MIB', TUR: 'MIB', ROM: 'NAP', NAP: 'ROM', FLO: 'TUR', BOL: 'FLO',
    PAR: 'MAR', MAR: 'PAR', STE: 'LYO', LYO: 'STE', LIL: 'LEN', LEN: 'LIL', MON: 'NIC', NIC: 'MON',
    MUN: 'DOR', DOR: 'MUN', BRM: 'HAM', HAM: 'BRM',
    BGR: 'BGB', BGB: 'BGR', TRO: 'MOL', MOL: 'TRO', BGN: 'STV', STV: 'BGN',
    AMS: 'ROT', ROT: 'AMS', EIN: 'AMS', LSG: 'LSR', LSR: 'LSG', OPO: 'LSR', BRA: 'GUI', GUI: 'BRA',
    GLG: 'GLB', GLB: 'GLG', EDM: 'EDG', EDG: 'EDM', ABE: 'GLB', DUN: 'ABE',
    DBG: 'DBR', DBR: 'DBG', GAL: 'SLI', SLI: 'GAL'
  };
  /* What the countries of the invented world are called now. A career begun
     before the real world is brought over with this (the saves). */
  FL.ONCE = { Merrow: 'England', Castravia: 'Spain', Tavaro: 'Italy', Lirien: 'France', Ostrel: 'Germany', Drennow: 'Serbia', Haldmark: 'Norway', Kassandu: 'Nigeria' };

  /* What the first forty-four were called in the invented world. A career of
     then is told what its club is called now (the saves), and a practice
     side is still made from the old name, so that it is the same eleven. */
  var WAS = 'Wexmoor City|Ravensholt|Stavering United|Thornmoor Albion|Norbeck Steel|Pellam Dock|Brackwell Forge|Harrowick|Corrin Vale|Morrowfield|Ostmere Town|Quenholt Rovers|Zelland Port|Lindhollow|Grisholt County|Dunsmere|Eskmarsh|Invergarth|Umberholm|Farnlow Athletic|Hexley Park|Tarnwold|Yarrowby|Cawder Mills|Kestrow|Lunder Bay|Fennick Wharf|Glaston Hythe|Saltersby|Ivorstead|Jastholm|Orsley Common|Sporta Montaro|Union Calvera|Arda Montrevi|Vellano|Stade Morlieu|AS Corvenne|Kesselheim 04|Volten Rhode|Slavna Krovec|Torvo Belgrin|Skarnvik|Frostheim'.split('|');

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
    if (k.style === 'plain' || k.style === 'sash' || k.style === 'band') return k.shirt;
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
      rival: abroad ? FOES[q[1]] || '' : q[11], nation: abroad ? q[11] : FL.HOME, style: q[12], division: abroad ? -1 : i < 12 ? 0 : i < 22 ? 1 : 2, was: WAS[i] || ''
    };
  }
  FL.CLUBS = HOME.map(function (l, i) { return build(l, i, false); }).concat(AWAY.map(function (l, i) { return build(l, i + 32, true); }));

  /* What each side wears: the visitors change when the colours are too close. */
  function lab(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }), f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }, x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047), y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
  /* Two shirts of one colour, to the eye: stripes do not make a blue shirt another blue shirt's opposite. */
  FL.alike = function (a, b) { var p = lab(a.shirt), q = lab(b.shirt); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 36; };
  FL.pickKits = function (home, away) {
    var best = away.kit, gap = FL.alike(home.kit, away.kit) ? 0 : FL.kitGap(home.kit, away.kit);
    if (gap > 52) return [home.kit, best];
    [away.change].concat(CHANGE.map(function (c) { return kitOf('plain', c[0], c[1], c[2], c[0]); })).forEach(function (k, i) {
      var g = FL.kitGap(home.kit, k);
      if (gap < 52 && g > gap && !FL.alike(home.kit, k)) { gap = g; best = k; }
    });
    return [home.kit, best];
  };
})(typeof window !== 'undefined' ? window : globalThis);
