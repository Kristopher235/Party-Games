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
    id: 'classic', label: 'Classic', sub: '', emoji: '🎩',
    blurb: 'The standard board.',
    stationWord: 'railroads',
    decks: { chance: 'Chance', chest: 'Community Chest' }, jailWord: 'Jail',
    names: CLASSIC_NAMES.slice(),
    palette: CLASSIC_PALETTE
  },
  {
    id: 'fm', label: 'Hawley & F-M', sub: 'Hawley & Fargo-Moorhead Edition', emoji: '🦬',
    blurb: 'Local edition: Hawley on the cheap end, the Fargodome at the top.',
    stationWord: 'routes',
    cell: '#d6ecd8', center: '#cde6d0',
    names: withNames({
      1: 'Hawley Main Street', 3: 'River Bend Park', 4: 'Sandbag Duty',
      5: 'Highway 10', 6: 'Hawley Golf Club', 8: 'Buffalo River State Park', 9: 'Dilworth',
      11: 'Woodlawn Park', 12: 'Moorhead Public Service', 13: 'Village Green', 14: 'Center Avenue',
      15: 'Interstate 94', 16: 'MSUM', 18: 'Concordia College', 19: 'Hjemkomst Center',
      21: 'Bonanzaville', 23: 'Red River Zoo', 24: 'Fargo Air Museum',
      25: 'Hector Airport', 26: 'Island Park', 27: 'Lindenwood Park', 28: 'Red River Water', 29: 'Plains Art Museum',
      31: 'University Drive', 32: 'NDSU', 34: 'Fargo Theatre',
      35: 'Great Northern Depot', 37: 'Downtown Broadway', 38: 'Snow Emergency', 39: 'Fargodome'
    }),
    palette: {
      brown: '#7a5230', lightblue: '#6cb8db', pink: '#d97ca8', orange: '#ee8a24',
      red: '#c8323a', yellow: '#f6c52b', green: '#0b6b4c', darkblue: '#1e3a70'
    }
  },
  {
    id: 'northpole', label: 'North Pole', sub: 'North Pole Edition', emoji: '🎅',
    blurb: 'Candy Cane Lane, the Ice Rink and Santa’s Workshop.',
    stationWord: 'lines',
    decks: { chance: 'Chance', chest: 'Gift Box' }, cell: '#e4f1f8', center: '#d3e7f1',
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
    id: 'world', label: 'World Tour', sub: 'World Tour Edition', emoji: '🌍',
    blurb: 'Cities around the globe, from Kathmandu to Tokyo.',
    stationWord: 'routes',
    cell: '#f2e9d2', center: '#e8dab7',
    names: withNames({
      1: 'Kathmandu', 3: 'Hanoi', 4: 'Passport Fee',
      5: 'Atlantic Ferry', 6: 'Lima', 8: 'Nairobi', 9: 'Lisbon',
      11: 'Prague', 12: 'Solar Grid', 13: 'Istanbul', 14: 'Buenos Aires',
      15: 'Silk Road Rail', 16: 'Mexico City', 18: 'Cape Town', 19: 'Sydney',
      21: 'Rio de Janeiro', 23: 'Mumbai', 24: 'Seoul',
      25: 'Pacific Airways', 26: 'Rome', 27: 'Barcelona', 28: 'Ocean Water', 29: 'Dubai',
      31: 'Hong Kong', 32: 'Singapore', 34: 'Paris',
      35: 'Polar Flight', 37: 'London', 38: 'Duty Free', 39: 'Tokyo'
    }),
    palette: {
      brown: '#8d5b36', lightblue: '#5fc0dc', pink: '#e2779f', orange: '#f28a2e',
      red: '#d93a3a', yellow: '#f5cf3a', green: '#2f9e64', darkblue: '#24427e'
    }
  },
  {
    id: 'space', label: 'Space Race', sub: 'Space Race Edition', emoji: '🚀',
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
    id: 'golf', label: 'Golf Courses', sub: 'Golf Course Edition', emoji: '⛳',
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
});

module.exports = { THEMES, getTheme, CLASSIC_NAMES, CLASSIC_PALETTE };
