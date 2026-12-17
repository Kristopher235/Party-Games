// Werewolf: a hidden-role game for 5 to 16 players. The TV is the narrator. At night every special role
// acts in secret on its phone. By day the table talks, then votes someone out. The village wins when every
// wolf is gone. The wolves win when they match the rest in number. An original take on the old parlor game:
// our own role set, names, art and wording.
const { randomUUID } = require('node:crypto');
const { shuffle } = require('./_util');

// ---------------------------------------------------------------- themes
// Same rules in every theme: only the words change (and the look, in public/games/werewolf.css).
// Role keys are fixed: wolf, seer, healer, hunter, witch, fool, elder, cursed, villager.
// `w` holds the narrator and screen words. Anything left out falls back to the classic theme's.
const ROLE_KEYS = ['wolf', 'seer', 'healer', 'hunter', 'witch', 'fool', 'elder', 'cursed', 'villager'];
const THEMES = {
  classic: {
    name: 'Werewolf', emoji: '🐺', tagline: 'Sleep with one eye open.',
    desc: 'A quiet village with a wolf problem. Some of your neighbors turn at night. Find them before they find you.',
    village: { team: 'Villagers', member: 'Villager', side: 'the village' },
    wolves: { team: 'Werewolves', member: 'Werewolf', side: 'the pack', one: 'a Werewolf' },
    roles: {
      wolf: { name: 'Werewolf', blurb: 'Each night your pack picks someone to eat. By day, act normal.' },
      seer: { name: 'Seer', blurb: "Each night, look into one player's eyes and learn if they are a Werewolf." },
      healer: { name: 'Healer', blurb: 'Each night, protect one player. Not the same one two nights in a row.' },
      hunter: { name: 'Hunter', blurb: 'If you die, you fire one last shot and take a player with you.' },
      witch: { name: 'Witch', blurb: 'One healing potion and one poison. Each works once per game.' },
      fool: { name: 'Fool', blurb: 'You win alone if the village votes you out. Act just suspicious enough.' },
      elder: { name: 'Elder', blurb: 'You have lived through worse. The first bite does not kill you.' },
      cursed: { name: 'Cursed', blurb: 'You are a Villager, for now. If the wolves bite you, you join the pack.' },
      villager: { name: 'Villager', blurb: 'No powers, just your gut. Talk, read faces and vote the wolves out.' }
    },
    w: {
      night: 'Night', day: 'Day', place: 'the village',
      nightFalls: 'Night falls on the village.', sleep: 'Everyone, close your eyes.',
      dawn: 'The sun rises over the village.', died: 'was found dead', nobody: 'Nobody died last night.',
      vote: 'Vote', banish: 'Banish', banished: 'was banished', spared: 'Nobody was banished.', out: 'Dead',
      ghost: 'You are out. Keep your eyes open, but stay quiet.', shot: 'fires one last shot',
      save: 'Healing potion', poison: 'Poison', voteQ: 'Who should be banished?',
      villageWins: 'The village is safe', wolvesWin: 'The pack takes the village', foolWins: 'The Fool fooled everyone',
      wolfCall: 'Werewolves, open your eyes and choose a victim.', busy: 'Count sheep', talk: 'Talk it out',
      kill: 'Eat', check: 'Look', protect: 'Protect', peaceful: 'The pack only meets tonight. Nobody gets eaten.'
    }
  },
  lodge: {
    name: 'Yeti Lodge', emoji: '❄️', tagline: 'Snowed in. Something big is hungry.',
    desc: 'A ski lodge cut off by a blizzard. A few of the guests are Yetis in ski jackets. Find them before the snow melts.',
    village: { team: 'Skiers', member: 'Skier', side: 'the lodge' },
    wolves: { team: 'Yetis', member: 'Yeti', side: 'the Yetis', one: 'a Yeti' },
    roles: {
      wolf: { name: 'Yeti', blurb: 'Each night the Yetis drag one guest into the snow. By day, sip cocoa and smile.' },
      seer: { name: 'Lookout', blurb: 'Each night, watch one guest through your binoculars and learn if they are a Yeti.' },
      healer: { name: 'Ski Medic', blurb: 'Each night, keep one guest safe by the fire. Not the same one twice in a row.' },
      hunter: { name: 'Trapper', blurb: 'If you go down, you spring one last trap and take a guest with you.' },
      witch: { name: 'Barista', blurb: 'One warm cup that saves a life and one spiked cup that ends one. Once each.' },
      fool: { name: 'Influencer', blurb: 'You win alone if the lodge votes you out. It would be great content.' },
      elder: { name: 'Ski Patrol', blurb: 'Tough as old ice. The first attack does not take you down.' },
      cursed: { name: 'Snow Bitten', blurb: 'You are a Guest, for now. If the Yetis get you, you turn into one.' },
      villager: { name: 'Skier', blurb: 'No powers. Watch who has frost in their beard and vote them out.' }
    },
    w: {
      night: 'Blizzard', day: 'Morning', place: 'the lodge',
      nightFalls: 'The blizzard howls around the lodge.', sleep: 'Everyone, close your eyes.',
      dawn: 'Morning sun on fresh snow.', died: 'was dragged into the snow', nobody: 'Everyone made it to breakfast.',
      vote: 'Vote', banish: 'Send down', banished: 'was sent down the mountain', spared: 'Nobody was sent down the mountain.', out: 'Frozen',
      ghost: 'You are frozen solid. Keep watching, but stay quiet.', shot: 'springs one last trap',
      save: 'Warm cup', poison: 'Spiked cup', voteQ: 'Who gets sent down the mountain?',
      villageWins: 'The lodge is safe', wolvesWin: 'The Yetis own the mountain', foolWins: 'The Influencer went viral',
      wolfCall: 'Yetis, open your eyes and choose a guest.', busy: 'Count snowflakes', talk: 'Talk it out',
      kill: 'Drag', check: 'Watch', protect: 'Warm', peaceful: 'The Yetis only meet tonight. Nobody gets dragged off.'
    }
  },
  camp: {
    name: 'Camp Slasher', emoji: '🔦', tagline: 'Lights out. Somebody is not a camper.',
    desc: 'Summer camp, 1984. A few of the counselors are Slashers. Survive the week or catch them first.',
    village: { team: 'Campers', member: 'Camper', side: 'the cabins' },
    wolves: { team: 'Slashers', member: 'Slasher', side: 'the Slashers', one: 'a Slasher' },
    roles: {
      wolf: { name: 'Slasher', blurb: 'Each night the Slashers pick a camper. By day, lead the sing-along like nothing happened.' },
      seer: { name: 'Night Owl', blurb: 'Each night, peek out the cabin window at one camper and learn if they are a Slasher.' },
      healer: { name: 'Camp Nurse', blurb: 'Each night, keep one camper in the nurse cabin. Not the same one twice in a row.' },
      hunter: { name: 'Final Girl', blurb: 'If they get you, you fight back and take one player down with you.' },
      witch: { name: 'Camp Cook', blurb: 'One antidote and one bad stew. Each one works once per week.' },
      fool: { name: 'Prankster', blurb: 'You win alone if camp votes you out. Your best prank yet.' },
      elder: { name: 'Final Girl', blurb: 'You always survive the first attack. The second one, maybe not.' },
      cursed: { name: 'Possessed', blurb: 'You are a Camper, for now. If the killers get you, you join them.' },
      villager: { name: 'Camper', blurb: 'No powers. Stick together, watch for mud on boots, vote them out.' }
    },
    w: {
      night: 'Lights out', day: 'Morning', place: 'camp',
      nightFalls: 'Lights out at camp.', sleep: 'Everyone, close your eyes.',
      dawn: 'Reveille. Roll call at the flagpole.', died: 'was found in the lake', nobody: 'Everyone answered roll call.',
      vote: 'Vote', banish: 'Bus home', banished: 'was put on the bus home', spared: 'Nobody got on the bus.', out: 'Gone',
      ghost: 'You are out. Keep watching, but stay quiet.', shot: 'fights back',
      save: 'Antidote', poison: 'Bad stew', voteQ: 'Who goes home on the bus?',
      villageWins: 'Camp survives the week', wolvesWin: 'The Slashers clear the cabins', foolWins: 'The Prankster got you all',
      wolfCall: 'Slashers, open your eyes and pick a camper.', busy: 'Swat mosquitoes', talk: 'Campfire talk',
      kill: 'Strike', check: 'Peek', protect: 'Keep', peaceful: 'The Slashers only meet tonight. Nobody gets got.'
    }
  },
  masque: {
    name: 'Masquerade', emoji: '🎭', tagline: 'Behind one of these masks is a monster.',
    desc: 'A grand ball in a candlelit palace. A few guests are Phantoms under their masks. Unmask them before midnight takes everyone.',
    village: { team: 'Guests', member: 'Guest', side: 'the ballroom' },
    wolves: { team: 'Phantoms', member: 'Phantom', side: 'the Phantoms', one: 'a Phantom' },
    roles: {
      wolf: { name: 'Phantom', blurb: 'Each midnight the Phantoms take one guest behind the curtain. By day, keep dancing.' },
      seer: { name: 'Fortune Teller', blurb: 'Each night, read one guest’s cards and learn if they are a Phantom.' },
      healer: { name: 'Physician', blurb: 'Each night, watch over one guest. Not the same one two nights in a row.' },
      hunter: { name: 'Duelist', blurb: 'If you fall, you draw your sword and take one player with you.' },
      witch: { name: 'Perfumer', blurb: 'One reviving scent and one deadly one. Each works once per ball.' },
      fool: { name: 'Jester', blurb: 'You win alone if the ballroom votes you out. Bow and exit.' },
      elder: { name: 'Duchess', blurb: 'Nobody touches the Duchess. The first attack fails.' },
      cursed: { name: 'Masked', blurb: 'You are a Guest, for now. If the Phantoms take you, you wear their mask.' },
      villager: { name: 'Guest', blurb: 'No powers. Watch who never lifts their mask, and vote them out.' }
    },
    w: {
      night: 'Midnight', day: 'Morning', place: 'the ballroom',
      nightFalls: 'The clock strikes midnight. The candles dim.', sleep: 'Everyone, close your eyes.',
      dawn: 'The music starts again.', died: 'was found behind the curtain', nobody: 'Every guest is still dancing.',
      vote: 'Vote', banish: 'Unmask', banished: 'was unmasked and shown the door', spared: 'Nobody was unmasked.', out: 'Fallen',
      ghost: 'You are out. Keep watching, but stay quiet.', shot: 'draws one last blade',
      save: 'Reviving scent', poison: 'Deadly scent', voteQ: 'Who gets unmasked?',
      villageWins: 'The ball goes on', wolvesWin: 'The Phantoms own the night', foolWins: 'The Jester takes a bow',
      wolfCall: 'Phantoms, open your eyes and choose a guest.', busy: 'Count candles', talk: 'Whisper',
      kill: 'Take', check: 'Read', protect: 'Guard', peaceful: 'The Phantoms only meet tonight. Nobody is taken.'
    }
  },
  farm: {
    name: 'Wolf in Wool', emoji: '🐑', tagline: 'Baa. Baa. Baa. Grr?',
    desc: 'A cozy barn full of sheep. Some of them are wolves wearing very convincing wool. Kick them out of the flock.',
    village: { team: 'Sheep', member: 'Sheep', side: 'the flock' },
    wolves: { team: 'Wolves', member: 'Wolf', side: 'the wolves', one: 'a Wolf' },
    roles: {
      wolf: { name: 'Wolf in Wool', blurb: 'Each night the wolves sneak off with one sheep. By day, baa like you mean it.' },
      seer: { name: 'Sheepdog', blurb: 'Each night, sniff one sheep and learn if they are a wolf.' },
      healer: { name: 'Vet', blurb: 'Each night, keep one sheep safe. Not the same one two nights in a row.' },
      hunter: { name: 'Ram', blurb: 'If you get taken, you headbutt one player on the way out.' },
      witch: { name: 'Old Goat', blurb: 'One tonic and one bad clover. Each works once per game.' },
      fool: { name: 'Black Sheep', blurb: 'You win alone if the flock kicks you out. You never fit in anyway.' },
      elder: { name: 'Old Ram', blurb: 'Thick wool, thick skull. The first bite does not get through.' },
      cursed: { name: 'Lost Lamb', blurb: 'You are a Sheep, for now. If the wolves bite you, you join the pack.' },
      villager: { name: 'Sheep', blurb: 'No powers. Spot the wool that looks glued on and vote them out.' }
    },
    w: {
      night: 'Night', day: 'Morning', place: 'the barn',
      nightFalls: 'The barn doors creak shut for the night.', sleep: 'Everyone, close your eyes.',
      dawn: 'Cock-a-doodle-doo! Head count.', died: 'went missing from the pen', nobody: 'Every sheep is accounted for.',
      vote: 'Vote', banish: 'Kick out', banished: 'was kicked out of the flock', spared: 'Nobody was kicked out.', out: 'Gone',
      ghost: 'You are out of the pen. Keep watching, but stay quiet.', shot: 'headbutts on the way out',
      save: 'Tonic', poison: 'Bad clover', voteQ: 'Who gets kicked out of the flock?',
      villageWins: 'The flock is safe', wolvesWin: 'The wolves ate well', foolWins: 'The Black Sheep wins',
      wolfCall: 'Wolves, open your eyes and pick a sheep.', busy: 'Chew some grass', talk: 'Baa it out',
      kill: 'Snatch', check: 'Sniff', protect: 'Guard', peaceful: 'The wolves only meet tonight. Nobody gets snatched.'
    }
  }
};
Object.keys(THEMES).forEach((id) => {
  const t = THEMES[id];
  t.id = id;
  if (id !== 'classic') t.w = Object.assign({}, THEMES.classic.w, t.w);
});
const THEME_IDS = Object.keys(THEMES);
const TT = (state) => THEMES[state && state.theme] || THEMES.classic;

function howTo(t) {
  return [
    'Everyone gets a secret role on their phone. A few are ' + t.wolves.team + ', and they know each other.',
    t.w.night + ': everyone closes their eyes. The ' + t.wolves.team + ' pick someone. The ' + t.roles.seer.name + ' checks one player and the ' + t.roles.healer.name + ' protects one, all on their phones.',
    t.w.day + ': the TV shows who is gone. Talk it out, then everyone votes on their phone. Most votes is out.',
    t.village.team + ' win when every one of the ' + t.wolves.team + ' is gone.',
    'The ' + t.wolves.team + ' win when there are as many of them as everyone else.'
  ];
}
const C = THEMES.classic;
const meta = {
  id: 'werewolf',
  name: C.name,
  emoji: C.emoji,
  tagline: C.tagline,
  desc: 'A hidden-role game for 5 to 16 players. A few Werewolves hide among the Villagers. Special roles act in secret at night; everyone votes by day.',
  min: 5,
  max: 16,
  color: '#3d5a80',
  howTo: howTo(C),
  themes: {}
};
THEME_IDS.forEach((id) => {
  const t = THEMES[id];
  meta.themes[id] = { name: t.name, emoji: t.emoji, tagline: t.tagline, desc: t.desc, howTo: howTo(t) };
});

const autoOpts = (n) => [{ value: 'auto', label: 'Auto (' + n + '+ players)' }, { value: 'on', label: 'Always' }, { value: 'off', label: 'Off' }];
const settings = [
  { key: 'theme', label: 'Theme', short: 'Theme', tv: true, type: 'select', live: true, default: 'classic', options: [
    { value: 'classic', label: 'Werewolf (Villagers vs Werewolves)' },
    { value: 'lodge', label: 'Yeti Lodge (Skiers vs Yetis)' },
    { value: 'camp', label: 'Camp Slasher (Campers vs Slashers)' },
    { value: 'masque', label: 'Masquerade (Guests vs Phantoms)', hidden: true },
    { value: 'farm', label: 'Wolf in Wool (Sheep vs Wolves)' }
  ], help: 'Same rules. Each one has its own names, look and sounds.' },
  { key: 'wolves', label: 'Number of Werewolves', short: 'Wolves', tv: true, type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto (1 for 5-6, 2 for 7-10, 3 for 11-13, 4 for 14+)' },
    { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 4, label: '4' }
  ] },
  { key: 'seer', label: 'Seer (checks one player a night)', short: 'Seer', type: 'select', default: 'on', options: [
    { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }
  ] },
  { key: 'healer', label: 'Healer (protects one player a night)', short: 'Healer', type: 'select', default: 'auto', options: autoOpts(6) },
  { key: 'hunter', label: 'Hunter (takes someone with them)', short: 'Hunter', type: 'select', default: 'auto', options: autoOpts(8) },
  { key: 'witch', label: 'Witch (one save, one poison)', short: 'Witch', type: 'select', default: 'auto', options: autoOpts(10) },
  { key: 'fool', label: 'Fool (wins if voted out)', short: 'Fool', type: 'select', default: 'off', options: autoOpts(9) },
  { key: 'elder', label: 'Elder (lives through the first bite)', short: 'Elder', type: 'select', default: 'off', options: autoOpts(11) },
  { key: 'cursed', label: 'Cursed (joins the wolves if bitten)', short: 'Cursed', type: 'select', default: 'off', options: autoOpts(12) },
  { key: 'reveal', label: 'When someone is out, show', short: 'Reveal', type: 'select', default: 'role', options: [
    { value: 'role', label: 'Their role (standard)' }, { value: 'team', label: 'Only their team' }, { value: 'none', label: 'Nothing (hard mode)' }
  ] },
  { key: 'discussTimer', label: 'Day discussion', short: 'Discussion', type: 'select', default: 180, options: [
    { value: 120, label: '2 minutes' }, { value: 180, label: '3 minutes' }, { value: 300, label: '5 minutes' },
    { value: 60, label: '1 minute' }, { value: 0, label: 'No timer (the host starts the vote)' }
  ], help: 'Players can also tap Ready to vote. More than half ready starts it early.' },
  { key: 'nightTimer', label: 'Night length', short: 'Night', type: 'select', default: 45, options: [
    { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '1 minute' }, { value: 90, label: '90 seconds' }
  ], help: 'Night ends early once every role has acted.' },
  { key: 'voteTimer', label: 'Vote timer', short: 'Vote timer', type: 'select', default: 60, options: [
    { value: 60, label: '1 minute' }, { value: 30, label: '30 seconds' }, { value: 0, label: 'No timer' }
  ], help: 'Missing votes count as no vote.' },
  { key: 'ties', label: 'Tied vote', short: 'Ties', type: 'select', default: 'revote', options: [
    { value: 'revote', label: 'Revote between the tied players, then nobody' }, { value: 'none', label: 'Nobody is out' }
  ] },
  { key: 'showVotes', label: 'Show who voted for who', short: 'Show votes', type: 'toggle', default: true },
  { key: 'healSelf', label: 'Healer can protect themselves', short: 'Self heal', type: 'toggle', default: true },
  { key: 'peaceful', label: 'Peaceful first night', short: 'Peaceful night 1', type: 'toggle', default: false,
    help: 'The wolves only meet on the first night. Nobody dies until night 2.' },
  { key: 'narrator', label: 'TV narrator voice', short: 'Narrator', type: 'toggle', default: true,
    help: 'The TV reads the night and morning out loud, so nobody has to peek at the screen.' }
];

// ---------------------------------------------------------------- roles
function wolfCount(n, s) {
  const v = Number(s);
  if (v >= 1 && v <= 4) return Math.max(1, Math.min(v, Math.floor((n - 1) / 2)));
  return n <= 6 ? 1 : n <= 10 ? 2 : n <= 13 ? 3 : 4;
}
const useRole = (s, n, min) => s === 'on' || ((s === 'auto' || s === undefined) && n >= min);
function roleList(n, s) {
  const list = Array(wolfCount(n, s.wolves)).fill('wolf');
  if (s.seer !== 'off') list.push('seer');
  if (useRole(s.healer, n, 6)) list.push('healer');
  if (useRole(s.hunter, n, 8)) list.push('hunter');
  if (useRole(s.witch, n, 10)) list.push('witch');
  if (s.fool === 'on' || (s.fool === 'auto' && n >= 9)) list.push('fool');
  if (s.elder === 'on' || (s.elder === 'auto' && n >= 11)) list.push('elder');
  if (s.cursed === 'on' || (s.cursed === 'auto' && n >= 12)) list.push('cursed');
  // Keep at least two plain villagers (or one in tiny games) so the specials can hide.
  const minVill = n >= 7 ? 2 : 1;
  const drop = ['cursed', 'elder', 'fool', 'witch', 'hunter', 'healer'];
  while (list.length > n - minVill && drop.length) {
    const r = drop.shift();
    const i = list.indexOf(r);
    if (i >= 0) list.splice(i, 1);
  }
  while (list.length < n) list.push('villager');
  return list.slice(0, n);
}
const teamOf = (role) => (role === 'wolf' ? 'wolves' : role === 'fool' ? 'fool' : 'village');

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const s = ctx.settings;
  const players = ctx.players.slice();
  const n = players.length;
  const t = THEMES[s.theme] || C;
  if (n < meta.min) ctx.fail(t.name + ' needs at least ' + meta.min + ' players.');
  if (n > meta.max) ctx.fail(t.name + ' is for ' + meta.min + ' to ' + meta.max + ' players. ' + (n - meta.max) + ' will need to watch this one.');
  const roles = roleList(n, s);
  const pile = shuffle(roles);
  const fast = !!ctx.test;
  const state = {
    theme: t.id,
    phase: 'roles',          // roles -> night -> dawn -> (hunter -> shot) -> day -> vote -> verdict -> (hunter -> shot) -> night ... -> over
    dealId: randomUUID(), // A restart can deal new cards while still in the roles phase.
    step: 1,
    n,
    seats: players.map((p) => p.id),
    names: {}, colors: {},
    roles: {}, alive: {}, ready: {},
    setup: {},               // public role counts: { wolf: 2, seer: 1, ... }
    night: 0, day: 0,
    nightEnds: 0, nightAt: 0,
    acts: null,              // this night's secret moves
    lastHealed: {},          // healer pid -> pid they protected last night
    potions: { save: true, poison: true },
    checked: {},             // seer pid -> [{ target, wolf, night }]
    tough: {},               // elder pid -> true once a bite has been shrugged off
    turned: {},              // cursed pid -> night they joined the wolves
    votes: {}, readyVote: {}, revote: null, // revote: [pid, pid] when only the tied may be voted
    pause: null,             // { kind, id, ... } a timed TV moment
    hunter: null,            // { pid, then } a dead Hunter picking a shot
    deathsBy: {},            // pid -> 'wolves' | 'poison' | 'vote' | 'shot' | 'left'
    diedOn: {},              // pid -> label like 'Night 2'
    history: [],             // [{ kind: 'night'|'vote'|'shot', n, died: [pid], saved, banished, votes }]
    log: [],
    winner: null, winReason: '', winners: [],
    timerEnds: null,
    nightSecs: Math.max(15, Number(s.nightTimer) || 45),
    discussSecs: s.discussTimer === undefined ? 180 : Math.max(0, Number(s.discussTimer) || 0),
    voteSecs: s.voteTimer === undefined ? 60 : Math.max(0, Number(s.voteTimer) || 0),
    reveal: ['role', 'team', 'none'].includes(s.reveal) ? s.reveal : 'role',
    ties: s.ties === 'none' ? 'none' : 'revote',
    showVotes: s.showVotes !== false,
    healSelf: s.healSelf !== false,
    peaceful: !!s.peaceful,
    narrator: s.narrator !== false,
    // Short pauses in test rooms so bot games finish.
    pauseMs: fast ? { dawn: 1400, verdict: 1400, shot: 1200, minNight: 600 } : { dawn: 7000, verdict: 7500, shot: 6000, minNight: 20000 }
  };
  players.forEach((p, i) => {
    state.names[p.id] = p.name;
    state.colors[p.id] = p.color;
    state.roles[p.id] = pile[i];
    state.alive[p.id] = true;
  });
  roles.forEach((r) => { state.setup[r] = (state.setup[r] || 0) + 1; });
  state.log.push('Roles are dealt. Check your phone.');
  armAwayWatch(ctx);
  return state;
}

// ---------------------------------------------------------------- helpers
function setPhase(state, phase) { state.phase = phase; state.step += 1; }
const aliveIds = (state) => state.seats.filter((pid) => state.alive[pid]);
const isSeated = (state, pid) => state.seats.includes(pid);
const nameOf = (state, pid) => state.names[pid] || 'Someone';
const aliveWith = (state, role) => aliveIds(state).filter((pid) => state.roles[pid] === role);
const wolvesAlive = (state) => aliveWith(state, 'wolf');

function startPause(state, ctx, kind, data, then) {
  const id = (state.pause ? state.pause.id : 0) + 1;
  state.pause = Object.assign({ kind, id, then }, data);
  setPhase(state, 'pause');
  const ms = state.pauseMs[kind] || 6000;
  state.timerEnds = Date.now() + ms;
  ctx.setTimer('pause', ms, (st, c) => { if (st.phase === 'pause' && st.pause && st.pause.id === id) endPause(st, c); });
}
function endPause(state, ctx) {
  const p = state.pause;
  if (!p) return;
  ctx.clearTimer('pause');
  state.timerEnds = null;
  // A dead Hunter shoots before the game moves on.
  const hunterDead = (p.died || []).find((pid) => state.roles[pid] === 'hunter' && state.deathsBy[pid] !== 'left');
  if (hunterDead && !p.hunterDone) {
    p.hunterDone = true;
    startHunter(state, ctx, hunterDead, p.then);
    return;
  }
  if (p.fool && p.banished) {
    finish(state, ctx, 'fool', nameOf(state, p.banished) + ' was the ' + TT(state).roles.fool.name + ' and wanted to be voted out.', [p.banished]);
    return;
  }
  if (checkWin(state, ctx)) return;
  if (p.then === 'day') startDay(state, ctx);
  else if (p.then === 'night') startNight(state, ctx);
  else if (p.then === 'revote') openVote(state, ctx, p.revote);
}

// Kills one player. Returns nothing: the win check runs once the TV moment is over.
function kill(state, pid, how, label) {
  if (!state.alive[pid]) return false;
  state.alive[pid] = false;
  state.deathsBy[pid] = how;
  state.diedOn[pid] = label;
  return true;
}

function checkWin(state, ctx) {
  const t = TT(state);
  const alive = aliveIds(state);
  const w = alive.filter((pid) => state.roles[pid] === 'wolf').length;
  const others = alive.length - w;
  if (w === 0) { finish(state, ctx, 'village', 'Every one of the ' + t.wolves.team + ' is gone.'); return true; }
  if (w >= others) { finish(state, ctx, 'wolves', 'The ' + t.wolves.team + ' now match everyone else.'); return true; }
  return false;
}
function finish(state, ctx, winner, reason, extraWinners) {
  state.winner = winner;
  state.winReason = reason;
  const ids = extraWinners || state.seats.filter((pid) => teamOf(state.roles[pid]) === winner);
  state.winners = ids;
  ctx.clearTimer('night'); ctx.clearTimer('nightmin'); ctx.clearTimer('day'); ctx.clearTimer('vote'); ctx.clearTimer('hunter'); ctx.clearTimer('pause');
  state.timerEnds = null;
  state.pause = null;
  state.hunter = null;
  setPhase(state, 'over');
  state.log.push(winner === 'village' ? TT(state).w.villageWins + '.' : winner === 'wolves' ? TT(state).w.wolvesWin + '.' : TT(state).w.foolWins + '.');
  ctx.win(ids);
}

// ---------------------------------------------------------------- roles phase
function afterRoles(state, ctx) {
  if (state.phase !== 'roles') return;
  startNight(state, ctx);
}

// ---------------------------------------------------------------- night
// Who has a move tonight. Wolves always (they at least meet). The Witch only once the wolves have picked.
function nightActors(state) {
  const a = state.acts;
  const out = [];
  aliveIds(state).forEach((pid) => {
    const r = state.roles[pid];
    if (r === 'wolf' || r === 'seer' || r === 'healer') out.push(pid);
    if (r === 'witch' && (state.potions.save || state.potions.poison)) out.push(pid);
  });
  return out.filter((pid) => !(a && a.skip && a.skip[pid]));
}
function startNight(state, ctx) {
  state.night += 1;
  state.acts = {
    wolf: {},                // wolf pid -> target pid
    seer: {},                // seer pid -> target
    healer: {},              // healer pid -> target
    witch: {},               // witch pid -> { save: bool, poison: pid|null, done }
    done: {},                // pid -> true once their move is in
    skip: {},
    suspect: {},             // pid -> pid: a pick that does nothing, so every phone has a name to tap
    rest: {},                // pid -> true once they tapped Done (does nothing either)
    peaceful: state.peaceful && state.night === 1
  };
  state.votes = {}; state.readyVote = {}; state.revote = null;
  state.hunter = null; state.pause = null;
  setPhase(state, 'night');
  state.nightAt = Date.now();
  state.nightEnds = Date.now() + state.nightSecs * 1000;
  state.timerEnds = state.nightEnds;
  state.log.push(TT(state).w.night + ' ' + state.night + '.');
  const step = state.step;
  ctx.setTimer('night', state.nightSecs * 1000, (st, c) => { if (st.phase === 'night' && st.step === step) endNight(st, c); });
}
// The wolves' choice: unanimous, or (when time runs out) the most picked, ties at random.
function wolfTarget(state, final) {
  const a = state.acts;
  if (!a || a.peaceful) return null;
  const wolves = wolvesAlive(state);
  const picks = wolves.map((pid) => a.wolf[pid]).filter(Boolean);
  if (!picks.length) return null;
  if (!final) return picks.length === wolves.length && picks.every((x) => x === picks[0]) ? picks[0] : null;
  const count = {};
  picks.forEach((x) => { count[x] = (count[x] || 0) + 1; });
  const best = Math.max(...Object.values(count));
  const top = Object.keys(count).filter((k) => count[k] === best);
  return top[Math.floor(Math.random() * top.length)];
}
const wolvesLocked = (state) => !!(state.acts && (state.acts.peaceful ? wolvesAlive(state).every((pid) => state.acts.done[pid]) : wolfTarget(state, false)));
function nightDone(state) {
  const a = state.acts;
  return nightActors(state).every((pid) => {
    const r = state.roles[pid];
    if (r === 'wolf') return wolvesLocked(state);
    return !!a.done[pid];
  });
}
// Night ends once everyone acted, but never sooner than a short minimum, so the timing gives nothing away.
function maybeEndNight(state, ctx) {
  if (state.phase !== 'night' || !nightDone(state)) return;
  const left = state.nightAt + state.pauseMs.minNight - Date.now();
  const step = state.step;
  if (left > 50) ctx.setTimer('nightmin', left, (st, c) => { if (st.phase === 'night' && st.step === step) endNight(st, c); });
  else endNight(state, ctx);
}
function endNight(state, ctx) {
  if (state.phase !== 'night') return;
  ctx.clearTimer('night'); ctx.clearTimer('nightmin');
  const a = state.acts;
  const t = TT(state);
  const label = t.w.night + ' ' + state.night;
  const target = wolfTarget(state, true);
  const healed = Object.values(a.healer);
  const witch = Object.values(a.witch).find((x) => x.done) || null;
  const died = [];
  let saved = false;
  if (target && state.alive[target]) {
    if (healed.includes(target) || (witch && witch.save)) saved = true;
    else if (state.roles[target] === 'elder' && !state.tough[target]) state.tough[target] = true; // quietly survives
    else if (state.roles[target] === 'cursed') { state.roles[target] = 'wolf'; state.turned[target] = state.night; }
    else died.push(target);
  }
  if (witch && witch.poison && state.alive[witch.poison] && !healed.includes(witch.poison) && !died.includes(witch.poison)) died.push(witch.poison);
  // Spent potions, last protected
  if (witch && witch.save) state.potions.save = false;
  if (witch && witch.poison) state.potions.poison = false;
  Object.keys(a.healer).forEach((h) => { state.lastHealed[h] = a.healer[h]; });
  aliveWith(state, 'healer').forEach((h) => { if (!a.healer[h]) delete state.lastHealed[h]; });
  died.forEach((pid) => kill(state, pid, pid === target ? 'wolves' : 'poison', label));
  state.history.push({ kind: 'night', n: state.night, died: died.slice(), saved, peaceful: !!a.peaceful });
  if (died.length) state.log.push(label + ': ' + died.map((pid) => nameOf(state, pid)).join(' and ') + ' ' + t.w.died + '.');
  else state.log.push(label + ': ' + (a.peaceful ? 'a quiet first night.' : t.w.nobody));
  state.acts = null;
  startPause(state, ctx, 'dawn', { died, saved, night: state.night, peaceful: !!a.peaceful }, 'day');
}

// ---------------------------------------------------------------- day + vote
function startDay(state, ctx) {
  state.day += 1;
  state.votes = {}; state.readyVote = {}; state.revote = null;
  setPhase(state, 'day');
  state.timerEnds = state.discussSecs ? Date.now() + state.discussSecs * 1000 : null;
  if (state.discussSecs) {
    const step = state.step;
    ctx.setTimer('day', state.discussSecs * 1000, (st, c) => { if (st.phase === 'day' && st.step === step) openVote(st, c); });
  }
}
function openVote(state, ctx, revote) {
  ctx.clearTimer('day');
  state.votes = {};
  state.revote = revote || null;
  setPhase(state, 'vote');
  state.timerEnds = state.voteSecs ? Date.now() + state.voteSecs * 1000 : null;
  if (state.voteSecs) {
    const step = state.step;
    ctx.setTimer('vote', state.voteSecs * 1000, (st, c) => { if (st.phase === 'vote' && st.step === step) resolveVote(st, c); });
  }
}
const voteTargets = (state, pid) => (state.revote ? state.revote.filter((x) => state.alive[x] && x !== pid) : aliveIds(state).filter((x) => x !== pid));
const allVoted = (state) => aliveIds(state).every((pid) => state.votes[pid] !== undefined);
function resolveVote(state, ctx) {
  if (state.phase !== 'vote') return;
  ctx.clearTimer('vote');
  const t = TT(state);
  const votes = {};
  aliveIds(state).forEach((pid) => { votes[pid] = state.votes[pid] === undefined ? 'skip' : state.votes[pid]; });
  const count = {};
  Object.values(votes).forEach((x) => { if (x !== 'skip') count[x] = (count[x] || 0) + 1; });
  const skips = Object.values(votes).filter((x) => x === 'skip').length;
  const best = Math.max(0, ...Object.values(count));
  const top = Object.keys(count).filter((k) => count[k] === best);
  let out = null, tie = false, revote = null;
  if (best > 0 && best > skips && top.length === 1) out = top[0];
  else if (best > 0 && top.length > 1 && best >= skips) {
    tie = true;
    if (state.ties === 'revote' && !state.revote) revote = top;
  }
  const label = t.w.day + ' ' + state.day;
  const rec = { kind: 'vote', n: state.day, votes, count, banished: out, tie, revote: !!revote, died: out ? [out] : [] };
  state.history.push(rec);
  if (out) {
    kill(state, out, 'vote', label);
    state.log.push(label + ': ' + nameOf(state, out) + ' ' + t.w.banished + '.');
  } else {
    state.log.push(label + ': ' + (revote ? 'a tie. Revote between ' + revote.map((p) => nameOf(state, p)).join(' and ') + '.' : t.w.spared));
  }
  const fool = out && state.roles[out] === 'fool';
  startPause(state, ctx, 'verdict', { votes: state.showVotes ? votes : null, count, banished: out, tie, revote, died: out ? [out] : [], fool, day: state.day },
    revote ? 'revote' : 'night');
}

// ---------------------------------------------------------------- hunter
function startHunter(state, ctx, pid, then) {
  state.hunter = { pid, then };
  state.pause = null;
  setPhase(state, 'hunter');
  const ms = 40000;
  state.timerEnds = Date.now() + ms;
  const step = state.step;
  ctx.setTimer('hunter', ms, (st, c) => { if (st.phase === 'hunter' && st.step === step) hunterShoot(st, c, null); });
}
function hunterShoot(state, ctx, target) {
  if (state.phase !== 'hunter' || !state.hunter) return;
  ctx.clearTimer('hunter');
  const t = TT(state);
  const h = state.hunter;
  state.hunter = null;
  const label = state.diedOn[h.pid] || '';
  if (target && state.alive[target]) {
    kill(state, target, 'shot', label);
    state.history.push({ kind: 'shot', by: h.pid, died: [target] });
    state.log.push(nameOf(state, h.pid) + ' ' + t.w.shot + ' at ' + nameOf(state, target) + '.');
  } else {
    state.log.push(nameOf(state, h.pid) + ' held their fire.');
  }
  startPause(state, ctx, 'shot', { by: h.pid, died: target ? [target] : [], hunterDone: true }, h.then);
}

// ---------------------------------------------------------------- actions
function nightCheck(state, actor, role) {
  if (state.phase !== 'night' || !state.acts) return false;
  if (!state.alive[actor.id] || state.roles[actor.id] !== role) return false;
  return true;
}
const actions = {
  ready(state, actor, msg, ctx) {
    if (state.phase !== 'roles' || !isSeated(state, actor.id)) return;
    state.ready[actor.id] = true;
    if (aliveIds(state).every((pid) => state.ready[pid])) afterRoles(state, ctx);
  },
  // Wolves: pick (or change) tonight's target. Other wolves see the pick.
  bite(state, actor, { target }, ctx) {
    if (!nightCheck(state, actor, 'wolf')) return;
    const a = state.acts;
    if (a.peaceful) { a.done[actor.id] = true; maybeEndNight(state, ctx); return; }
    if (!state.alive[target] || state.roles[target] === 'wolf') ctx.fail('Pick someone else.');
    if (wolvesLocked(state)) return;
    a.wolf[actor.id] = target;
    a.done[actor.id] = true;
    maybeEndNight(state, ctx);
  },
  meet(state, actor, msg, ctx) { // peaceful first night: the wolves just tap that they have met
    if (!nightCheck(state, actor, 'wolf') || !state.acts.peaceful) return;
    state.acts.done[actor.id] = true;
    maybeEndNight(state, ctx);
  },
  see(state, actor, { target }, ctx) {
    if (!nightCheck(state, actor, 'seer')) return;
    const a = state.acts;
    if (a.done[actor.id]) return;
    if (target === actor.id || !state.alive[target]) ctx.fail('Pick someone else.');
    a.seer[actor.id] = target;
    a.done[actor.id] = true;
    (state.checked[actor.id] = state.checked[actor.id] || []).push({ target, wolf: state.roles[target] === 'wolf', night: state.night });
    maybeEndNight(state, ctx);
  },
  protect(state, actor, { target }, ctx) {
    if (!nightCheck(state, actor, 'healer')) return;
    const a = state.acts;
    if (a.done[actor.id]) return;
    if (!state.alive[target]) ctx.fail('Pick someone else.');
    if (state.lastHealed[actor.id] === target) ctx.fail('Not the same player two nights in a row.');
    if (target === actor.id && !state.healSelf) ctx.fail('You cannot protect yourself in this game.');
    a.healer[actor.id] = target;
    a.done[actor.id] = true;
    maybeEndNight(state, ctx);
  },
  // Witch: once the wolves have picked. Choices wait (witchSave / witchPoison) until brew sends them.
  // brew can also carry the choices itself: { save: true, poison: pid }.
  witchSave(state, actor, { on }, ctx) {
    if (!nightCheck(state, actor, 'witch') || state.acts.done[actor.id]) return;
    if (!wolvesLocked(state)) ctx.fail('Wait for the ' + TT(state).wolves.team + ' first.');
    const w = state.acts.witch[actor.id] = state.acts.witch[actor.id] || { save: false, poison: null };
    w.save = !!on && !!state.potions.save && !!wolfTarget(state, false);
  },
  witchPoison(state, actor, { target }, ctx) {
    if (!nightCheck(state, actor, 'witch') || state.acts.done[actor.id]) return;
    if (!wolvesLocked(state)) ctx.fail('Wait for the ' + TT(state).wolves.team + ' first.');
    const w = state.acts.witch[actor.id] = state.acts.witch[actor.id] || { save: false, poison: null };
    if (!target || target === 'none' || w.poison === target) { w.poison = null; return; }
    if (!state.potions.poison || !state.alive[target] || target === actor.id) ctx.fail('Pick someone else.');
    w.poison = target;
  },
  brew(state, actor, msg, ctx) {
    if (!nightCheck(state, actor, 'witch')) return;
    const a = state.acts;
    if (a.done[actor.id]) return;
    if (!wolvesLocked(state)) ctx.fail('Wait for the ' + TT(state).wolves.team + ' first.');
    const pend = a.witch[actor.id] || { save: false, poison: null };
    const save = msg && msg.save !== undefined ? !!msg.save : pend.save;
    const poison = msg && msg.poison !== undefined ? msg.poison : pend.poison;
    const target = wolfTarget(state, false);
    const useSave = !!save && state.potions.save && !!target;
    const p = poison && poison !== 'none' ? poison : null;
    if (p && (!state.potions.poison || !state.alive[p] || p === actor.id)) ctx.fail('Pick someone else.');
    a.witch[actor.id] = { save: useSave, poison: p, done: true };
    a.done[actor.id] = true;
    maybeEndNight(state, ctx);
  },
  // Anyone awake at night can tap a name and Done. Neither does anything: every phone looks busy the same way.
  suspect(state, actor, { target }, ctx) {
    if (state.phase !== 'night' || !state.acts || !state.alive[actor.id]) return;
    const a = state.acts;
    a.suspect = a.suspect || {};
    if (!target || a.suspect[actor.id] === target) { delete a.suspect[actor.id]; return; }
    if (!state.alive[target]) ctx.fail('Pick someone else.');
    a.suspect[actor.id] = target;
  },
  rest(state, actor, msg, ctx) {
    if (state.phase !== 'night' || !state.acts || !state.alive[actor.id]) return;
    (state.acts.rest = state.acts.rest || {})[actor.id] = true;
  },
  readyVote(state, actor, msg, ctx) {
    if (state.phase !== 'day' || !state.alive[actor.id]) return;
    state.readyVote[actor.id] = !state.readyVote[actor.id];
    const n = aliveIds(state).filter((pid) => state.readyVote[pid]).length;
    if (n > aliveIds(state).length / 2) openVote(state, ctx);
  },
  startVote(state, actor, msg, ctx) {
    if (!actor.isController || state.phase !== 'day') return;
    openVote(state, ctx);
  },
  vote(state, actor, { target }, ctx) {
    if (state.phase !== 'vote' || !state.alive[actor.id]) return;
    if (target !== 'skip' && !voteTargets(state, actor.id).includes(target)) ctx.fail('Pick someone else.');
    state.votes[actor.id] = target;
    if (allVoted(state)) resolveVote(state, ctx);
  },
  unvote(state, actor) {
    if (state.phase !== 'vote') return;
    delete state.votes[actor.id];
  },
  shoot(state, actor, { target }, ctx) {
    if (state.phase !== 'hunter' || !state.hunter || state.hunter.pid !== actor.id) return;
    if (target && (!state.alive[target] || target === actor.id)) ctx.fail('Pick someone else.');
    hunterShoot(state, ctx, target || null);
  },
  // TV / host: move on now (end a TV moment, start the vote, end the night).
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'pause') endPause(state, ctx);
    else if (state.phase === 'day') openVote(state, ctx);
  },
  // TV / host: unstick a step when someone wandered off.
  forceSkip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    switch (state.phase) {
      case 'roles': afterRoles(state, ctx); break;
      case 'night': endNight(state, ctx); break;
      case 'day': openVote(state, ctx); break;
      case 'vote': resolveVote(state, ctx); break;
      case 'hunter': hunterShoot(state, ctx, null); break;
      case 'pause': endPause(state, ctx); break;
      default: break;
    }
  }
};
// ---------------------------------------------------------------- bots
const anyOf = (a) => (a.length ? a[Math.floor(Math.random() * a.length)] : null);
const chance = (p) => Math.random() < p;
function botKnownWolves(state, me) {
  return (state.checked[me] || []).filter((x) => x.wolf && state.alive[x.target]).map((x) => x.target);
}
function botKnownGood(state, me) {
  return (state.checked[me] || []).filter((x) => !x.wolf).map((x) => x.target);
}
function bot(state, me, ctx) {
  if (!isSeated(state, me) || state.phase === 'over' || state.phase === 'pause') return null;
  const role = state.roles[me];
  if (state.phase === 'roles') return state.ready[me] ? null : { type: 'ready' };
  if (state.phase === 'hunter') {
    if (!state.hunter || state.hunter.pid !== me) return null;
    const ids = aliveIds(state).filter((x) => x !== me);
    return { type: 'shoot', target: chance(0.85) ? anyOf(ids) : null };
  }
  if (!state.alive[me]) return null;
  const others = aliveIds(state).filter((x) => x !== me);
  switch (state.phase) {
    case 'night': {
      const a = state.acts;
      if (!a) return null;
      if (role === 'wolf') {
        if (a.peaceful) return a.done[me] ? null : { type: 'meet' };
        if (wolvesLocked(state)) return null;
        const prey = others.filter((x) => state.roles[x] !== 'wolf');
        const picks = wolvesAlive(state).map((w) => a.wolf[w]).filter(Boolean);
        const mine = a.wolf[me];
        // Agree with a packmate's pick; otherwise make one.
        if (picks.length && (!mine || picks.some((x) => x !== mine))) {
          const other = picks.find((x) => x !== mine) || picks[0];
          if (mine === other) return null;
          return { type: 'bite', target: other };
        }
        return mine ? null : { type: 'bite', target: anyOf(prey) };
      }
      if (a.done[me]) return null;
      if (role === 'seer') {
        const seen = new Set((state.checked[me] || []).map((x) => x.target));
        const fresh = others.filter((x) => !seen.has(x));
        return { type: 'see', target: anyOf(fresh.length ? fresh : others) };
      }
      if (role === 'healer') {
        const ok = aliveIds(state).filter((x) => x !== state.lastHealed[me] && (state.healSelf || x !== me));
        return { type: 'protect', target: ok.includes(me) && chance(0.4) ? me : anyOf(ok) };
      }
      if (role === 'witch') {
        if (!wolvesLocked(state)) return null;
        const target = wolfTarget(state, false);
        const save = !!target && state.potions.save && (target === me || chance(0.35));
        const poison = state.potions.poison && state.night >= 2 && chance(0.2) ? anyOf(others) : null;
        return { type: 'brew', save, poison };
      }
      return null;
    }
    case 'day':
      return state.readyVote[me] ? null : (chance(0.5) ? { type: 'readyVote' } : null);
    case 'vote': {
      if (state.votes[me] !== undefined) return null;
      const ids = voteTargets(state, me);
      if (!ids.length) return { type: 'vote', target: 'skip' };
      if (role === 'wolf') {
        const good = ids.filter((x) => state.roles[x] !== 'wolf');
        return { type: 'vote', target: anyOf(good.length ? good : ids) };
      }
      const known = botKnownWolves(state, me).filter((x) => ids.includes(x));
      if (known.length) return { type: 'vote', target: known[0] };
      // Herd: follow the most voted so far, now and then.
      const tally = {};
      Object.values(state.votes).forEach((x) => { if (x !== 'skip' && ids.includes(x)) tally[x] = (tally[x] || 0) + 1; });
      const lead = Object.keys(tally).sort((x, y) => tally[y] - tally[x])[0];
      if (lead && chance(0.55)) return { type: 'vote', target: lead };
      if (chance(0.1)) return { type: 'vote', target: 'skip' };
      const good = new Set(botKnownGood(state, me));
      const pool = ids.filter((x) => !good.has(x));
      return { type: 'vote', target: anyOf(pool.length ? pool : ids) };
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- joins, leaves, dropped phones
function playerJoined(state, p) {
  state.names[p.id] = p.name;
  state.colors[p.id] = p.color;
}
// A phone that dies freezes the step that waits on it. A watch looks every 15 s. Once the player the
// game waits on has been gone for 45 s, their move is skipped (never made at random), like the host's Skip.
const AWAY_MS = 45000, WATCH_MS = 15000;
function armAwayWatch(ctx) {
  if (ctx.players.some((p) => typeof p.connected === 'boolean')) ctx.setTimer('away', WATCH_MS, watchAway);
}
function watchAway(state, ctx) {
  if (state.phase === 'over') return;
  if (!ctx.players.some((p) => p.connected && !p.bot)) return;
  const conn = {};
  ctx.players.forEach((p) => { conn[p.id] = p.connected; });
  const now = Date.now();
  state.away = state.away || {};
  state.seats.forEach((pid) => { if (conn[pid]) delete state.away[pid]; else if (!state.away[pid]) state.away[pid] = now; });
  const gone = (pid) => !!pid && !!state.away[pid] && now - state.away[pid] >= AWAY_MS;
  const note = (pid) => state.log.push(nameOf(state, pid) + "'s phone is not connected, so the game moved on.");
  const ph = state.phase;
  if (ph === 'roles') {
    const late = aliveIds(state).filter((pid) => !state.ready[pid]);
    if (late.length && late.every(gone)) { late.forEach((pid) => { state.ready[pid] = true; }); afterRoles(state, ctx); }
  } else if (ph === 'night' && state.acts) {
    // A gone wolf drops out of tonight's pick; a gone seer/healer/witch skips their move.
    nightActors(state).forEach((pid) => { if (gone(pid) && !state.acts.done[pid]) state.acts.skip[pid] = true; });
    maybeEndNight(state, ctx);
  } else if (ph === 'vote') {
    const missing = aliveIds(state).filter((pid) => state.votes[pid] === undefined);
    if (missing.length && missing.every(gone)) { missing.forEach(note); resolveVote(state, ctx); }
  } else if (ph === 'hunter' && state.hunter && gone(state.hunter.pid)) {
    note(state.hunter.pid); hunterShoot(state, ctx, null);
  }
  armAwayWatch(ctx);
}
function playerLeft(state, pid, ctx) {
  if (!isSeated(state, pid) || state.phase === 'over' || !state.alive[pid]) return;
  const t = TT(state);
  kill(state, pid, 'left', state.phase === 'night' ? t.w.night + ' ' + state.night : t.w.day + ' ' + Math.max(1, state.day));
  state.log.push(nameOf(state, pid) + ' left the game and is out.');
  const ph = state.phase;
  if (ph === 'pause') return; // the win check runs when the TV moment ends
  if (ph === 'hunter' && state.hunter && state.hunter.pid === pid) { hunterShoot(state, ctx, null); return; }
  if (checkWin(state, ctx)) return;
  if (ph === 'roles') { if (aliveIds(state).every((x) => state.ready[x])) afterRoles(state, ctx); return; }
  if (ph === 'night') { if (state.acts) { Object.keys(state.acts.wolf).forEach((w) => { if (state.acts.wolf[w] === pid) delete state.acts.wolf[w]; }); } maybeEndNight(state, ctx); return; }
  if (ph === 'vote') {
    Object.keys(state.votes).forEach((v) => { if (state.votes[v] === pid) delete state.votes[v]; });
    if (state.revote && !state.revote.some((x) => state.alive[x])) { resolveVote(state, ctx); return; }
    if (allVoted(state)) resolveVote(state, ctx);
  }
}

// ---------------------------------------------------------------- views
// What a dead player's card shows to everyone, by the reveal setting.
function shownRole(state, pid, over) {
  if (over) return state.roles[pid];
  if (state.alive[pid]) return undefined;
  if (state.reveal === 'role') return state.roles[pid];
  return undefined;
}
function shownTeam(state, pid, over) {
  if (over) return teamOf(state.roles[pid]);
  if (state.alive[pid] || state.reveal === 'none') return undefined;
  return teamOf(state.roles[pid]);
}
function gameOverStats(state) {
  const t = TT(state);
  const stats = [];
  const nights = state.history.filter((h) => h.kind === 'night');
  const votes = state.history.filter((h) => h.kind === 'vote');
  stats.push({ label: 'Nights', value: String(state.night) });
  const saves = nights.filter((h) => h.saved).length;
  if (saves) stats.push({ label: 'Lives saved', value: String(saves) });
  const wolvesOut = votes.filter((h) => h.banished && state.roles[h.banished] === 'wolf').length;
  stats.push({ label: t.wolves.team + ' voted out', value: String(wolvesOut) });
  const wrong = votes.filter((h) => h.banished && state.roles[h.banished] !== 'wolf').length;
  if (wrong) stats.push({ label: 'Wrong calls', value: String(wrong) });
  const seer = state.seats.find((pid) => state.roles[pid] === 'seer');
  const found = seer ? (state.checked[seer] || []).filter((x) => x.wolf).length : 0;
  if (seer) stats.push({ label: t.roles.seer.name + ' found', value: found + ' of ' + (state.setup.wolf || 0) });
  let best = null;
  if (state.winner === 'fool') best = 'Everyone fell for it.';
  else if (wolvesOut && state.winner === 'village') best = 'The table voted out ' + wolvesOut + ' of the ' + t.wolves.team + '.';
  else if (state.winner === 'wolves') {
    const survivors = state.seats.filter((pid) => state.alive[pid] && state.roles[pid] === 'wolf');
    if (survivors.length) best = survivors.map((pid) => nameOf(state, pid)).join(' and ') + ' made it to the end without getting caught.';
  }
  return { stats, bestMoment: best };
}
function view(state, viewer, ctx) {
  const over = state.phase === 'over';
  const t = TT(state);
  const seated = isSeated(state, viewer.id);
  const myRole = seated ? state.roles[viewer.id] : null;
  const conn = {};
  ctx.players.forEach((p) => { conn[p.id] = p.connected; });
  const inRoom = new Set(ctx.players.map((p) => p.id));
  const verdict = state.phase === 'pause' && state.pause && state.pause.kind === 'verdict';
  const wolfMates = myRole === 'wolf' || over;
  const seats = state.seats.map((pid, i) => ({
    id: pid, seat: i + 1, name: state.names[pid], color: state.colors[pid],
    connected: inRoom.has(pid) ? !!conn[pid] : false, left: !inRoom.has(pid),
    alive: !!state.alive[pid],
    role: shownRole(state, pid, over),
    team: shownTeam(state, pid, over),
    // Wolves see their packmates; nobody else does.
    wolf: wolfMates && myRole === 'wolf' && state.roles[pid] === 'wolf' ? true : undefined,
    how: !state.alive[pid] ? state.deathsBy[pid] : undefined,
    diedOn: !state.alive[pid] ? state.diedOn[pid] : undefined,
    ready: state.phase === 'roles' ? !!state.ready[pid] : undefined,
    readyVote: state.phase === 'day' ? !!state.readyVote[pid] : undefined,
    voted: state.phase === 'vote' ? state.votes[pid] !== undefined : undefined,
    winner: over ? state.winners.includes(pid) : undefined
  }));
  const pause = state.pause ? Object.assign({}, state.pause) : null;
  if (pause) {
    pause.dead = (pause.died || []).map((pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid], role: shownRole(state, pid, over), team: shownTeam(state, pid, over), how: state.deathsBy[pid] }));
    if (pause.kind === 'shot') pause.byName = nameOf(state, pause.by);
    delete pause.then;
    delete pause.hunterDone;
  }
  const v = {
    phase: state.phase, step: state.step,
    themeId: state.theme, theme: { name: t.name, emoji: t.emoji, village: t.village, wolves: t.wolves, roles: t.roles, w: t.w },
    night: state.night, day: state.day,
    n: state.n,
    setup: state.setup,
    aliveCount: aliveIds(state).length,
    seats,
    pause,
    hunter: state.hunter ? { id: state.hunter.pid, name: nameOf(state, state.hunter.pid) } : null,
    revote: state.revote,
    votedCount: state.phase === 'vote' ? Object.keys(state.votes).length : 0,
    readyCount: state.phase === 'day' ? aliveIds(state).filter((pid) => state.readyVote[pid]).length : 0,
    peacefulNight: state.phase === 'night' && state.acts ? !!state.acts.peaceful : false,
    narrator: state.narrator,
    reveal: state.reveal,
    showVotes: state.showVotes,
    log: state.log.slice(-14),
    history: state.history.map((h) => ({ kind: h.kind, n: h.n, died: h.died, saved: h.kind === 'night' ? h.saved : undefined, banished: h.banished, tie: h.tie, votes: h.kind === 'vote' && state.showVotes ? h.votes : undefined, by: h.by, peaceful: h.peaceful })),
    timerEnds: state.timerEnds,
    discussSecs: state.discussSecs,
    nightEnds: state.phase === 'night' ? state.nightEnds : null,
    now: Date.now(),
    mode: ctx.mode
  };
  if (over) {
    v.winner = state.winner;
    v.winReason = state.winReason;
    const st = gameOverStats(state);
    v.stats = st.stats;
    v.bestMoment = st.bestMoment;
  }
  if (seated && !viewer.isScreen) {
    const me = {
      dealId: state.dealId,
      id: viewer.id, role: myRole, team: teamOf(myRole), alive: !!state.alive[viewer.id],
      turned: state.turned[viewer.id] || undefined,
      ready: !!state.ready[viewer.id],
      wolves: myRole === 'wolf' ? state.seats.filter((pid) => state.roles[pid] === 'wolf' && pid !== viewer.id) : undefined,
      checks: myRole === 'seer' ? (state.checked[viewer.id] || []).map((x) => ({ target: x.target, wolf: x.wolf, night: x.night })) : undefined,
      potions: myRole === 'witch' ? Object.assign({}, state.potions) : undefined,
      vote: state.phase === 'vote' ? (state.votes[viewer.id] === undefined ? null : state.votes[viewer.id]) : undefined,
      voteTargets: state.phase === 'vote' && state.alive[viewer.id] ? voteTargets(state, viewer.id) : undefined,
      readyVote: state.phase === 'day' ? !!state.readyVote[viewer.id] : undefined,
      shooter: state.phase === 'hunter' && state.hunter && state.hunter.pid === viewer.id
    };
    // Tonight's secret task, only for this phone.
    if (state.phase === 'night' && state.acts && me.alive) {
      const a = state.acts;
      const others = aliveIds(state).filter((pid) => pid !== viewer.id);
      if (myRole === 'wolf') {
        const picks = {};
        wolvesAlive(state).forEach((w) => { if (a.wolf[w]) picks[w] = a.wolf[w]; });
        me.task = { kind: a.peaceful ? 'meet' : 'bite', targets: others.filter((pid) => state.roles[pid] !== 'wolf'), picks, mine: a.wolf[viewer.id] || null,
          locked: wolvesLocked(state), done: !!a.done[viewer.id] };
      } else if (myRole === 'seer') {
        const ck = (state.checked[viewer.id] || []).find((x) => x.night === state.night);
        me.task = { kind: 'see', targets: others, done: !!a.done[viewer.id], result: ck ? { target: ck.target, wolf: ck.wolf } : null };
      } else if (myRole === 'healer') {
        me.task = { kind: 'protect', targets: aliveIds(state).filter((pid) => (state.healSelf || pid !== viewer.id)), blocked: state.lastHealed[viewer.id] || null,
          done: !!a.done[viewer.id], mine: a.healer[viewer.id] || null };
      } else if (myRole === 'witch' && (state.potions.save || state.potions.poison)) {
        const locked = wolvesLocked(state);
        me.task = { kind: 'brew', waiting: !locked, attacked: locked ? wolfTarget(state, false) : null, targets: others,
          save: state.potions.save, poison: state.potions.poison, done: !!a.done[viewer.id], chose: a.witch[viewer.id] || null };
      } else {
        me.task = { kind: 'sleep', targets: others };
      }
      me.task.suspect = (a.suspect || {})[viewer.id] || null;
      me.task.rest = !!(a.rest || {})[viewer.id];
    }
    v.me = me;
  }
  return v;
}

// The host can switch the theme mid-game (live setting): names and look follow at once.
function liveSetting(state, key, value) { if (key === 'theme' && THEMES[value]) state.theme = value; return state; }

module.exports = {
  meta, settings, setup,
  actions,
  view, bot, playerJoined, playerLeft, liveSetting,
  // exported for tests
  _test: { roleList, wolfCount, THEMES, endNight, resolveVote, checkWin }
};
