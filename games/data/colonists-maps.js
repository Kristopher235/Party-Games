// Colonists map layouts. Each map is a list of hex rows (top to bottom, each row centered),
// a resource pool, number tokens and harbor types. games/colonists.js builds the board from these.
//   rows:      hexes per row
//   water:     [q, r] axial spots inside the island that are lakes (no land, no harbors)
//   resources: how many of each tile ('desert' tiles get no number)
//   numbers:   one token per non-desert land tile
//   ports:     harbor types, spread evenly around the outer coast ('generic' = 3:1, a resource = 2:1)
//   balanced:  6 and 8 never touch, same numbers never touch, no hot spots
//   chaos:     any number anywhere (tokens are rolled, not dealt)
//   fixed:     exact tiles and numbers, row by row, left to right
//   large:     5-6 player board (more players allowed, bigger bank and deck)

const STD_RES = { wood: 4, brick: 3, sheep: 4, wheat: 4, ore: 3, desert: 1 };
const STD_NUMS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const STD_PORTS = ['generic', 'generic', 'generic', 'generic', 'wood', 'brick', 'sheep', 'wheat', 'ore'];

module.exports = {
  random: {
    name: 'Random balanced',
    short: 'Random',
    rows: [3, 4, 5, 4, 3],
    resources: STD_RES,
    numbers: STD_NUMS,
    ports: STD_PORTS,
    balanced: true
  },

  // The official "starting set-up for beginners" island.
  beginner: {
    name: 'Beginner',
    short: 'Beginner',
    rows: [3, 4, 5, 4, 3],
    fixed: {
      res: [
        'ore', 'sheep', 'wood',
        'wheat', 'brick', 'sheep', 'brick',
        'wheat', 'wood', 'desert', 'wood', 'ore',
        'wood', 'ore', 'wheat', 'sheep',
        'brick', 'wheat', 'sheep'
      ],
      num: [
        10, 2, 9,
        12, 6, 4, 10,
        9, 11, null, 3, 8,
        8, 3, 4, 5,
        5, 6, 11
      ]
    },
    ports: ['generic', 'sheep', 'generic', 'generic', 'brick', 'wood', 'generic', 'wheat', 'ore'],
    fixedPorts: true,
    portOffset: 1
  },

  chaos: {
    name: 'Chaos',
    short: 'Chaos',
    rows: [3, 4, 5, 4, 3],
    resources: STD_RES,
    numbers: STD_NUMS,
    ports: STD_PORTS,
    chaos: true
  },

  // A ring island around a crater lake. No desert: the robber starts in the lake.
  lake: {
    name: 'Crater Lake',
    short: 'Crater Lake',
    rows: [3, 4, 5, 4, 3],
    water: [[0, 0]],
    resources: { wood: 4, brick: 3, sheep: 4, wheat: 4, ore: 3 },
    numbers: STD_NUMS,
    ports: STD_PORTS,
    balanced: true
  },

  // Quick game: 14 tiles, tight space. Best with 3.
  small: {
    name: 'Small island',
    short: 'Small island',
    rows: [3, 4, 4, 3],
    resources: { wood: 3, brick: 2, sheep: 3, wheat: 3, ore: 2, desert: 1 },
    numbers: [2, 3, 4, 4, 5, 5, 6, 8, 9, 9, 10, 11, 12],
    ports: ['generic', 'generic', 'wood', 'brick', 'sheep', 'wheat', 'ore'],
    balanced: true
  },

  // 5-6 player extension board.
  large: {
    name: 'Large (5-6 players)',
    short: 'Large',
    rows: [3, 4, 5, 6, 5, 4, 3],
    resources: { wood: 6, brick: 5, sheep: 6, wheat: 6, ore: 5, desert: 2 },
    numbers: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
    ports: ['generic', 'generic', 'generic', 'generic', 'generic', 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore'],
    balanced: true,
    large: true,
    bank: 24,
    dev: { knight: 20, vp: 5, roads: 3, plenty: 3, monopoly: 3 }
  }
};
