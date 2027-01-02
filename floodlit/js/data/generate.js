/* Made-up people: names, attributes, looks, and whole squads. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  /* Names are drawn from the everyday first names and surnames of each
     country, one of each at random, so nobody real is intended. Kept to plain
     letters: the match writes them in its own small alphabet. */
  var NAMES = {
    England: ['Jack Harry Tom Ben Luke Joe Sam Dan Callum Connor Ryan Kyle Jamie Lewis Adam Josh Ollie Charlie George Liam Nathan Aaron Reece Jordan Mason Tyler Alfie Marcus Ethan Declan Kieran Curtis Danny Billy Harvey Freddie Max Louis Scott Ashley',
      'Smith Jones Taylor Brown Wilson Walker Wright Robinson Thompson White Hughes Edwards Green Hall Wood Harris Clarke Jackson Turner Hill Cooper Ward Morris Baker King Carter Parker Bennett Shaw Cook Bailey Mills Fisher Barnes Palmer Holmes Knight Chapman Ellis Fox Webb Marsh Dawson Pearce Barker Fletcher Hunt Lowe Nash Rowe Sutton Hardy Booth Dixon Brooks Chambers Gibbs Hartley Lacey Mellor Ridley Whitlock Yates'],
    Scotland: ['Callum Fraser Angus Rory Euan Jamie Craig Scott Ross Greg Stuart Kieran Lewis Blair Finlay Gavin Iain Murray Duncan Cameron Hamish Kenny Allan Ryan',
      'McDonald Campbell Stewart Robertson Murray Reid Ross Fraser Henderson Graham Kerr McKenzie Sinclair Cameron Duncan Forbes Gordon Grant McLeod Munro Paterson Ritchie Wallace Burns Crawford Donaldson Ferguson Gillespie Hamilton Irvine Johnston Lindsay MacKay McAllister McGregor McLean Morrison Rennie Sutherland Tennant'],
    Wales: ['Rhys Dylan Owen Gareth Ieuan Tomos Aled Gethin Ioan Harri Osian Cai Dafydd Emyr Carwyn Morgan Huw Geraint Ellis Llyr',
      'Davies Evans Williams Thomas Roberts Lewis Morgan Griffiths Owen Price Rees Jenkins Powell Lloyd Pugh Bevan Vaughan Howells Parry Prosser Bowen Pritchard Maddox Probert Gwynne Hopkins Llewellyn Meredith Rowlands Tudor'],
    Ireland: ['Conor Sean Cian Darragh Eoin Niall Shane Ronan Padraig Declan Liam Oisin Fionn Cillian Aidan Brendan Colm Daire Kevin Cathal Tadhg Ruairi Dara Kieran',
      'Murphy Kelly Byrne Ryan Walsh Doyle Brennan Gallagher Doherty Kennedy Lynch Quinn Nolan Farrell Duffy Daly Moran Foley Keane Power Hayes Sheehan Fitzgerald Kavanagh Maguire Boyle Casey Cullen Dunne Flynn Hogan Kearney Molloy Rooney Tierney Whelan Brady Coyle Devlin Egan'],
    Spain: ['Alvaro Pablo Sergio Diego Javier Carlos Adrian Marcos Ivan Ruben Hugo Mario Dani Jorge Raul Victor Oscar Iker Unai Pau Alejandro Miguel Manu Gonzalo',
      'Garcia Lopez Martinez Sanchez Fernandez Gomez Ruiz Moreno Romero Navarro Torres Dominguez Vazquez Ramos Gil Serrano Molina Castro Ortega Delgado Marin Rubio Iglesias Medina Cortes Herrera Vidal Pascual Soler Aguirre Campos Fuentes Reyes Cabrera Nieto Pardo Vega Bravo Lozano Carmona'],
    Italy: ['Marco Luca Andrea Matteo Davide Simone Federico Alessandro Lorenzo Riccardo Stefano Giacomo Nicolo Pietro Gianluca Tommaso Daniele Filippo Emanuele Antonio Giovanni Paolo Salvatore Vincenzo',
      'Rossi Russo Ferrari Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti Costa Giordano Mancini Rizzo Lombardi Moretti Barbieri Fontana Santoro Mariani Rinaldi Caruso Ferrara Galli Martini Leone Longo Gentile Vitale Serra Coppola Marchetti Parisi Villa Bellini Fabbri Pellegrini Sala'],
    France: ['Lucas Hugo Theo Maxime Antoine Julien Quentin Romain Bastien Clement Florian Kevin Mathieu Nicolas Adrien Baptiste Corentin Damien Enzo Gael Yanis Ibrahim Moussa Mamadou',
      'Martin Bernard Dubois Durand Moreau Laurent Simon Michel Lefebvre Leroy Roux David Bertrand Morel Fournier Girard Bonnet Dupont Lambert Fontaine Rousseau Vincent Faure Mercier Blanc Guerin Boyer Garnier Chevalier Francois Legrand Gauthier Perrin Robin Masson Diallo Traore Camara Sissoko Marchand'],
    Germany: ['Lukas Jonas Felix Leon Max Niklas Tim Florian Jan Moritz Julian Philipp Tobias Simon Fabian Kevin Marcel Dennis Sebastian Robin Nico Lars Timo Kai',
      'Muller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Bauer Richter Klein Wolf Schroder Neumann Schwarz Zimmermann Braun Kruger Hofmann Hartmann Lange Werner Krause Lehmann Kohler Herrmann Konig Walter Maier Huber Kaiser Fuchs Peters Lang Scholz Moller Weiss'],
    Netherlands: ['Daan Sven Luuk Thijs Jesse Bram Ruben Lars Niels Stijn Joris Wout Jasper Milan Finn Tim Sem Kees Pim Gijs Bas Koen Rick Teun',
      'Jansen Bakker Janssen Visser Smit Meijer Mulder Bos Vos Peters Hendriks Dekker Brouwer Dijkstra Smits Kok Jacobs Vermeulen Hoekstra Koster Prins Huisman Kuiper Veenstra Postma Schouten Willems Maas Verhoeven Blom Timmermans Wouters Groen Hermans Driessen Kramer Scholten Zwart Boersma Terpstra'],
    Portugal: ['Joao Pedro Tiago Diogo Ruben Andre Goncalo Miguel Bruno Ricardo Nuno Rafael Bernardo Duarte Francisco Tomas Rui Hugo Fabio Vitor Helder Nelson Sergio Luis',
      'Silva Santos Ferreira Pereira Oliveira Costa Rodrigues Martins Sousa Fernandes Goncalves Gomes Lopes Marques Almeida Ribeiro Pinto Carvalho Teixeira Moreira Correia Mendes Nunes Soares Vieira Monteiro Cardoso Rocha Neves Coelho Cruz Cunha Pires Ramos Reis Simoes Antunes Matos Fonseca Machado'],
    Norway: ['Anders Bjorn Einar Fredrik Gunnar Hakon Jonas Kjetil Lars Magnus Nils Olav Sigurd Torstein Erik Henrik Kristian Mats Ole Sander Stian Tobias Vegard Even',
      'Hansen Johansen Olsen Larsen Andersen Pedersen Nilsen Kristiansen Jensen Karlsen Johnsen Pettersen Eriksen Berg Haugen Hagen Johannessen Andreassen Jacobsen Dahl Jorgensen Halvorsen Lund Solberg Moen Strand Bakken Sorensen Lie Amundsen Knutsen Nygaard Aasen Brekke Fjeld Holm Ruud Sandvik Tveit Vik'],
    Serbia: ['Nikola Marko Stefan Luka Milos Aleksandar Nemanja Dusan Filip Lazar Uros Vuk Milan Dragan Bogdan Ivan Petar Zoran Darko Goran Vladimir Nenad Predrag Srdjan',
      'Jovanovic Petrovic Nikolic Markovic Djordjevic Stojanovic Ilic Stankovic Pavlovic Milosevic Kovacevic Tomic Popovic Zivkovic Ristic Lazic Savic Kostic Simic Vasic Radovanovic Milenkovic Obradovic Bogdanovic Vukovic Maric Lukic Babic Jankovic Todorovic Antic Cvetkovic Krstic Peric Rakic Stevanovic Arsic Bozic Djukic Filipovic'],
    USA: ['Tyler Brandon Cody Austin Jordan Chase Hunter Logan Mason Caleb Dylan Ethan Noah Trevor Wyatt Cole Blake Garrett Zach Miles Jalen Darius Diego Mateo',
      'Johnson Williams Miller Davis Anderson Thomas Moore Martin Thompson Harris Clark Lewis Robinson Young Allen Scott Adams Nelson Mitchell Roberts Campbell Phillips Evans Collins Stewart Morris Rogers Reed Cook Morgan Bell Murphy Rivera Ramirez Torres Flores Gutierrez Hernandez Sullivan Brooks'],
    Nigeria: ['Chidi Emeka Tunde Kelechi Obinna Segun Femi Ikenna Uche Ayo Kunle Nnamdi Sani Musa Bayo Chuka Dele Efe Gbenga Ifeanyi Jide Kayode Lanre Tobi',
      'Okafor Adeyemi Balogun Eze Okonkwo Adebayo Nwosu Ibrahim Obi Olawale Chukwu Bello Okoro Uzor Ajayi Lawal Onyeka Babatunde Ogunleye Akande Danjuma Egbuna Ekwueme Idowu Nnadi Odion Ogbonna Oladipo Olatunji Onuoha Oyelaran Salami Sanusi Udoh Ugwu Yusuf Abiodun Afolabi Akinola Emenike'],
    Brazil: ['Lucas Gabriel Matheus Rafael Bruno Felipe Thiago Gustavo Leandro Vinicius Caio Diego Danilo Renan Igor Murilo Wesley Jefferson Everton Douglas Henrique Marcelo Rodrigo Fabricio',
      'Silva Santos Oliveira Souza Lima Pereira Costa Ferreira Rodrigues Almeida Nascimento Araujo Ribeiro Carvalho Gomes Martins Barbosa Rocha Dias Moreira Cardoso Teixeira Cavalcanti Mendes Nunes Vieira Freitas Batista Campos Pinheiro Moura Ramos Rezende Tavares Macedo Xavier Farias Andrade Borges Guimaraes'],
    Argentina: ['Matias Facundo Nicolas Agustin Gonzalo Franco Lautaro Joaquin Ezequiel Maximiliano Santiago Tomas Emiliano Leandro Ignacio Federico Nahuel Ramiro Cristian Mariano Rodrigo Julian Bruno Ivan',
      'Gonzalez Rodriguez Fernandez Lopez Martinez Diaz Perez Sanchez Romero Sosa Alvarez Torres Ruiz Ramirez Flores Acosta Benitez Medina Herrera Aguirre Pereyra Gimenez Molina Silva Castro Rojas Ortiz Nunez Luna Cabrera Rios Godoy Ledesma Ojeda Quiroga Vera Villalba Paz Correa Maidana'],
    // from here on only the youth scouts bring them (FL.COMMON)
    Ghana: ['Kofi Kwame Kwesi Yaw Kojo Kwabena Ebo Nana Abdul Isaac Emmanuel Samuel Daniel Joseph Bernard Felix Richmond Prince Gideon Ernest Mubarak Alhassan Fiifi Kwaku',
      'Mensah Owusu Boateng Asante Osei Appiah Agyemang Addo Amoah Ansah Antwi Asamoah Badu Boakye Bonsu Danso Darko Donkor Frimpong Gyamfi Kwarteng Lartey Nkrumah Nyarko Ofori Opoku Quaye Sarpong Tetteh Yeboah Acheampong Adjei Afriyie Ampofo Annan Arthur Baah Essien Quansah Sackey'],
    Senegal: ['Mamadou Ousmane Cheikh Moussa Ibrahima Abdoulaye Alioune Babacar Modou Pape Lamine Idrissa Boubacar Souleymane Amadou Aliou Demba Serigne Habib Assane Malick Omar Saliou Daouda',
      'Ndiaye Diop Fall Gueye Diouf Faye Sarr Sow Mbaye Seck Ndour Thiam Diallo Cisse Kane Mane Niang Sene Dieng Toure Diagne Camara Samb Badji Diatta Sagna Gaye Mendy Gomis Sonko Coly Ndoye Wade Kebe Drame Tall Mbengue Diagana Sylla Konate'],
    Morocco: ['Youssef Mohamed Amine Hamza Ayoub Ilias Zakaria Soufiane Anass Mehdi Bilal Omar Karim Rachid Nabil Reda Walid Yassine Ismail Adil Hicham Tarik Badr Othmane',
      'Alaoui Benali Bennani Berrada Chraibi Amrani Idrissi Tazi Fassi Lahlou Naciri Ouazzani Filali Kabbaj Mansouri Saidi Haddad Rahmani Slimani Bouzid Cherkaoui Daoudi Ghazali Hamdaoui Jabri Kadiri Lamrani Mernissi Ouali Sabri Tahiri Yacoubi Zeroual Boukhari Belhaj Hassani Hilali Mokhtari Sefrioui Moussaoui'],
    Canada: ['Liam Owen Nathan Ethan Lucas Jacob Noah Logan Evan Cameron Mathieu Olivier Samuel Gabriel Alexandre Tristan Derek Kyle Brett Graham Colin Spencer Tyson Marc',
      'Tremblay Gagnon Roy Bouchard Gauthier Morin Lavoie Fortin Pelletier Belanger Levesque Bergeron Cote Leblanc MacDonald Fraser Campbell Stewart Grant Morrison Sinclair Singh Wong Chan Patel Martin Anderson Wilson Thompson Peterson Friesen Penner Bishop Hughes Kennedy Lefebvre Poirier Girard Boucher Desjardins'],
    Mexico: ['Jose Luis Carlos Miguel Jesus Alejandro Eduardo Fernando Ricardo Jorge Raul Hector Oscar Javier Diego Ivan Omar Edgar Rodrigo Erick Uriel Cesar Gerardo Adrian',
      'Hernandez Garcia Martinez Lopez Gonzalez Perez Rodriguez Sanchez Ramirez Cruz Flores Gomez Morales Vazquez Jimenez Reyes Torres Gutierrez Ruiz Mendoza Aguilar Ortiz Castillo Chavez Juarez Dominguez Guzman Rivera Vargas Ramos Salazar Contreras Delgado Estrada Ibarra Ochoa Padilla Orozco Zamora Trejo'],
    Japan: ['Haruto Yuto Sota Ren Kaito Riku Takumi Daiki Kenta Shota Ryo Yuki Kazuki Naoki Tatsuya Hiroki Yuma Koji Makoto Shun Tsubasa Ryota Keita Hayato',
      'Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Yamaguchi Matsumoto Inoue Kimura Hayashi Shimizu Saito Mori Abe Ikeda Hashimoto Ishikawa Ogawa Okada Goto Hasegawa Murakami Kondo Ishii Sakamoto Endo Aoki Fujii Nishimura Fukuda Ota Miura'],
    'South Korea': ['Minjun Seojun Jihoon Junho Hyunwoo Sungmin Donghyun Jaehyun Youngho Taeyang Woojin Jinwoo Seungho Kyungho Sangwoo Minho Jiho Dohyun Junseo Hyunjun Taehyun Yongsoo Inho Changmin',
      'Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim Han Oh Seo Shin Kwon Hwang Ahn Song Ryu Hong Jeon Ko Moon Yang Son Bae Baek Heo Nam Shim Noh Ha Joo Woo Koo Min Jin Byun Chung Eom'],
    Iran: ['Ali Reza Mehdi Hossein Amir Saeed Milad Omid Karim Ehsan Vahid Majid Morteza Masoud Farshad Kaveh Arash Babak Navid Siavash Payam Hamid Sina Pouya',
      'Ahmadi Mohammadi Hosseini Rezaei Karimi Moradi Jafari Rahimi Hashemi Ebrahimi Heidari Mousavi Ghasemi Sadeghi Akbari Kazemi Rostami Soltani Bagheri Amini Salehi Yousefi Najafi Shahbazi Ghorbani Nazari Mahmoudi Kamali Abbasi Tehrani Shirazi Esfahani Farahani Zamani Norouzi Bahrami Daneshvar Golzar Parvizi Sharifi'],
    Colombia: ['Juan Andres Camilo Sebastian Santiago Daniel Felipe Mateo David Jhon Carlos Luis Dario Yerson Cristian Edwin Fredy Wilmar Jair Stiven Brayan Kevin Harold Esteban',
      'Rodriguez Gomez Gonzalez Martinez Garcia Lopez Hernandez Sanchez Ramirez Perez Diaz Munoz Rojas Moreno Jimenez Vargas Torres Castro Gutierrez Ortiz Valencia Mosquera Cordoba Palacios Murillo Quintero Cardona Restrepo Ospina Giraldo Arias Mejia Salazar Zapata Hurtado Renteria Angulo Caicedo Bedoya Londono'],
    Uruguay: ['Federico Nicolas Sebastian Matias Diego Martin Facundo Gaston Maximiliano Rodrigo Agustin Bruno Mathias Guillermo Alvaro Pablo Emiliano Joaquin Ignacio Santiago Gonzalo Marcelo Camilo Leandro',
      'Rodriguez Gonzalez Martinez Fernandez Garcia Silva Pereira Perez Lopez Suarez Sosa Olivera Cabrera Nunez Alvarez Acosta Gimenez Ferreira Viera Techera Machado Larrosa Duarte Correa Delgado Castro Ramos Medina Hernandez Mendez Rocha Barreto Cardozo Pintos Silvera Umpierrez Vidal Arias Bentos Lemos'],
    Australia: ['Jack Lachlan Cooper Riley Angus Mitchell Jayden Bailey Harrison Flynn Darcy Beau Callan Hamish Brodie Jake Zac Nathan Tom Dylan Corey Shane Heath Jarrod',
      'Smith Jones Williams Brown Wilson Taylor Johnson White Anderson Nguyen Ryan Kelly Murphy Walsh Hogan Doyle Burns Hughes Mitchell Campbell Stewart McKenzie Gibson Lawson Barrett Harvey Pearson Fleming Sheridan Hayes Dunn Quinn Maloney Petrovic Rossi Costa Mackay Whelan Brady Carroll'],
    'New Zealand': ['Liam Jack Oliver Mason Luke Caleb Josh Ben Sam Tane Nikau Wiremu Tama Hemi Finn Toby Blair Marcus Ryan Logan Hayden Jesse Callum Connor',
      'Smith Wilson Williams Brown Taylor Jones Anderson Thompson Walker Scott Reid Campbell Young Mitchell Clark King Fraser Hughes Bell Thomson Ngata Parata Tamihana Henare Rangi Walters Hohepa Tautari Paki Tipene Mahuta Wihongi Marshall Palmer Burgess McLean Sutherland Hewitt Barclay Drummond']
  };
  var READY = {};
  function real(n) { return NAMES[n] ? n : (FL.ONCE && NAMES[FL.ONCE[n]]) ? FL.ONCE[n] : 'England'; }
  function names(n) { n = real(n); return READY[n] || (READY[n] = NAMES[n].map(function (s) { return s.split(' '); })); }
  FL.NATIONS = Object.keys(NAMES);
  /* The first so many of them: where the foreigners in a squad come from. */
  FL.COMMON = 16;
  /* Where a youth scout can be sent, and who plays football there. */
  FL.CONTINENTS = {
    Europe: ['England', 'Scotland', 'Wales', 'Ireland', 'Spain', 'Italy', 'France', 'Germany', 'Netherlands', 'Portugal', 'Norway', 'Serbia'],
    Africa: ['Ghana', 'Morocco', 'Nigeria', 'Senegal'],
    'North America': ['Canada', 'Mexico', 'USA'],
    Asia: ['Iran', 'Japan', 'South Korea'],
    'South America': ['Argentina', 'Brazil', 'Colombia', 'Uruguay'],
    Oceania: ['Australia', 'New Zealand']
  };
  /* A country in a sentence: 'from the USA'. */
  FL.place = function (n) { return n === 'USA' || n === 'Netherlands' ? 'the ' + n : n; };

  /* Until the real world a name was four made-up syllables in the sound of
     an invented country. It still is, out of sight: the four numbers are
     drawn as they always were and make his key, and his real name is looked
     up with the key. So whoever is made after a name is the man he always
     was, and a practice side is the same eleven it was under another name:
     every check on the matches was tuned on those men. */
  var SOUNDS = {
    Merrow: ['Bra Cal Den El Fen Gar Hol Iv Jor Kel Lor Mar Nev Os Per Quil Ror Sev Tam Ul Ves Wil Yor Zan', 'an ek in o ric us en ard il ov am eth is or',
      'Ald Bram Cor Dray Esk Farn Gris Hask Inver Jast Kest Lund Mor Nor Ost Pell Quen Rav Stav Thorn Umber Vant Wex Yarr Zell', 'ick ane or by holt ley en mere ova ski row well ard ish oke ano ett une dale ix'],
    Castravia: ['Al Ber Cris Dar Emi Fa Gon Hu Is Jo Lu Man Ni Ra San To', 'aro ino elio ito erto abio ando io enzo uel', 'Mon Cal Var Rom Sal Tor Bel Cor Quin Ver Zar Pal', 'tero vera dasco enza agra illo anza udo erez oza ador'],
    Tavaro: ['An Bru Ce Da En Fe Gia Lo Ma Ni Pa Ro Sa Vi', 'dro no sare rio zo derico co renzo teo colo olo berto', 'Bel Cas Dor Fer Gal Lom Mar Pel Riv Tos Val Zam', 'letti one ini asco uzzi ardi ella essi orno anti'],
    Lirien: ['Al Ba Cor Di Et Fa Gau Hu Ju Lu Ma No Re Thi', 'ain stien entin dier ienne bien tier go lien cien thieu el mi bault', 'Bau Cha Del Fon Gir Lau Mor Per Ros Sor Val Ver', 'mont lier ache tenay ard ent eau elle ignac ois'],
    Ostrel: ['Al Ben Cas Die Em Flo Han Jo Kon Lu Mor No Ot Rud', 'brecht jamin par ter il rian nes hann rad kas itz ah to olf', 'Bren Dor Eich Fal Gro Hein Kess Lan Mul Reu Stein Wald', 'ner mann hof berg ler rath inger feld ke haus'],
    Drennow: ['Al Bo Da Dra Go Iv Kos Mi Ni Pav Ra Ste Vla Zor', 'ek ris mir gan ran an ta lan kola el dek fan do in', 'Bel Dra Gor Jan Kov Lis Mar Nov Pet Rad Sto Zel', 'ovic enko ak insky ov ar ic uk anov ek'],
    Haldmark: ['An Bjo Ei Fre Gun Ha Jon Kje Lar Mag Ni Ol Sig Tor', 'ders rn nar drik nar kon as til s nus ls af urd stein', 'Aas Berg Dahl Ek Fjel Hol Kron Lind Nor Sand Skar Vik', 'sen gaard strom vik lund moen heim dal nes by'],
    Kassandu: ['Ka Odu Te Ma Se Ba Yo Da Ne Ju Ako Zu', 'ndo kari mba la bo sso ye ku ri ma', 'Mban Oso Kwa Dia Tan Ado Balo Chi Ngu Sema Okan Faye', 'da ro sha llo ko wu gun mbe ru ti la ne']
  };
  var KEY = { England: 'Merrow', Spain: 'Castravia', Italy: 'Tavaro', France: 'Lirien', Germany: 'Ostrel', Serbia: 'Drennow', Norway: 'Haldmark', Nigeria: 'Kassandu' }, HEARD = {};
  function sounds(n) { n = KEY[real(n)] || 'Merrow'; return HEARD[n] || (HEARD[n] = SOUNDS[n].map(function (s) { return s.split(' '); })); }
  function hash(s) { var h = 2166136261, i; for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; }
  /* The name that goes with a key. again: the next one, when a team-mate has it already. */
  FL.nameOf = function (nation, key, again) { var l = names(nation), h = hash(key + (again ? '+' + again : '')); return { first: l[0][h % l[0].length], last: l[1][(h >>> 9) % l[1].length] }; };

  var ATTRS = ['pace', 'stamina', 'strength', 'passing', 'shooting', 'dribbling', 'tackling', 'positioning', 'heading', 'keeping'];
  FL.ATTRS = ATTRS;
  FL.POSITIONS = ['GK', 'CB', 'FB', 'CM', 'WM', 'ST'];
  FL.POS_NAME = { GK: 'Goalkeeper', CB: 'Centre-back', FB: 'Full-back', CM: 'Midfielder', WM: 'Winger', ST: 'Striker' };

  /* How each position differs from the player's general level. */
  var SHAPES = FL.SHAPES = {
    GK: { pace: -18, stamina: -8, strength: 0, passing: -8, shooting: -30, dribbling: -26, tackling: -26, positioning: 4, heading: -14, keeping: 6 },
    FB: { pace: 5, stamina: 6, strength: 0, passing: 0, shooting: -16, dribbling: -2, tackling: 5, positioning: 3, heading: -2, keeping: -60 },
    CB: { pace: -5, stamina: 0, strength: 9, passing: -5, shooting: -20, dribbling: -12, tackling: 9, positioning: 7, heading: 9, keeping: -60 },
    CM: { pace: 0, stamina: 8, strength: 0, passing: 8, shooting: 0, dribbling: 3, tackling: 1, positioning: 3, heading: -3, keeping: -60 },
    WM: { pace: 8, stamina: 5, strength: -5, passing: 4, shooting: 1, dribbling: 8, tackling: -8, positioning: -2, heading: -8, keeping: -60 },
    ST: { pace: 5, stamina: -2, strength: 3, passing: -3, shooting: 10, dribbling: 5, tackling: -18, positioning: 4, heading: 5, keeping: -60 }
  };
  /* What matters in each position. Weights add up to 1. */
  var NEEDS = FL.NEEDS = {
    GK: { keeping: 0.72, positioning: 0.14, passing: 0.06, pace: 0.04, strength: 0.04 },
    CB: { tackling: 0.30, positioning: 0.22, heading: 0.18, strength: 0.14, pace: 0.10, passing: 0.06 },
    FB: { tackling: 0.24, pace: 0.20, positioning: 0.16, stamina: 0.14, passing: 0.14, dribbling: 0.12 },
    CM: { passing: 0.30, dribbling: 0.14, positioning: 0.14, stamina: 0.14, tackling: 0.14, shooting: 0.08, strength: 0.06 },
    WM: { pace: 0.24, dribbling: 0.26, passing: 0.20, shooting: 0.12, stamina: 0.10, positioning: 0.08 },
    ST: { shooting: 0.34, pace: 0.16, dribbling: 0.14, positioning: 0.14, heading: 0.12, strength: 0.10 }
  };
  var OFFSET = {};
  Object.keys(NEEDS).forEach(function (p) { var s = 0; for (var k in NEEDS[p]) s += NEEDS[p][k] * SHAPES[p][k]; OFFSET[p] = s; });

  /* How good he is in a position, on the same scale as a club's level. The
     game reckons with this one: prices, wages, who is picked, who wins. */
  FL.rate = function (attrs, pos) { var s = -OFFSET[pos], w = NEEDS[pos]; for (var k in w) s += w[k] * attrs[k]; return s; };
  /* And his rating, the number people see: the average of the skills his
     position needs, each for its share, and of nothing else. That is 3 to 6
     more, because a man of a club's level is better than it at his own job.
     FL.level goes back. Turn it before rounding, never after. */
  FL.shown = function (v, pos) { return v + OFFSET[pos]; };
  FL.level = function (v, pos) { return v - OFFSET[pos]; };

  /* How well a man of one position fills another, 0 to 1. */
  var FITS = { CBFB: 0.93, FBCB: 0.90, FBWM: 0.92, WMFB: 0.88, CMWM: 0.93, WMCM: 0.92, WMST: 0.93, STWM: 0.91, CMCB: 0.88, CBCM: 0.86, CMST: 0.88, STCM: 0.86, CMFB: 0.88, FBCM: 0.87 };
  FL.fits = function (from, to) { return from === to ? 1 : from === 'GK' || to === 'GK' ? 0.35 : FITS[from + to] || 0.80; };

  /* A formation slot: position, depth 0 (back line) to 1 (front line),
     side -1 (left) to 1 (right), shirt number, and its short label. */
  var BACK4 = [['GK', 0, 0, 1, 'GK'], ['FB', 0.05, -0.82, 3, 'LB'], ['CB', 0, -0.27, 5, 'CB'], ['CB', 0, 0.27, 6, 'CB'], ['FB', 0.05, 0.82, 2, 'RB']];
  var BACK3 = [['GK', 0, 0, 1, 'GK'], ['CB', 0.02, -0.5, 5, 'CB'], ['CB', 0, 0, 6, 'CB'], ['CB', 0.02, 0.5, 3, 'CB']];
  FL.FORMATIONS = {
    '4-4-2': BACK4.concat([['WM', 0.52, -0.85, 11, 'LM'], ['CM', 0.42, -0.26, 4, 'CM'], ['CM', 0.5, 0.26, 8, 'CM'], ['WM', 0.52, 0.85, 7, 'RM'], ['ST', 0.95, -0.22, 10, 'ST'], ['ST', 1, 0.24, 9, 'ST']]),
    '4-3-3': [BACK4[0], ['FB', 0.07, -0.82, 3, 'LB'], BACK4[2], BACK4[3], ['FB', 0.07, 0.82, 2, 'RB'], ['CM', 0.34, 0, 4, 'DM'], ['CM', 0.52, -0.42, 8, 'CM'], ['CM', 0.52, 0.42, 10, 'CM'], ['WM', 0.9, -0.8, 11, 'LW'], ['ST', 1, 0, 9, 'ST'], ['WM', 0.9, 0.8, 7, 'RW']],
    '4-2-3-1': BACK4.concat([['CM', 0.33, -0.25, 4, 'DM'], ['CM', 0.36, 0.25, 8, 'CM'], ['WM', 0.72, -0.8, 11, 'LM'], ['CM', 0.70, 0, 10, 'AM'], ['WM', 0.72, 0.8, 7, 'RM'], ['ST', 1, 0, 9, 'ST']]),
    '4-5-1': BACK4.concat([['WM', 0.56, -0.85, 11, 'LM'], ['CM', 0.46, -0.36, 8, 'CM'], ['CM', 0.34, 0, 4, 'DM'], ['CM', 0.46, 0.36, 10, 'CM'], ['WM', 0.56, 0.85, 7, 'RM'], ['ST', 1, 0, 9, 'ST']]),
    '3-5-2': BACK3.concat([['WM', 0.44, -0.9, 11, 'LM'], ['CM', 0.46, -0.36, 8, 'CM'], ['CM', 0.32, 0, 4, 'DM'], ['CM', 0.50, 0.36, 10, 'CM'], ['WM', 0.44, 0.9, 7, 'RM'], ['ST', 0.95, -0.22, 2, 'ST'], ['ST', 1, 0.24, 9, 'ST']]),
    '5-3-2': [BACK3[0], ['FB', 0.14, -0.88, 3, 'LB'], ['CB', 0.02, -0.45, 5, 'CB'], BACK3[2], ['CB', 0.02, 0.45, 4, 'CB'], ['FB', 0.14, 0.88, 2, 'RB'], ['CM', 0.48, -0.42, 8, 'CM'], ['CM', 0.38, 0, 7, 'DM'], ['CM', 0.48, 0.42, 10, 'CM'], ['ST', 0.95, -0.22, 11, 'ST'], ['ST', 1, 0.24, 9, 'ST']],
    '3-4-3': BACK3.concat([['WM', 0.48, -0.88, 2, 'LM'], ['CM', 0.40, -0.25, 4, 'CM'], ['CM', 0.46, 0.25, 8, 'CM'], ['WM', 0.48, 0.88, 7, 'RM'], ['WM', 0.90, -0.66, 11, 'LW'], ['ST', 1, 0, 9, 'ST'], ['WM', 0.90, 0.66, 10, 'RW']])
  };

  /* A club's twenty-two: how many of each position, and a rough pecking order. */
  FL.SQUAD_PLAN = { GK: 2, CB: 4, FB: 4, CM: 5, WM: 4, ST: 3 };

  FL.makeName = function (rng, nation) {
    var s = sounds(nation), key = rng.pick(s[0]) + rng.pick(s[1]) + ' ' + rng.pick(s[2]) + rng.pick(s[3]), n = FL.nameOf(nation, key);
    n.key = key;
    return n;
  };

  FL.makeLook = function (rng) { return { skin: rng.int(0, 4), hair: rng.int(0, 4), style: rng.int(0, 3) }; };

  /* Attributes for a position around a level. spread is how lumpy he is. */
  FL.makeAttrs = function (rng, pos, level, spread) {
    var shape = SHAPES[pos], a = {}, sum;
    for (var i = 0; i < ATTRS.length; i++) a[ATTRS[i]] = level + shape[ATTRS[i]] + rng.gauss() * (spread === undefined ? 7 : spread);
    // nudge the whole man so that his rating comes out at the level asked for
    sum = level - FL.rate(a, pos);
    for (i = 0; i < ATTRS.length; i++) a[ATTRS[i]] = FL.clamp(a[ATTRS[i]] + sum, 5, 98);
    return a;
  };

  FL.makePlayer = function (rng, pos, level, nation) {
    var a = FL.makeAttrs(rng, pos, level + rng.gauss() * 4), n = FL.makeName(rng, nation);
    for (var k in a) a[k] = Math.round(a[k]);
    // what he is known for goes by his name, and takes nothing from the dice everything else is made with
    var known = FL.Traits.deal(pos, a, FL.rate(a, pos), function (k) { return new FL.Rng('trait:' + n.key.replace(' ', '') + pos + k).next(); });
    return { first: n.first, last: n.last, key: n.key, pos: pos, attrs: a, look: FL.makeLook(rng), traits: known };
  };

  /* A match-ready side for a one-off game: eleven to start and seven spare. */
  FL.makeTeam = function (club, seed) {
    // a club that stands where one of the invented world stood is made from that one's name, so its men are the same men
    var rng = new FL.Rng((club.was || club.name) + ':' + seed), slots = FL.FORMATIONS[club.formation], used = {}, taken = {};
    function man(pos, level, num) {
      var p = FL.makePlayer(rng, pos, level, club.nation), n, k;
      while (used[p.key.split(' ')[1]]) { n = FL.makeName(rng, club.nation); p.key = n.key; p.first = n.first; p.last = n.last; }
      used[p.key.split(' ')[1]] = true; p.num = num;
      // and no two of a side have the same surname
      for (k = 1; taken[p.last] && k < 60; k++) { n = FL.nameOf(club.nation, p.key, k); p.first = n.first; p.last = n.last; }
      taken[p.last] = true;
      return p;
    }
    var players = slots.map(function (s) { return man(s[0], club.level, s[3]); });
    var bench = ['GK', 'CB', 'FB', 'CM', 'WM', 'ST', 'CM'].map(function (pos, i) { return man(pos, club.level - 4, 12 + i); });
    return { name: club.name, short: club.short, club: club, kit: club.kit, keeper: club.keeper, formation: club.formation, players: players, bench: bench };
  };

  /* How strong a club's eleven is in a friendly: attack, midfield, defence
     (with the keeper) and all together, each the average rating of the men
     there. level: all together, on the scale of a club's level. */
  var known = {};
  FL.strength = function (club) {
    if (known[club.id]) return known[club.id];
    var slots = FL.FORMATIONS[club.formation], sum = [0, 0, 0], n = [0, 0, 0], level = 0;
    FL.makeTeam(club, 'squad').players.forEach(function (p, i) {
      var s = slots[i], k = s[0] === 'ST' || (s[0] === 'WM' && s[1] > 0.8) ? 0 : s[0] === 'CM' || s[0] === 'WM' ? 1 : 2;
      var r = FL.rate(p.attrs, s[0]); level += r; sum[k] += FL.shown(r, s[0]); n[k]++;
    });
    return (known[club.id] = { att: Math.round(sum[0] / n[0]), mid: Math.round(sum[1] / n[1]), def: Math.round(sum[2] / n[2]), all: Math.round((sum[0] + sum[1] + sum[2]) / 11), level: Math.round(level / 11) });
  };
  /* The home side's share of the points, 0 to 1. Fitted to 38,000 matches
     played out by sim/story.js; being at home is worth about 2. */
  FL.favour = function (home, away) { return 1 / (1 + Math.exp(-(FL.strength(home).level - FL.strength(away).level + 2) / 8.8)); };
})(typeof window !== 'undefined' ? window : globalThis);
