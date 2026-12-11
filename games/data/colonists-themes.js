// Catan board themes. A theme only renames and restyles: the rules, costs, numbers and map stay the same.
// The server sends the picked theme to every screen as view.theme; the 3D board (public/games/colonists3d.js)
// and the 2D board (public/games/colonists.js) draw the terrain from the theme id.
// res: the five resources in order wood, brick, sheep, wheat, ore. Each has the name players see and an icon.
// desert: the name of the empty tile. robber: what blocks a tile (log lines say "moved the <robber>").
const THEMES = {
  classic: {
    label: 'Classic Catan', emoji: '🏝️', island: 'Catan',
    res: { wood: ['Wood', '🌲'], brick: ['Brick', '🧱'], sheep: ['Sheep', '🐑'], wheat: ['Wheat', '🌾'], ore: ['Ore', '⛰️'] },
    desert: 'Desert', robber: 'robber', robberIcon: '🦹'
  },
  lakes: {
    label: 'Lake Country', emoji: '🛶', island: 'Lake Country',
    res: { wood: ['Pine', '🌲'], brick: ['Granite', '🪨'], sheep: ['Walleye', '🐟'], wheat: ['Wild rice', '🌾'], ore: ['Taconite', '⛏️'] },
    desert: 'Big lake', robber: 'giant mosquito', robberIcon: '🦟'
  },
  pirate: {
    label: 'Pirate Islands', emoji: '🏴‍☠️', island: 'Pirate Islands',
    res: { wood: ['Timber', '🌴'], brick: ['Rum', '🥃'], sheep: ['Parrots', '🦜'], wheat: ['Bananas', '🍌'], ore: ['Gold', '💰'] },
    desert: 'Shipwreck', robber: 'kraken', robberIcon: '🐙'
  },
  frozen: {
    label: 'Frozen North', emoji: '❄️', island: 'the Frozen North',
    res: { wood: ['Pine', '🌲'], brick: ['Ice', '🧊'], sheep: ['Reindeer', '🦌'], wheat: ['Fish', '🐟'], ore: ['Iron', '⛏️'] },
    desert: 'Glacier', robber: 'polar bear', robberIcon: '🐻'
  },
  mars: {
    label: 'Mars Colony', emoji: '🚀', island: 'Mars',
    res: { wood: ['Ice', '🧊'], brick: ['Regolith', '🧱'], sheep: ['Algae', '🌱'], wheat: ['Solar', '☀️'], ore: ['Metal', '🔩'] },
    desert: 'Crater', robber: 'dust storm', robberIcon: '🌪️'
  }
};

// Ideas shown on the preview page only (not playable yet).
const IDEAS = [
  { id: 'candy', label: 'Candy Land', emoji: '🍭', res: ['Licorice', 'Gingerbread', 'Cotton candy', 'Sugar', 'Rock candy'], desert: 'Chocolate lake', robber: 'sugar bug' },
  { id: 'dino', label: 'Dino Valley', emoji: '🦖', res: ['Ferns', 'Clay', 'Eggs', 'Grain', 'Amber'], desert: 'Tar pit', robber: 'T. rex' },
  { id: 'farm', label: 'Red River Farm', emoji: '🚜', res: ['Lumber', 'Brick', 'Cattle', 'Sugar beets', 'Steel'], desert: 'Flood plain', robber: 'hail storm' },
  { id: 'golf', label: 'Golf Course', emoji: '⛳', res: ['Tees', 'Bunker sand', 'Golf carts', 'Fairway', 'Clubs'], desert: 'Water hazard', robber: 'goose' },
  { id: 'space', label: 'Deep Space', emoji: '🪐', res: ['Hydrogen', 'Hull plates', 'Crew', 'Rations', 'Crystals'], desert: 'Black hole', robber: 'space pirates' }
];

function themeView(id) {
  const t = THEMES[id] || THEMES.classic;
  const key = THEMES[id] ? id : 'classic';
  const names = {}, icons = {};
  Object.keys(t.res).forEach((r) => { names[r] = t.res[r][0]; icons[r] = t.res[r][1]; });
  return { id: key, label: t.label, emoji: t.emoji, island: t.island, names, icons, desert: t.desert, robber: t.robber, robberIcon: t.robberIcon };
}

module.exports = { THEMES, IDEAS, themeView };
