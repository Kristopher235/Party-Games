// Monopoly board themes. One shared place for the names and colours of every
// edition: the server puts the chosen theme's names, palette and labels in
// the view, and every screen (2D board, 3D board, phones) reads them from
// there. Prices, rents and rules never change with the theme.
//
// names: one entry per board space (40). Corners and card spaces keep their
// classic names. palette: one colour per set, in the same colour family as
// the classic board, so "the light blue set" still means something.
// stationWord: how a deed card talks about the four railroad spaces
// ("If 2 railroads are owned"). sub: the edition line under the logo.
// decks: the names of the two card piles. jailWord / jailIn: the words in
// the jail corner; jailName: Jail in the log ("goes to the Bunker"). cell / center: the board's paper colours (optional).
// freeIcon: 'car' (default) or 'flag' for the Free Parking corner.
// stationOne: one railroad space on cards ("Advance to the nearest Cart").
// cards: the theme's own words for a Chance or Chest card, by the card's id
// in games/monopoly.js (c1..c16 Chance, k1..k16 Chest). Amounts must match.

const CLASSIC_NAMES = [
  'GO', 'Mediterranean Avenue', 'Community Chest', 'Baltic Avenue', 'Income Tax',
  'Reading Railroad', 'Oriental Avenue', 'Chance', 'Vermont Avenue', 'Connecticut Avenue',
  'Just Visiting', 'St. Charles Place', 'Electric Company', 'States Avenue', 'Virginia Avenue',
  'Pennsylvania Railroad', 'St. James Place', 'Community Chest', 'Tennessee Avenue', 'New York Avenue',
  'Free Parking', 'Kentucky Avenue', 'Chance', 'Indiana Avenue', 'Illinois Avenue',
  'B&O Railroad', 'Atlantic Avenue', 'Ventnor Avenue', 'Water Works', 'Marvin Gardens',
  'Go To Jail', 'Pacific Avenue', 'North Carolina Avenue', 'Community Chest', 'Pennsylvania Avenue',
  'Short Line', 'Chance', 'Park Place', 'Luxury Tax', 'Boardwalk'
];

const CLASSIC_PALETTE = {
  brown: '#955436', lightblue: '#aae0fa', pink: '#d93a96', orange: '#f7941d',
  red: '#ed1b24', yellow: '#fef200', green: '#1fb25a', darkblue: '#0072bb'
};

// Only the spaces a theme renames: index -> name.
function withNames(map) {
  return CLASSIC_NAMES.map((n, i) => (map[i] != null ? map[i] : n));
}

const THEMES = [
  {
    id: 'classic', label: 'Classic', sub: '', emoji: '🎩', stationOne: 'Railroad',
    blurb: 'The standard board.',
    stationWord: 'railroads',
    decks: { chance: 'Chance', chest: 'Community Chest' }, jailWord: 'Jail',
    names: CLASSIC_NAMES.slice(),
    palette: CLASSIC_PALETTE
  },
  {
    id: 'hawley', label: 'Hawley', sub: 'Hawley, Minnesota Edition', emoji: '🤠', stationOne: 'Route',
    cards: {
      c2: 'Caught tubing the Buffalo River after dark. Go straight to Jail.',
      c3: 'Your truck got stuck on a gravel road. Pay $50 for a tow.',
      c4: 'The Nuggets won the section title! The bank pays you $100.',
      c5: 'Your sweet corn stand had a big week. Collect $50.',
      c8: 'Lefse for the whole table! Pay each player $25.',
      c11: 'You missed the turn off Highway 10. Go back 3 spaces.',
      c12: 'You won the bull riding pot at the Hawley Rodeo! Collect $150.',
      c15: 'You sold an old tractor at the threshing show. Collect $75.',
      c16: 'A deer jumped out on Highway 10. Pay $75 for the bumper.',
      k2: 'Bait and tackle run before the opener. Pay $50.',
      k6: 'Refund from the city utility. Collect $75.',
      k8: 'You owe everyone a hotdish. Pay each player $10.',
      k9: 'You found $25 in your snowmobile suit.',
      k10: 'Speeding through town on Main Street. Pay $100.',
      k12: 'Your pie took first at the county fair. Collect $200!',
      k14: 'Garage sale in Prairie Hills. Collect $50.',
      k16: 'The Empire Builder blew through and you tried to wave it down. Go to Jail.'
    },
    blurb: 'Real Hawley spots: the Trailer Park and the landfill on the cheap end, Prairie Hills and the Golf Club at the top.',
    stationWord: 'routes',
    cell: '#efe3cc', center: '#e6d3ad',
    names: withNames({
      1: 'The Trailer Park', 3: 'Clay County Landfill', 4: 'Lefse Tax',
      5: 'BNSF Tracks', 6: 'Subway', 8: 'Hot Stuff Pizza', 9: 'Dairy Queen',
      11: 'Spot Lite Bar', 12: 'Hawley Public Utilities', 13: 'Three Fingers Pub', 14: 'Riverside Inn',
      15: 'Highway 10', 16: 'Hawley Post Office', 18: 'Hawley Public Library', 19: 'Hawley Community Center',
      21: "Carl's Lefse", 23: 'Fill Thy Cup', 24: 'Hawley Rodeo Grounds',
      25: 'Hawley Airport', 26: 'Hawley City Hall', 27: 'Hawley High School', 28: 'Water Tower', 29: 'Bell Bank',
      31: 'Buffalo River', 32: 'Lee Lake', 34: 'Buffalo River State Park',
      35: 'Empire Builder', 37: 'Prairie Hills', 38: 'Mosquito Tax', 39: 'Hawley Golf Club'
    }),
    palette: {
      brown: '#7b4f2c', lightblue: '#79b9d9', pink: '#cf6f9b', orange: '#e2832b',
      red: '#b8352f', yellow: '#eec43a', green: '#2f7d3b', darkblue: '#24406f'
    }
  },
  {
    id: 'fm', label: 'Fargo-Moorhead', sub: 'Fargo-Moorhead Edition', emoji: '🦬', stationOne: 'Route',
    cards: {
      c2: 'Caught ice fishing without a license. Go straight to Jail.',
      c3: 'Your car got stuck in a snowbank. Pay $50 for a tow.',
      c4: 'The Bison won it all! The bank pays you $100.',
      c11: 'Construction on 13th Avenue. Go back 3 spaces.',
      c12: 'You won the meat raffle! Collect $150.',
      c16: 'A pothole on I-94 took out a tire. Pay $75.',
      k2: 'Spring flood sandbags. Pay $50.',
      k8: 'You owe everyone a hotdish. Pay each player $10.',
      k9: 'You found $25 in your parka.',
      k10: 'Speeding ticket on Highway 10. Pay $100.',
      k12: 'Your pie took first at the Red River Valley Fair. Collect $200!',
      k16: 'Parked on the wrong side during a snow emergency. Go to Jail.'
    },
    blurb: 'Fargo and Moorhead landmarks: the Moorhead Center Mall on the cheap end, Block 9 Tower and the Fargo Country Club at the top.',
    stationWord: 'routes',
    cell: '#d6ecd8', center: '#cde6d0',
    names: withNames({
      // Dec 15 redo: real buildings and places, not areas or roads, priced by how fancy or cool the spot is
      // (cheapest browns up to the dark blues). More than one golf course is fine.
      1: 'Moorhead Center Mall', 3: 'Northport Shopping Center', 4: 'Sandbag Duty',
      5: 'Highway 10', 6: 'Bonanzaville', 8: 'Trollwood Park', 9: 'Fargo Civic Center',
      11: 'MSUM', 12: 'Moorhead Public Service', 13: 'Concordia College', 14: 'Red River Zoo',
      15: 'Interstate 94', 16: 'Fargo Air Museum', 18: 'Edgewood Golf Course', 19: 'West Acres Mall',
      21: 'Hjemkomst Center', 23: 'Plains Art Museum', 24: 'NDSU',
      25: 'Hector Airport', 26: 'Scheels Arena', 27: 'Fargo Theatre', 28: 'Red River Water', 29: 'Hotel Donaldson',
      31: 'Fargodome', 32: 'Broadway Square', 34: 'Radisson Fargo',
      35: 'Great Northern Depot', 37: 'Block 9 Tower', 38: 'Snow Emergency', 39: 'Fargo Country Club'
    }),
    palette: {
      brown: '#7a5230', lightblue: '#6cb8db', pink: '#d97ca8', orange: '#ee8a24',
      red: '#c8323a', yellow: '#f6c52b', green: '#0b6b4c', darkblue: '#1e3a70'
    }
  },
  {
    id: 'northpole', label: 'North Pole', sub: 'North Pole Edition', emoji: '🎅', stationOne: 'Line',
    cards: {
      c2: 'Caught peeking at the presents. Go straight to Jail.',
      c3: 'You forgot the cookies for Santa. Pay $50.',
      c4: 'Your snowman went viral. The bank pays you $100.',
      c8: 'Hot cocoa for everyone! Pay each player $25.',
      c12: 'You won the gingerbread house contest! Collect $150.',
      c16: 'Your sleigh clipped a chimney. Pay $75 for repairs.',
      k2: 'Reindeer checkup. Pay $50.',
      k8: 'You owe everyone a candy cane. Pay each player $10.',
      k10: 'Sleigh speeding ticket. Pay $100.',
      k12: 'You won the ugly sweater contest. Collect $200!',
      k16: 'You made the naughty list. Go to Jail.',
      c1: 'Hitch a ride on Santa’s sleigh. Advance to GO and collect $200.',
      c5: 'Caroling pays off! Collect $50 in tips.',
      k3: 'Santa signed your pardon. Get Out of Jail Free! Keep it until you need it.',
      k6: 'Grandma mailed you a Christmas card with cash inside. Collect $75.'
    },
    blurb: 'Candy Cane Lane, the Reindeer Stables and Santa’s Workshop. Jail is the Naughty List.',
    stationWord: 'lines',
    decks: { chance: 'Chance', chest: 'Gift Box' }, cell: '#fbf4ea', center: '#e2efe0', // cream paper, pine green middle
    names: withNames({
      1: 'Snowball Alley', 2: 'Gift Box', 17: 'Gift Box', 33: 'Gift Box', 3: 'Icicle Lane', 4: 'Gift Budget',
      5: 'North Pole Express', 6: 'Candy Cane Lane', 8: 'Gingerbread Row', 9: 'Peppermint Place',
      11: 'Mistletoe Way', 12: 'Northern Lights', 13: 'Fireside Court', 14: 'Snowflake Square',
      15: 'Sleigh Line', 16: 'Reindeer Stables', 18: 'Snowman Hill', 19: 'Elf Village',
      21: 'Ice Rink', 23: 'Sugar Plum Street', 24: 'Frosty Park',
      25: 'Reindeer Route', 26: 'Ornament Avenue', 27: 'Tinsel Terrace', 28: 'Hot Cocoa Works', 29: 'Jingle Bell Plaza',
      31: 'Sleigh Garage', 32: 'Wrapping Hall', 34: 'Cookie Kitchen',
      35: 'Snow Train', 37: 'Mrs. Claus Manor', 38: 'Coal in Stocking', 39: 'Santa’s Workshop'
    }),
    palette: {
      brown: '#6e4127', lightblue: '#9fd8ef', pink: '#ef94b6', orange: '#ee8636',
      red: '#c8102e', yellow: '#f2c440', green: '#1d7a43', darkblue: '#1b2f6b'
    }
  },
  {
    id: 'world', label: 'World Tour', sub: 'World Tour Edition', emoji: '🌍', stationOne: 'Route',
    cards: {
      c2: 'You lost your passport at customs. Go straight to Jail.',
      c3: 'You missed your connecting flight. Pay $50.',
      c4: 'Your travel vlog went viral. The bank pays you $100.',
      c12: 'You won a street food contest! Collect $150.',
      c16: 'Your luggage went to the wrong continent. Pay $75.',
      k10: 'Overweight bag fee. Pay $100.',
      k16: 'Caught sneaking souvenirs past customs. Go to Jail.'
    },
    blurb: 'Famous landmarks around the globe, from Angkor Wat to the Eiffel Tower.',
    stationWord: 'routes',
    cell: '#f2e9d2', center: '#e8dab7',
    // Dec 15: landmarks in place of cities (Kris's pick). Cheapest to dearest, roughly by fame.
    names: withNames({
      1: 'Angkor Wat', 3: 'Petra', 4: 'Passport Fee',
      5: 'Atlantic Ferry', 6: 'Machu Picchu', 8: 'Kilimanjaro', 9: 'Niagara Falls',
      11: 'Chichén Itzá', 12: 'Solar Grid', 13: 'Hagia Sophia', 14: 'Table Mountain',
      15: 'Silk Road Rail', 16: 'Neuschwanstein', 18: 'Acropolis', 19: 'Sagrada Família',
      21: 'Christ the Redeemer', 23: 'Taj Mahal', 24: 'Sydney Opera House',
      25: 'Pacific Airways', 26: 'Colosseum', 27: 'Pyramids of Giza', 28: 'Ocean Water', 29: 'Burj Khalifa',
      31: 'Great Wall', 32: 'Mount Fuji', 34: 'Big Ben',
      35: 'Polar Flight', 37: 'Statue of Liberty', 38: 'Duty Free', 39: 'Eiffel Tower'
    }),
    palette: {
      brown: '#8d5b36', lightblue: '#5fc0dc', pink: '#e2779f', orange: '#f28a2e',
      red: '#d93a3a', yellow: '#f5cf3a', green: '#2f9e64', darkblue: '#24427e'
    }
  },
  {
    id: 'companies', label: 'Big Companies', sub: 'Big Companies Edition', emoji: '🏢', stationOne: 'Carrier',
    // Dec 15: replaces Space Race in the picker. Company names only, no logos. Smaller
    // companies on the cheap spots, the biggest on the top spots. Normal money.
    cards: {
      c1: 'Your startup got funded. Advance to GO. Collect $200.',
      c2: 'You hit Reply All on the whole company. Go straight to HR.',
      c3: 'You expensed a fancy lunch by mistake. Pay $50.',
      c4: 'Your product demo went viral. The bank pays you $100.',
      c5: 'Quarterly dividend! Collect $50.',
      c6: 'Advance to the nearest Carrier. If owned, pay double rent.',
      c8: 'Team lunch is on you! Pay each player $25.',
      c10: 'Get Out of HR Free! Keep this card for a rough meeting.',
      c11: 'The meeting ran long. Go back 3 spaces.',
      c12: 'You won the office fantasy league! Collect $150.',
      c16: 'You spilled coffee on your laptop. Pay $75 for repairs.',
      k3: 'Get Out of HR Free! Keep this card for a rough meeting.',
      k16: 'You microwaved fish in the break room. Go to HR.'
    },
    blurb: 'Real big companies, from Crocs and Domino\'s up to Nvidia and Apple.',
    stationWord: 'carriers',
    decks: { chance: 'Earnings Call', chest: 'Board Meeting' }, jailWord: 'HR', jailIn: 'In', jailName: 'HR',
    cell: '#eef0f2', center: '#dfe4e8',
    names: withNames({
      1: 'Crocs', 2: 'Board Meeting', 3: "Domino's", 4: 'Corporate Tax',
      5: 'FedEx', 6: 'Chipotle', 7: 'Earnings Call', 8: 'Spotify', 9: 'Airbnb',
      10: 'Just Visiting', 11: 'Uber', 12: 'Verizon', 13: 'Starbucks', 14: 'Nike',
      15: 'UPS', 16: 'Disney', 17: 'Board Meeting', 18: 'Netflix', 19: 'Costco',
      20: 'Coffee Break', 21: 'Coca-Cola', 22: 'Earnings Call', 23: 'Visa', 24: 'Walmart',
      25: 'Delta', 26: 'Tesla', 27: 'Anthropic', 28: 'AT&T', 29: 'Meta',
      30: 'Go To HR', 31: 'Amazon', 32: 'Google', 33: 'Board Meeting', 34: 'Microsoft',
      35: 'Southwest', 36: 'Earnings Call', 37: 'Nvidia', 38: 'Audit Fee', 39: 'Apple'
    }),
    palette: {
      brown: '#8b5a2b', lightblue: '#7cc4ea', pink: '#d63f8c', orange: '#f28c28',
      red: '#d7263d', yellow: '#f2c91e', green: '#1f9d55', darkblue: '#1f4fbf'
    }
  },
  {
    id: 'space', label: 'Space Race', sub: 'Space Race Edition', emoji: '🚀', stationOne: 'Port',
    cards: {
      c2: 'Caught joyriding the moon buggy. Go straight to Jail.',
      c3: 'You forgot to refill the oxygen. Pay $50.',
      c4: 'You found water on Mars! The bank pays you $100.',
      c8: 'Space ice cream for the whole crew! Pay each player $25.',
      c11: 'Your gravity slingshot misfired. Go back 3 spaces.',
      c16: 'A meteor dented your rocket. Pay $75 for repairs.',
      k2: 'Spacesuit repair. Pay $50.',
      k10: 'Ticket for breaking the speed of light. Pay $100.',
      k12: 'You won the zero gravity dance-off. Collect $200!',
      k16: 'Caught smuggling moon rocks. Go to Jail.'
    },
    blurb: 'From a crater camp to the Andromeda galaxy.',
    stationWord: 'ports',
    decks: { chance: 'Chance', chest: 'Supply Drop' }, cell: '#e6e3f4', center: '#d6d1ee',
    names: withNames({
      1: 'Crater Camp', 2: 'Supply Drop', 17: 'Supply Drop', 33: 'Supply Drop', 3: 'Moon Base', 4: 'Rocket Fuel',
      5: 'Launch Pad A', 6: 'Mercury', 8: 'Venus', 9: 'Mars',
      11: 'Phobos', 12: 'Solar Array', 13: 'Deimos', 14: 'Ceres',
      15: 'Orbit Station', 16: 'Io', 18: 'Europa', 19: 'Ganymede',
      21: 'Callisto', 23: 'Titan', 24: 'Enceladus',
      25: 'Warp Gate', 26: 'Saturn’s Rings', 27: 'Uranus', 28: 'Ice Mine', 29: 'Neptune',
      31: 'Pluto', 32: 'Kuiper Belt', 34: 'Oort Cloud',
      35: 'Star Port', 37: 'Alpha Centauri', 38: 'Space Junk Fine', 39: 'Andromeda'
    }),
    palette: {
      brown: '#7f5a44', lightblue: '#62c2ea', pink: '#d36fbe', orange: '#f07a2a',
      red: '#d6402e', yellow: '#f4c84a', green: '#2fa36b', darkblue: '#2c2f7e'
    }
  },
  {
    id: 'lotr', label: 'Lord of the Rings', sub: 'Middle-earth Edition', emoji: '💍', money: { post: ' gold', short: ' g' }, stationOne: 'Route',
    cards: {
      c1: 'Back to the Shire! Advance to GO. Collect $200.',
      c2: 'Captured by orcs on the road. Go straight to the Dungeon.',
      c3: 'Uninvited dwarves ate your pantry bare. Pay $50.',
      c4: 'You found a troll hoard. The bank pays you $100.',
      c5: 'Mushrooms from Farmer Maggot. Collect $50.',
      c8: 'You threw a long-expected party! Pay each player $25.',
      c9: 'Your eleventy-first birthday! Collect $25 from each player.',
      c10: 'Get Out of the Dungeon Free! Keep this card for a dark day.',
      c11: 'The mountain pass is snowed in. Go back 3 spaces.',
      c12: 'A riddle game in the dark goes your way! Collect $150.',
      c14: 'The innkeeper forgot your tab! Rent Holiday: the next rent you owe is free.',
      c15: 'You sold some old mithril. Collect $75.',
      c16: 'A cave troll smashed your cart. Pay $75.',
      k1: 'Your share of the dragon gold arrives. Collect $100.',
      k2: 'A healer from the Houses of Healing. Pay $50.',
      k3: 'Get Out of the Dungeon Free! Keep this card for a dark day.',
      k6: 'The Shirriffs refund your fine. Collect $75.',
      k8: 'You owe everyone second breakfast. Pay each player $10.',
      k9: 'You found $25 in an old waistcoat.',
      k10: 'Fined for fireworks without a wizard. Pay $100.',
      k12: 'Your pipe-weed took first prize. Collect $200!',
      k14: 'You sold old maps of the Lonely Mountain. Collect $50.',
      k15: 'You lost a bet on a game of riddles. Pay $25.',
      k16: 'Caught sneaking into the Mirkwood cellars. Go to the Dungeon.'
    },
    blurb: 'A long walk from Hobbiton to Minas Tirith and Mount Doom.',
    stationWord: 'routes',
    decks: { chance: 'Quest', chest: 'Hoard' }, jailWord: 'Dungeon', jailIn: 'In the', jailName: 'the Dungeon', freeIcon: 'mug',
    cell: '#efe6cf', center: '#e2d3ac',
    names: withNames({
      0: 'GO', 1: 'Hobbiton', 2: 'Hoard', 3: 'Bag End', 4: 'Bridge Toll',
      5: 'Great East Road', 6: 'Buckland', 7: 'Quest', 8: 'Bree', 9: 'Weathertop',
      10: 'Just Visiting', 11: 'Rivendell', 12: 'Palantír', 13: 'Mines of Moria', 14: 'Lothlórien',
      15: 'River Anduin', 16: 'Fangorn Forest', 17: 'Hoard', 18: 'Edoras', 19: "Helm's Deep",
      20: 'The Prancing Pony', 21: 'Isengard', 22: 'Quest', 23: 'Dead Marshes', 24: 'Osgiliath',
      25: 'Paths of the Dead', 26: 'Lake-town', 27: 'Dale', 28: 'Mirror of Galadriel', 29: 'Erebor',
      30: 'Go To The Dungeon', 31: 'Grey Havens', 32: 'Black Gate', 33: 'Hoard', 34: 'Barad-dûr',
      35: 'Flight of Eagles', 36: 'Quest', 37: 'Minas Tirith', 38: 'Dragon Tax', 39: 'Mount Doom'
    }),
    palette: {
      brown: '#7a5634', lightblue: '#8bbdcc', pink: '#b97aa4', orange: '#d4893a',
      red: '#a83a2c', yellow: '#d9b43e', green: '#4f7a3a', darkblue: '#2c3a5e'
    }
  },
  {
    id: 'starwars', label: 'Star Wars', sub: 'Galaxy Edition', emoji: '🪐', money: { post: ' credits', short: ' cr' }, stationOne: 'Lane',
    cards: {
      c1: 'Jump to hyperspace. Advance to GO. Collect $200.',
      c2: 'Caught smuggling spice. Go straight to Carbonite.',
      c3: 'Your droid needs a new motivator. Pay $50.',
      c4: 'You won big at a podrace. The bank pays you $100.',
      c5: 'A bounty paid out. Collect $50.',
      c8: 'Drinks for the whole cantina! Pay each player $25.',
      c9: 'Life day! Collect $25 from each player.',
      c10: 'Get Out of Carbonite Free! Keep this card for a cold day.',
      c11: 'Your hyperdrive failed. Go back 3 spaces.',
      c12: 'You won a hand of sabacc! Collect $150.',
      c14: 'The Empire lost your file! Rent Holiday: the next rent you owe is free.',
      c15: 'You sold some old droid parts. Collect $75.',
      c16: 'An asteroid dinged your ship. Pay $75 for repairs.',
      k1: 'Rebel back pay arrives. Collect $100.',
      k2: 'Bacta tank visit. Pay $50.',
      k3: 'Get Out of Carbonite Free! Keep this card for a cold day.',
      k6: 'Docking fee refund. Collect $75.',
      k8: 'You owe everyone blue milk. Pay each player $10.',
      k9: 'You found 25 credits in an old flight suit.',
      k10: 'Imperial speeding fine. Pay $100.',
      k12: 'You made the Kessel Run in record time. Collect $200!',
      k14: 'Junk sale on Jakku. Collect $50.',
      k15: 'You lost a bet on a game of holochess. Pay $25.',
      k16: 'You owe Jabba money. Go to Carbonite.'
    },
    blurb: 'From Jakku and Tatooine up to the Jedi Temple and Coruscant.',
    stationWord: 'lanes',
    decks: { chance: 'Force', chest: 'Holocron' }, jailWord: 'Carbonite', jailIn: 'In', jailName: 'Carbonite', freeIcon: 'ship',
    cell: '#dde3ee', center: '#c9d1e2',
    names: withNames({
      0: 'GO', 1: 'Jakku', 2: 'Holocron', 3: 'Tatooine', 4: 'Imperial Tax',
      5: 'Kessel Run', 6: 'Hoth', 7: 'Force', 8: 'Dagobah', 9: 'Endor',
      10: 'Just Visiting', 11: 'Bespin', 12: 'Kyber Crystals', 13: 'Kashyyyk', 14: 'Naboo',
      15: 'Corellian Run', 16: 'Mos Eisley Cantina', 17: 'Holocron', 18: "Jabba's Palace", 19: 'Cloud City',
      20: 'Docking Bay', 21: 'Mustafar', 22: 'Force', 23: 'Geonosis', 24: 'Kamino',
      25: 'Hydian Way', 26: 'Scarif', 27: 'Yavin 4', 28: 'Moisture Farm', 29: 'Alderaan',
      30: 'Go To Carbonite', 31: 'Starkiller Base', 32: 'Exegol', 33: 'Holocron', 34: 'Death Star',
      35: 'Perlemian Trade Route', 36: 'Force', 37: 'Jedi Temple', 38: 'Hutt Toll', 39: 'Coruscant'
    }),
    palette: {
      brown: '#9a6b3f', lightblue: '#86c3e0', pink: '#c96aa6', orange: '#e58a2e',
      red: '#c4302b', yellow: '#efc53a', green: '#3d8a4a', darkblue: '#24345e'
    }
  },
  {
    id: 'parks', label: 'National Parks', sub: 'National Parks Edition', emoji: '🏞️', stationOne: 'Trail',
    cards: {
      c1: 'Back to the trailhead. Advance to GO. Collect $200.',
      c2: 'You fed the bears. Go straight to the Bear Cave.',
      c3: 'You forgot the bug spray. Pay $50.',
      c4: 'Your sunrise photo went viral. The bank pays you $100.',
      c5: 'You sold your extra firewood. Collect $50.',
      c8: "S'mores for the whole campground! Pay each player $25.",
      c9: 'Birthday hike! Collect $25 from each player.',
      c10: 'Get Out of the Bear Cave Free! Keep this card for a rainy day.',
      c11: 'You missed the trail marker. Go back 3 spaces.',
      c12: 'You won the park photo contest! Collect $150.',
      c14: 'Free park day! Rent Holiday: the next rent you owe is free.',
      c15: 'You sold your old camping gear. Collect $75.',
      c16: 'A raccoon got into your cooler. Pay $75.',
      k1: 'Your seasonal ranger pay arrives. Collect $100.',
      k2: 'New hiking boots. Pay $50.',
      k3: 'Get Out of the Bear Cave Free! Keep this card for a rainy day.',
      k6: 'Campsite refund after a storm. Collect $75.',
      k8: 'You owe everyone hot cocoa. Pay each player $10.',
      k9: 'You found $25 in your backpack.',
      k10: 'Ticket for parking in a bison jam. Pay $100.',
      k12: 'You finished the junior ranger badge. Collect $200!',
      k14: 'You sold trail mix at the visitor center. Collect $50.',
      k15: 'You lost a bet on when the geyser would go off. Pay $25.',
      k16: 'Caught walking off the boardwalk. Go to the Bear Cave.'
    },
    blurb: 'American parks, from Theodore Roosevelt and the Badlands to Yosemite and Yellowstone.',
    stationWord: 'trails',
    decks: { chance: 'Trail Map', chest: 'Ranger Station' }, jailWord: 'Bear Cave', jailIn: 'In the', jailName: 'the Bear Cave', freeIcon: 'tent',
    cell: '#e3eedb', center: '#cfe0c0',
    names: withNames({
      0: 'GO', 1: 'Theodore Roosevelt', 2: 'Ranger Station', 3: 'Badlands', 4: 'Park Pass Fee',
      5: 'Appalachian Trail', 6: 'Voyageurs', 7: 'Trail Map', 8: 'Wind Cave', 9: 'Great Sand Dunes',
      10: 'Just Visiting', 11: 'Acadia', 12: 'Visitor Center', 13: 'Shenandoah', 14: 'Great Smoky Mountains',
      15: 'Pacific Crest Trail', 16: 'Everglades', 17: 'Ranger Station', 18: 'Joshua Tree', 19: 'Arches',
      20: 'Campground', 21: 'Zion', 22: 'Trail Map', 23: 'Bryce Canyon', 24: 'Glacier',
      25: 'Going-to-the-Sun Road', 26: 'Denali', 27: 'Olympic', 28: 'Old Faithful', 29: 'Rocky Mountain',
      30: 'Go To The Bear Cave', 31: 'Grand Teton', 32: 'Sequoia', 33: 'Ranger Station', 34: 'Grand Canyon',
      35: 'Blue Ridge Parkway', 36: 'Trail Map', 37: 'Yosemite', 38: 'Campsite Fee', 39: 'Yellowstone'
    }),
    palette: {
      brown: '#8a5b34', lightblue: '#7fbcd6', pink: '#c9789c', orange: '#dd7f2c',
      red: '#b5402f', yellow: '#e6bd3c', green: '#3e7d3f', darkblue: '#26476b'
    }
  },
  {
    id: 'potter', label: 'Harry Potter', sub: 'Wizarding Edition', emoji: '🪄', money: { post: ' Galleons', short: ' G' }, stationOne: 'Ride',
    cards: {
      c1: 'Floo straight home. Advance to GO. Collect $200.',
      c2: 'Caught using magic in front of Muggles. Go straight to Azkaban.',
      c3: 'Your cauldron melted in Potions. Pay $50.',
      c4: 'Your house won the cup! The bank pays you $100.',
      c5: 'Galleons from your Gringotts vault. Collect $50.',
      c8: 'Butterbeer for the whole common room! Pay each player $25.',
      c9: 'A wizard birthday! Collect $25 from each player.',
      c10: 'Get Out of Azkaban Free! Keep this card for a dark night.',
      c11: 'The staircase moved on you. Go back 3 spaces.',
      c12: 'You caught the Snitch! Collect $150.',
      c14: 'Hogsmeade weekend! Rent Holiday: the next rent you owe is free.',
      c15: 'You sold your old spellbooks. Collect $75.',
      c16: 'The Whomping Willow hit your broom. Pay $75.',
      k1: 'Prize money from the Triwizard fund. Collect $100.',
      k2: 'A trip to the hospital wing. Pay $50.',
      k3: 'Get Out of Azkaban Free! Keep this card for a dark night.',
      k6: 'The Ministry refunds a fine. Collect $75.',
      k8: 'You owe everyone a Chocolate Frog. Pay each player $10.',
      k9: 'You found $25 in your old robes.',
      k10: 'Fined for flying a car to school. Pay $100.',
      k12: 'You won the dueling club final. Collect $200!',
      k14: 'You sold your rare Chocolate Frog cards. Collect $50.',
      k15: 'You lost a bet on a Quidditch match. Pay $25.',
      k16: 'Caught in the Restricted Section after hours. Go to Azkaban.'
    },
    blurb: 'From Privet Drive and the Burrow up to Hogwarts Castle.',
    stationWord: 'rides',
    decks: { chance: 'Spells', chest: 'Chocolate Frog' }, jailWord: 'Azkaban', jailIn: 'In', jailName: 'Azkaban', freeIcon: 'mug',
    cell: '#ece3d0', center: '#ded0b1',
    names: withNames({
      0: 'GO', 1: 'Privet Drive', 2: 'Chocolate Frog', 3: "Spinner's End", 4: 'Wand Repair',
      5: 'Platform 9¾', 6: 'The Burrow', 7: 'Spells', 8: "Godric's Hollow", 9: 'Shell Cottage',
      10: 'Just Visiting', 11: 'Knockturn Alley', 12: 'Owl Post', 13: 'Leaky Cauldron', 14: 'Diagon Alley',
      15: 'Knight Bus', 16: 'Hogsmeade', 17: 'Chocolate Frog', 18: 'Honeydukes', 19: 'Shrieking Shack',
      20: 'Three Broomsticks', 21: 'Forbidden Forest', 22: 'Spells', 23: "Hagrid's Hut", 24: 'Quidditch Pitch',
      25: 'Floo Network', 26: 'Grimmauld Place', 27: 'Ministry of Magic', 28: 'Black Lake', 29: 'Gringotts',
      30: 'Go To Azkaban', 31: 'Room of Requirement', 32: 'Great Hall', 33: 'Chocolate Frog', 34: 'Gryffindor Tower',
      35: 'Flying Car', 36: 'Spells', 37: "Dumbledore's Office", 38: 'Ministry Fine', 39: 'Hogwarts Castle'
    }),
    palette: {
      brown: '#7a4f2e', lightblue: '#7fb2cf', pink: '#b46a92', orange: '#d9812e',
      red: '#9e2b2b', yellow: '#d8ae38', green: '#2f6b45', darkblue: '#2a3460'
    }
  },
  {
    id: 'golf', label: 'Golf Courses', sub: 'Golf Course Edition', emoji: '⛳', stationOne: 'Cart',
    cards: {
      c2: 'Your drive found the deep sand. Go straight to the Bunker.',
      c3: 'You forgot to tip your caddie. Pay $50.',
      c4: 'Hole in one! The bank pays you $100.',
      c5: 'Club championship winnings. Collect $50.',
      c8: 'Drinks for the whole foursome! Pay each player $25.',
      c9: 'Birthday round! Collect $25 from each player.',
      c10: 'Get Out of the Bunker Free! Keep this card for a rough day.',
      c11: 'You hit it out of bounds. Go back 3 spaces.',
      c12: 'You won the long drive contest! Collect $150.',
      c14: 'Rain delay! Rent Holiday: the next rent you owe is free.',
      c15: 'You sold your old irons. Collect $75.',
      c16: 'Your driver snapped on the range. Pay $75.',
      k1: 'League prize money. Collect $100.',
      k2: 'New grips on every club. Pay $50.',
      k3: 'Get Out of the Bunker Free! Keep this card for a rough day.',
      k6: 'Refund for a rained out round. Collect $75.',
      k8: 'You owe everyone a drink at the turn. Pay each player $10.',
      k9: 'You found $25 in your golf bag.',
      k10: 'Slow play penalty. Pay $100.',
      k12: 'You won the skins game. Collect $200!',
      k14: 'Found ball sale. Collect $50.',
      k15: 'You lost a putting bet. Pay $25.',
      k16: 'Caught driving the cart across the green. Go to the Bunker.'
    },
    blurb: 'Famous courses, from Chambers Bay to Augusta National.',
    stationWord: 'carts',
    decks: { chance: 'Mulligan', chest: 'Pro Shop' }, jailWord: 'Bunker', jailIn: 'In the', jailName: 'the Bunker', freeIcon: 'flag',
    cell: '#dcefcf', center: '#bfe0a8',
    names: withNames({
      0: 'GO', 1: 'Chambers Bay', 2: 'Pro Shop', 3: 'Erin Hills', 4: 'Green Fees',
      5: 'Front Nine Cart', 6: 'Harbour Town', 7: 'Mulligan', 8: 'Bandon Dunes', 9: 'Kiawah Island',
      10: 'Just Visiting', 11: 'Torrey Pines', 12: 'Sprinkler System', 13: 'Bethpage Black', 14: 'Whistling Straits',
      15: 'Back Nine Cart', 16: 'Hazeltine National', 17: 'Pro Shop', 18: 'Muirfield Village', 19: 'Riviera',
      20: 'The Clubhouse', 21: 'TPC Sawgrass', 22: 'Mulligan', 23: 'Oakmont', 24: 'Merion',
      25: 'Range Cart', 26: 'Winged Foot', 27: 'Shinnecock Hills', 28: 'Ball Washer', 29: 'Carnoustie',
      30: 'Go To The Bunker', 31: 'Pinehurst No. 2', 32: 'Cypress Point', 33: 'Pro Shop', 34: 'St Andrews Old Course',
      35: 'Beverage Cart', 36: 'Mulligan', 37: 'Pebble Beach', 38: 'Lost Ball Fee', 39: 'Augusta National'
    }),
    palette: {
      brown: '#8b6a3e', lightblue: '#86cce6', pink: '#e083a6', orange: '#ec8a35',
      red: '#c9363b', yellow: '#f2d04c', green: '#1f7a3a', darkblue: '#1d3b6e'
    }
  }
];

const BY_ID = {};
THEMES.forEach((t) => { BY_ID[t.id] = t; });

function getTheme(id) { return BY_ID[id] || BY_ID.classic; }
// Defaults every theme shares unless it sets its own.
THEMES.forEach((t) => {
  t.decks = t.decks || { chance: 'Chance', chest: 'Community Chest' };
  t.jailWord = t.jailWord || 'Jail';
  t.jailIn = t.jailIn || 'In';
  t.jailName = t.jailName || 'Jail';
  t.freeIcon = t.freeIcon || 'car';
  t.stationOne = t.stationOne || 'Railroad';
  t.cards = t.cards || {};
});

module.exports = { THEMES, getTheme, CLASSIC_NAMES, CLASSIC_PALETTE };
