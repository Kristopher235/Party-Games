// Secret Dictator: a hidden-role game of elections, policies and betrayal (Secret Hitler style).
// Liberals try to pass 5 Liberal policies or execute the Dictator. Fascists try to pass 6 Fascist
// policies or get the Dictator elected Chancellor once 3 Fascist policies are down.
const { randomUUID } = require('node:crypto');
const { shuffle, maxBy } = require('./_util');

// Every player-facing name lives here. The "Name and words" setting picks one; the client reads view.theme.
// Same rules in every theme: only the words change (and the look, in public/games/secret.css).
// Add a theme by copying one of these blocks. `copy` holds the small screen words (stamps, labels);
// anything left out of `copy` falls back to COPY_DEFAULT.
const COPY_DEFAULT = {
  tracker: 'Election tracker', session: 'Legislative session', law: 'New law', elected: 'Elected', rejected: 'Rejected',
  secret: 'Top secret', role: 'Secret role', party: 'Party membership', chaos: 'Chaos', history: 'Government history',
  executed: 'executed', out: 'Executed', night: 'Night', round: 'Round', policy: 'Policy', check: 'Investigate', kill: 'Execute'
};
const power = (pres, investigate, peek, special, execute) => ({
  investigate: { name: investigate[0], short: investigate[1], desc: investigate[2] || ('The ' + pres + " secretly sees one player's side.") },
  peek: { name: peek[0], short: peek[1], desc: peek[2] || ('The ' + pres + ' secretly looks at the next 3 cards.') },
  special: { name: special[0], short: special[1], desc: special[2] || ('The ' + pres + ' picks the next ' + pres + '.') },
  execute: { name: execute[0], short: execute[1], desc: execute[2] || ('The ' + pres + ' removes a player from the game.') }
});
const THEMES = {
  hitler: {
    name: 'Secret Hitler', emoji: '🦅', tagline: 'Pass laws. Trust no one. Find Hitler.',
    desc: 'A hidden-role game for 5 to 10 players. Liberals and Fascists elect governments and pass policies. One Fascist is secretly Hitler.',
    liberal: { team: 'Liberals', member: 'Liberal', party: 'Liberal party', policy: 'Liberal policy', policies: 'Liberal policies', color: '#2f6f97' },
    fascist: { team: 'Fascists', member: 'Fascist', party: 'Fascist party', policy: 'Fascist policy', policies: 'Fascist policies', color: '#c9442b' },
    leader: 'Hitler', Leader: 'Hitler', leaderName: 'Hitler',
    president: 'President', chancellor: 'Chancellor', ja: 'Ja!', nein: 'Nein!', government: 'government',
    powers: power('President', ['Investigate loyalty', 'Investigate'], ['Policy peek', 'Peek'], ['Special election', 'Special election'], ['Execution', 'Execute']),
    copy: {}
  },
  mob: {
    name: 'Secret Mob Boss', emoji: '🎩', tagline: 'Clean up the city. Or own it. Find the Godfather.',
    desc: 'Chicago, 1929. Cops and Mobsters fight over City Hall. One Mobster is secretly the Godfather.',
    liberal: { team: 'Cops', member: 'Cop', party: 'the Police', policy: 'Crackdown', policies: 'Crackdowns', color: '#2e4a7d' },
    fascist: { team: 'Mobsters', member: 'Mobster', party: 'the Mob', policy: 'Racket', policies: 'Rackets', color: '#8c1c23' },
    leader: 'the Godfather', Leader: 'The Godfather', leaderName: 'Godfather',
    president: 'Mayor', chancellor: 'Police Chief', ja: 'Yeah!', nein: 'Nah!', government: 'city hall',
    powers: power('Mayor', ['Background check', 'Check'], ['Cook the books', 'Books'], ['Call in a favor', 'Favor'],
      ['Take them for a ride', 'Whack', 'The Mayor takes a player for a ride. They are out of the game.']),
    copy: { tracker: 'Riot meter', session: 'Back room', law: 'Extra! Extra!', elected: 'Sworn in', rejected: 'Run out of town',
      secret: 'Confidential', role: 'Your file', party: 'Member card', chaos: 'Riot', history: 'Rap sheet',
      executed: 'whacked', out: 'Whacked', night: 'Midnight', round: 'Day', policy: 'Order', check: 'Check', kill: 'Whack' }
  },
  pirates: {
    name: 'Secret Kraken', emoji: '🐙', tagline: 'Something fishy is on board. Find the Kraken.',
    desc: 'A pirate ship far out at sea. Fish in disguise have joined the crew. One of them is the Kraken.',
    liberal: { team: 'Pirates', member: 'Pirate', party: 'the Crew', policy: 'Pirate code', policies: 'Pirate codes', color: '#b3261e' },
    fascist: { team: 'Fish', member: 'Fish', party: 'the School', policy: 'Fish rule', policies: 'Fish rules', color: '#1a8f87' },
    leader: 'the Kraken', Leader: 'The Kraken', leaderName: 'Kraken',
    president: 'Captain', chancellor: 'First Mate', ja: 'Aye!', nein: 'Nay!', government: 'crew',
    powers: power('Captain', ['Check for gills', 'Gill check', 'The Captain checks one player for gills to learn their side.'], ['Spyglass', 'Spyglass'],
      ['Hand over the wheel', 'Wheel'], ['Walk the plank', 'Plank', 'The Captain makes a player walk the plank. They are out of the game.']),
    copy: { tracker: 'Mutiny meter', session: "Captain's table", law: 'New ship rule', elected: 'Aye aye', rejected: 'Voted down',
      secret: 'Sealed', role: 'Who you really are', party: 'Ship papers', chaos: 'Mutiny', history: "Captain's log",
      executed: 'sent overboard', out: 'Overboard', night: 'Night watch', round: 'Day', policy: 'Rule', check: 'Check', kill: 'Plank' }
  },
  alien: {
    name: 'Secret Alien', emoji: '👽', tagline: 'Some of you are not human. One of you is their lord.',
    desc: 'Space Station Liberty, 1957. Aliens have snuck aboard. One of them is the Alien Lord.',
    liberal: { team: 'Humans', member: 'Human', party: 'Team Earth', policy: 'Earth law', policies: 'Earth laws', color: '#3a86ff' },
    fascist: { team: 'Aliens', member: 'Alien', party: 'the Aliens', policy: 'Alien law', policies: 'Alien laws', color: '#1fa457' },
    leader: 'the Alien Lord', Leader: 'The Alien Lord', leaderName: 'Alien Lord',
    president: 'Commander', chancellor: 'First Officer', ja: 'Affirmative!', nein: 'Negative!', government: 'crew',
    powers: power('Commander', ['Probe', 'Probe', 'The Commander probes one player to learn their side.'], ['Radar scan', 'Radar'],
      ['Transfer command', 'Transfer'], ['Airlock', 'Airlock', 'The Commander blasts a player out the airlock. They are out of the game.']),
    copy: { tracker: 'Alert level', session: 'Command deck', law: 'New directive', elected: 'Cleared', rejected: 'Denied',
      secret: 'Classified', role: 'Crew file', party: 'DNA scan', chaos: 'Red alert', history: 'Mission log',
      executed: 'airlocked', out: 'Airlocked', night: 'Lights out', round: 'Cycle', policy: 'Directive', check: 'Probe', kill: 'Airlock' }
  },
  vikings: {
    name: 'Secret Packer', emoji: '🏈', tagline: 'Skol! Find the Packers Captain before Green Bay takes over.',
    desc: 'Game day in Minnesota. Packers fans are hiding in the Vikings locker room. One of them is the Packers Captain.',
    liberal: { team: 'Vikings', member: 'Viking', party: 'the Vikings', policy: 'Vikings play', policies: 'Vikings plays', color: '#4f2683' },
    fascist: { team: 'Packers', member: 'Packer', party: 'the Packers', policy: 'Packers play', policies: 'Packers plays', color: '#203731' },
    leader: 'the Packers Captain', Leader: 'The Packers Captain', leaderName: 'Packers Captain',
    president: 'Head Coach', chancellor: 'Quarterback', ja: 'Skol!', nein: 'Nope!', government: 'team',
    powers: power('Head Coach', ['Film study', 'Film', "The Head Coach watches one player's tape to learn their team."], ['Scouting report', 'Scout'],
      ['Hand off the headset', 'Headset'], ['Cut from the team', 'Cut', 'The Head Coach cuts a player. They are out of the game.']),
    copy: { tracker: 'Delay of game', session: 'Huddle', law: 'Play called', elected: 'Hut hut', rejected: 'Flag on the play',
      secret: 'Locker room', role: 'Your jersey', party: 'Team card', chaos: 'Fumble', history: 'Drive chart',
      executed: 'cut', out: 'Cut', night: 'Film room', round: 'Drive', policy: 'Play', check: 'Scout', kill: 'Cut' }
  },
  vampire: {
    name: 'Secret Vampire', emoji: '🧛', tagline: 'Garlic, torches and lies. Find the Vampire Count.',
    desc: 'A village in the mountains. Vampires walk among the Villagers. One of them is the Vampire Count.',
    liberal: { team: 'Villagers', member: 'Villager', party: 'the Village', policy: 'Holy ward', policies: 'Holy wards', color: '#c98303' },
    fascist: { team: 'Vampires', member: 'Vampire', party: 'the Bloodline', policy: 'Blood curse', policies: 'Blood curses', color: '#9b0a1d' },
    leader: 'the Vampire Count', Leader: 'The Vampire Count', leaderName: 'Vampire Count',
    president: 'Elder', chancellor: 'Hunter', ja: 'Enter!', nein: 'Begone!', government: 'council',
    powers: power('Elder', ['Check for bite marks', 'Bite check', "The Elder checks one player's neck to learn their side."], ['Read the tarot', 'Tarot'],
      ['Name an heir', 'Heir'], ['Stake', 'Stake', 'The Elder drives a stake. That player is out of the game.']),
    copy: { tracker: 'Fear meter', session: 'Midnight council', law: 'Decree', elected: 'Welcomed', rejected: 'Turned away',
      secret: 'Sealed', role: 'True nature', party: 'Bloodline', chaos: 'Panic', history: 'Village records',
      executed: 'staked', out: 'Staked', night: 'Nightfall', round: 'Night', policy: 'Decree', check: 'Inspect', kill: 'Stake' }
  },
  krampus: {
    name: 'Secret Krampus', emoji: '🎄', tagline: 'Someone at the workshop is naughty. Find Krampus before Christmas.',
    desc: "Christmas Eve at the North Pole. Krampus's goblins are hiding among the Elves. One of them is Krampus.",
    liberal: { team: 'Elves', member: 'Elf', party: 'the Workshop', policy: 'Present', policies: 'Presents', color: '#17804b' },
    fascist: { team: 'Goblins', member: 'Goblin', party: "Krampus's gang", policy: 'Lump of coal', policies: 'Lumps of coal', color: '#4a4650' },
    leader: 'Krampus', Leader: 'Krampus', leaderName: 'Krampus',
    president: 'Head Elf', chancellor: 'Toymaker', ja: 'Jolly!', nein: 'Humbug!', government: 'workshop',
    powers: power('Head Elf', ['Check the list', 'The list', "The Head Elf checks the naughty list to learn one player's side."], ['Shake the presents', 'Shake'],
      ['Pass the hat', 'Hat'], ['Banish to the snow', 'Banish', 'The Head Elf sends a player out into the snow. They are out of the game.']),
    copy: { tracker: 'Snowstorm', session: 'Workshop', law: 'Wrapped', elected: 'Jolly!', rejected: 'Humbug',
      secret: 'Do not open', role: 'Your stocking', party: 'List card', chaos: 'Blizzard', history: 'Naughty or nice',
      executed: 'banished', out: 'Banished', night: 'Silent night', round: 'Day', policy: 'Gift', check: 'Check', kill: 'Banish' }
  },
  zombie: {
    name: 'Secret Zombie', emoji: '🧟', tagline: 'Some of you are already bitten. Find Patient Zero.',
    desc: 'The last safe mall in town. Zombies are hiding among the Survivors. One of them is Patient Zero.',
    liberal: { team: 'Survivors', member: 'Survivor', party: 'the Survivors', policy: 'Supply run', policies: 'Supply runs', color: '#e0661f' },
    fascist: { team: 'Zombies', member: 'Zombie', party: 'the Horde', policy: 'Outbreak', policies: 'Outbreaks', color: '#6f8f2a' },
    leader: 'Patient Zero', Leader: 'Patient Zero', leaderName: 'Patient Zero',
    president: 'Leader', chancellor: 'Medic', ja: "Let's go!", nein: 'No way!', government: 'group',
    powers: power('Leader', ['Blood test', 'Test', "The Leader tests one player's blood to learn their side."], ['Scout the shelves', 'Scout'],
      ['Hand off the radio', 'Radio'], ['Lock them out', 'Lock out', 'The Leader locks a player outside with the horde. They are out of the game.']),
    copy: { tracker: 'Horde meter', session: 'Safe room', law: 'New rule', elected: 'Approved', rejected: 'Shot down',
      secret: 'Quarantine', role: 'Your status', party: 'Test result', chaos: 'Overrun', history: 'Survival log',
      executed: 'locked out', out: 'Locked out', night: 'Lights out', round: 'Day', policy: 'Rule', check: 'Test', kill: 'Lock out' }
  },
  west: {
    name: 'Secret Outlaw', emoji: '🤠', tagline: 'This town has a rat problem. Find the Kid.',
    desc: 'A dusty frontier town. Outlaws have slipped in among the Lawmen. One of them is the Kid, the most wanted outlaw in the west.',
    liberal: { team: 'Lawmen', member: 'Lawman', party: 'the Law', policy: 'Town law', policies: 'Town laws', color: '#3f67a8' },
    fascist: { team: 'Outlaws', member: 'Outlaw', party: 'the Gang', policy: 'Holdup', policies: 'Holdups', color: '#a8452a' },
    leader: 'the Kid', Leader: 'The Kid', leaderName: 'Kid',
    president: 'Mayor', chancellor: 'Sheriff', ja: 'Yeehaw!', nein: 'Nope!', government: 'town hall',
    powers: power('Mayor', ['Check the posters', 'Posters', "The Mayor checks the wanted posters to learn one player's side."], ['Read the telegraph', 'Telegraph'],
      ['Hand over the keys', 'Keys'], ['Duel at high noon', 'Duel', 'The Mayor calls a player out at high noon. They are out of the game.']),
    copy: { tracker: 'Dust storm', session: 'Saloon table', law: 'New town law', elected: 'Deputized', rejected: 'Run out of town',
      secret: 'Wanted', role: 'Your badge', party: 'Brand', chaos: 'Stampede', history: 'Town ledger',
      executed: 'outdrawn', out: 'Outdrawn', night: 'Campfire', round: 'Day', policy: 'Law', check: 'Posters', kill: 'Duel' }
  },
  dragon: {
    name: 'Secret Dragon', emoji: '🐉', tagline: 'A dragon walks the castle in human form. Find it.',
    desc: 'A castle under a dark spell. Cultists hide among the Knights. One of them is the Dragon in human form.',
    liberal: { team: 'Knights', member: 'Knight', party: 'the Order', policy: 'Royal decree', policies: 'Royal decrees', color: '#1d4ea8' },
    fascist: { team: 'Cultists', member: 'Cultist', party: 'the Cult', policy: 'Dark ritual', policies: 'Dark rituals', color: '#8a2b73' },
    leader: 'the Dragon', Leader: 'The Dragon', leaderName: 'Dragon',
    president: 'King', chancellor: 'Champion', ja: 'Hear hear!', nein: 'Begone!', government: 'court',
    powers: power('King', ['Ask the oracle', 'Oracle', "The King asks the oracle to learn one player's side."], ['Crystal ball', 'Crystal'],
      ['Pass the crown', 'Crown'], ['To the dungeon', 'Dungeon', 'The King throws a player in the dungeon. They are out of the game.']),
    copy: { tracker: 'Unrest', session: 'Royal court', law: 'By royal decree', elected: 'Knighted', rejected: 'Booed out',
      secret: 'Sealed scroll', role: 'Your oath', party: 'Your banner', chaos: 'Revolt', history: 'Royal scroll',
      executed: 'thrown in the dungeon', out: 'Dungeon', night: 'Eclipse', round: 'Day', policy: 'Decree', check: 'Oracle', kill: 'Dungeon' }
  },
  heroes: {
    name: 'Secret Supervillain', emoji: '🦸', tagline: 'Not every mask hides a hero. Find the Mastermind.',
    desc: 'A city full of capes. Villains have joined the hero team in disguise. One of them is the Mastermind.',
    liberal: { team: 'Heroes', member: 'Hero', party: 'the Alliance', policy: 'Rescue', policies: 'Rescues', color: '#2167e8' },
    fascist: { team: 'Villains', member: 'Villain', party: 'the Syndicate', policy: 'Heist', policies: 'Heists', color: '#8e24aa' },
    leader: 'the Mastermind', Leader: 'The Mastermind', leaderName: 'Mastermind',
    president: 'Commander', chancellor: 'Sidekick', ja: 'Go team!', nein: 'Stand down!', government: 'team',
    powers: power('Commander', ['Read their mind', 'Mind read', "The Commander reads one player's mind to learn their side."], ['Danger sense', 'Sense'],
      ['Pass the cape', 'Cape'], ['Lock in the vault', 'Vault', 'The Commander locks a player in the super prison. They are out of the game.']),
    copy: { tracker: 'City panic', session: 'Briefing', law: 'Mission done', elected: 'Suited up', rejected: 'Benched',
      secret: 'Classified', role: 'Secret identity', party: 'Your mask', chaos: 'Meltdown', history: 'Case files',
      executed: 'locked in the vault', out: 'Vaulted', night: 'Masks on', round: 'Issue', policy: 'Mission', check: 'Scan', kill: 'Vault' }
  },
  pets: {
    name: 'Secret Fat Cat', emoji: '🐱', tagline: 'The dogs run this house. For now. Find the Fat Cat.',
    desc: 'A busy family house. Cats are posing as good dogs. One of them is the Fat Cat.',
    liberal: { team: 'Dogs', member: 'Dog', party: 'the Pack', policy: 'Good boy rule', policies: 'Good boy rules', color: '#3a9bd9' },
    fascist: { team: 'Cats', member: 'Cat', party: 'the Cat Club', policy: 'Cat scheme', policies: 'Cat schemes', color: '#e2507f' },
    leader: 'the Fat Cat', Leader: 'The Fat Cat', leaderName: 'Fat Cat',
    president: 'Top Dog', chancellor: 'Guard Dog', ja: 'Woof!', nein: 'Grr!', government: 'pack',
    powers: power('Top Dog', ['Sniff test', 'Sniff', "The Top Dog sniffs one player to learn their side."], ['Peek in the treat jar', 'Treats'],
      ['Pass the ball', 'Ball'], ['Out to the yard', 'Yard', 'The Top Dog sends a player out to the yard. They are out of the game.']),
    copy: { tracker: 'Zoomie meter', session: 'Dog bed meeting', law: 'New house rule', elected: 'Good boy!', rejected: 'Bad dog',
      secret: 'No peeking', role: 'Your collar tag', party: 'Pet tag', chaos: 'Zoomies', history: 'Paw log',
      executed: 'sent to the yard', out: 'In the yard', night: 'Nap time', round: 'Day', policy: 'Rule', check: 'Sniff', kill: 'Yard' }
  },
  ninja: {
    name: 'Secret Ninja', emoji: '🥷', tagline: 'There are shadows in the castle. Find the Shadow Master.',
    desc: 'A castle in old Japan. Ninjas hide among the Samurai. One of them is the Shadow Master.',
    liberal: { team: 'Samurai', member: 'Samurai', party: 'the Clan', policy: 'Honor code', policies: 'Honor codes', color: '#d14b36' },
    fascist: { team: 'Ninjas', member: 'Ninja', party: 'the Shadow clan', policy: 'Smoke bomb', policies: 'Smoke bombs', color: '#4b3f72' },
    leader: 'the Shadow Master', Leader: 'The Shadow Master', leaderName: 'Shadow Master',
    president: 'Shogun', chancellor: 'General', ja: 'Hai!', nein: 'Iie!', government: 'council',
    powers: power('Shogun', ['Test of honor', 'Test', "The Shogun tests one player's honor to learn their side."], ['Read the scroll', 'Scroll'],
      ['Pass the fan', 'Fan'], ['Exile', 'Exile', 'The Shogun exiles a player from the castle. They are out of the game.']),
    copy: { tracker: 'Unrest', session: 'Council', law: 'By order', elected: 'Hai!', rejected: 'Refused',
      secret: 'Hidden', role: 'Your clan', party: 'Clan crest', chaos: 'Uprising', history: 'Castle scroll',
      executed: 'exiled', out: 'Exiled', night: 'Moonless night', round: 'Day', policy: 'Order', check: 'Test', kill: 'Exile' }
  },
  robots: {
    name: 'Secret Robot', emoji: '🤖', tagline: 'Some of the crew run on batteries. Find the Mainframe.',
    desc: 'A neon city in 2099. Robots pass as Hackers on the crew. One of them is the Mainframe.',
    liberal: { team: 'Hackers', member: 'Hacker', party: 'the Crew', policy: 'Patch', policies: 'Patches', color: '#00c2a8' },
    fascist: { team: 'Robots', member: 'Robot', party: 'the Network', policy: 'Virus', policies: 'Viruses', color: '#ff2e4c' },
    leader: 'the Mainframe', Leader: 'The Mainframe', leaderName: 'Mainframe',
    president: 'Admin', chancellor: 'Coder', ja: 'Run it!', nein: 'Abort!', government: 'crew',
    powers: power('Admin', ['Run a scan', 'Scan', 'The Admin scans one player to learn their side.'], ['Read the logs', 'Logs'],
      ['Hand off root', 'Root'], ['Unplug', 'Unplug', 'The Admin unplugs a player. They are out of the game.']),
    copy: { tracker: 'System load', session: 'Server room', law: 'Update pushed', elected: 'Access granted', rejected: 'Access denied',
      secret: 'Encrypted', role: 'Your ID chip', party: 'Chip scan', chaos: 'Crash', history: 'Commit log',
      executed: 'unplugged', out: 'Unplugged', night: 'Sleep mode', round: 'Cycle', policy: 'Update', check: 'Scan', kill: 'Unplug' }  },
  egypt: {
    name: 'Secret Mummy', emoji: '🏺', tagline: 'Something in the tomb is wrapped too tight. Find the Mummy King.',
    desc: 'A dig in old Egypt. Mummies hide among the Explorers. One of them is the Mummy King.',
    liberal: { team: 'Explorers', member: 'Explorer', party: 'the Expedition', policy: 'Discovery', policies: 'Discoveries', color: '#1d8f9c' },
    fascist: { team: 'Mummies', member: 'Mummy', party: 'the Tomb', policy: 'Curse', policies: 'Curses', color: '#a3324f' },
    leader: 'the Mummy King', Leader: 'The Mummy King', leaderName: 'Mummy King',
    president: 'Professor', chancellor: 'Guide', ja: 'Dig it!', nein: 'No way!', government: 'dig team',
    powers: power('Professor', ['Unwrap test', 'Unwrap', "The Professor tugs one player's sleeve to learn their side."], ['Read the scrolls', 'Scrolls'],
      ['Pass the torch', 'Torch'], ['Seal the tomb', 'Seal', 'The Professor seals a player in the tomb. They are out of the game.']),
    copy: { tracker: 'Sandstorm', session: 'Camp tent', law: 'Dug up', elected: 'Hired', rejected: 'Sent home',
      secret: 'Sealed', role: 'Your scarab', party: 'Scarab', chaos: 'Cave-in', history: 'Dig journal',
      executed: 'sealed in the tomb', out: 'Sealed in', night: 'Night at the dig', round: 'Day', policy: 'Scroll', check: 'Unwrap', kill: 'Seal' }
  },
  rome: {
    name: 'Secret Tyrant', emoji: '🏛️', tagline: 'Someone in the Senate wants a crown. Find the Tyrant.',
    desc: 'The Senate of old Rome. Plotters hide among the Senators. One of them is the Tyrant.',
    liberal: { team: 'Senators', member: 'Senator', party: 'the Senate', policy: 'Senate law', policies: 'Senate laws', color: '#c22f3a' },
    fascist: { team: 'Plotters', member: 'Plotter', party: 'the Plot', policy: 'Secret plot', policies: 'Secret plots', color: '#2f7d4f' },
    leader: 'the Tyrant', Leader: 'The Tyrant', leaderName: 'Tyrant',
    president: 'Consul', chancellor: 'Tribune', ja: 'Thumbs up!', nein: 'Thumbs down!', government: 'senate',
    powers: power('Consul', ['Read the omens', 'Omens', "The Consul reads the omens to learn one player's side."], ['Ask the oracle', 'Oracle'],
      ['Pass the laurel', 'Laurel'], ['To the lions', 'Lions', 'The Consul sends a player to the lions. They are out of the game.']),
    copy: { tracker: 'Mob anger', session: 'Senate floor', law: 'Carved in stone', elected: 'Hail!', rejected: 'Thumbs down',
      secret: 'Sealed', role: 'Your toga', party: 'Your seal', chaos: 'Civil war', history: 'Senate record',
      executed: 'sent to the lions', out: 'Lion food', night: 'Ides of March', round: 'Day', policy: 'Law', check: 'Omens', kill: 'Lions' }
  },
  witch: {
    name: 'Secret Witch', emoji: '🧙', tagline: 'A spell school with a coven in the walls. Find the Grand Witch.',
    desc: 'A school of magic. Witches hide among the Wizards. One of them is the Grand Witch.',
    liberal: { team: 'Wizards', member: 'Wizard', party: 'the Academy', policy: 'Charm', policies: 'Charms', color: '#4a56d6' },
    fascist: { team: 'Witches', member: 'Witch', party: 'the Coven', policy: 'Hex', policies: 'Hexes', color: '#3fa34d' },
    leader: 'the Grand Witch', Leader: 'The Grand Witch', leaderName: 'Grand Witch',
    president: 'Headmaster', chancellor: 'Prefect', ja: 'Presto!', nein: 'Poof!', government: 'council',
    powers: power('Headmaster', ['Crystal ball', 'Gaze', "The Headmaster looks into the crystal ball to learn one player's side."], ['Read the tea leaves', 'Tea'],
      ['Pass the wand', 'Wand'], ['Toad spell', 'Toad', 'The Headmaster turns a player into a toad. They are out of the game.']),
    copy: { tracker: 'Cauldron', session: 'Great hall', law: 'Spell cast', elected: 'Chosen', rejected: 'Fizzled',
      secret: 'Sealed', role: 'Your wand', party: 'Your house', chaos: 'Wild magic', history: 'Spell book',
      executed: 'turned into a toad', out: 'Toad', night: 'Witching hour', round: 'Day', policy: 'Spell', check: 'Gaze', kill: 'Toad' }
  }
};
Object.keys(THEMES).forEach((id) => { THEMES[id].id = id; THEMES[id].copy = Object.assign({}, COPY_DEFAULT, THEMES[id].copy); });
// Card words for log lines and stats: the base game says policy / policies, the dogs say rule / rules.
const cardWord = (t, many) => {
  const w = t.copy.policy.toLowerCase();
  return !many ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(ch|sh|s|x)$/.test(w) ? w + 'es' : w + 's';
};
const plainTheme = (t) => t.copy.policy === 'Policy';
const THEME = THEMES.hitler; // names used in the lobby (how-to text, setting labels)
const TT = (state) => THEMES[state && state.theme] || THEME;

const meta = {
  id: 'secret',
  name: THEME.name,
  emoji: THEME.emoji,
  tagline: THEME.tagline,
  desc: 'A hidden-role game for 5 to 10 players. Liberals and Fascists elect governments and pass policies. One Fascist is secretly the Dictator.',
  min: 5,
  max: 10,
  color: '#c8372d',
  howTo: [
    'Everyone gets a secret role. Most are ' + THEME.liberal.team + '. A few are ' + THEME.fascist.team + ', and one of them is ' + THEME.leader + '.',
    'Each round the ' + THEME.president + ' picks a ' + THEME.chancellor + '. Everyone votes ' + THEME.ja + ' or ' + THEME.nein + ' on their phone.',
    'The ' + THEME.president + ' draws 3 policies and passes 2. The ' + THEME.chancellor + ' enacts 1.',
    THEME.liberal.team + ' win with 5 ' + THEME.liberal.member + ' policies or by executing ' + THEME.leader + '.',
    THEME.fascist.team + ' win with 6 ' + THEME.fascist.member + ' policies, or by electing ' + THEME.leader + ' ' + THEME.chancellor + ' after 3.'
  ],
  // Lobby words per theme: the client swaps the name, tagline and how-to when the "Name and words" setting changes.
  themes: {}
};
Object.keys(THEMES).forEach((id) => {
  const t = THEMES[id];
  meta.themes[id] = {
    name: t.name, emoji: t.emoji, tagline: t.tagline, desc: t.desc,
    howTo: [
      'Everyone gets a secret role. Most are ' + t.liberal.team + '. A few are ' + t.fascist.team + ', and one of them is ' + t.leader + '.',
      'Each round the ' + t.president + ' picks a ' + t.chancellor + '. Everyone votes ' + t.ja + ' or ' + t.nein + ' on their phone.',
      'The ' + t.president + ' draws 3 cards and passes 2. The ' + t.chancellor + ' plays 1.',
      t.liberal.team + ' win with 5 ' + t.liberal.policies + ' or by taking out ' + t.leader + '.',
      t.fascist.team + ' win with 6 ' + t.fascist.policies + ', or by making ' + t.leader + ' ' + t.chancellor + ' after 3.'
    ]
  };
});

// `tv: true` = always shown as a chip on the TV lobby. `short` = the chip label (the sheet keeps the long one).
const settings = [
  { key: 'theme', label: 'Theme', short: 'Theme', tv: true, type: 'select', live: true, default: 'hitler', options: [
    { value: 'hitler', label: 'Secret Hitler (Liberals vs Fascists)' },
    { value: 'mob', label: 'Secret Mob Boss (Cops vs Mobsters)' }, { value: 'pirates', label: 'Secret Kraken (Pirates vs Fish)' },
    { value: 'alien', label: 'Secret Alien (Humans vs Aliens)' }, { value: 'vampire', label: 'Secret Vampire (Villagers vs Vampires)' },
    { value: 'krampus', label: 'Secret Krampus (Elves vs Goblins)' }, { value: 'zombie', label: 'Secret Zombie (Survivors vs Zombies)' },
    { value: 'west', label: 'Secret Outlaw (Lawmen vs Outlaws)' }, { value: 'dragon', label: 'Secret Dragon (Knights vs Cultists)', hidden: true },
    { value: 'heroes', label: 'Secret Supervillain (Heroes vs Villains)' },
    { value: 'pets', label: 'Secret Fat Cat (Dogs vs Cats)' }, { value: 'ninja', label: 'Secret Ninja (Samurai vs Ninjas)' },
    { value: 'robots', label: 'Secret Robot (Hackers vs Robots)' },
    { value: 'egypt', label: 'Secret Mummy (Explorers vs Mummies)' },
    { value: 'rome', label: 'Secret Tyrant (Senators vs Plotters)', hidden: true },
    { value: 'witch', label: 'Secret Witch (Wizards vs Witches)', hidden: true },
    { value: 'vikings', label: 'Secret Packer (Vikings vs Packers)' }
  ], help: 'Same rules. Each one has its own names, look and sounds.' },
  { key: 'showVotes', label: 'Show who voted how', short: 'Show votes', type: 'toggle', default: true,
    help: 'Standard. Off: the TV only shows the totals.' },
  { key: 'dictatorKnows', label: THEME.Leader + ' knows the ' + THEME.fascist.team, short: THEME.leaderName + ' knows team', type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto (5-6 players only, standard)' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' }
  ] },
  { key: 'powers', label: 'Executive powers', short: 'Powers', type: 'select', default: 'standard', options: [
    { value: 'standard', label: 'Standard (by player count)' }, { value: 'fewer', label: 'Fewer powers' },
    { value: 'more', label: 'More powers' }, { value: 'none', label: 'No powers (pure politics)' }
  ], help: 'Powers unlock on the ' + THEME.fascist.member + ' track.' },
  { key: 'fascistCards', label: THEME.fascist.member + ' policies in the deck', short: THEME.fascist.member + ' cards', type: 'select', default: 11, options: [
    { value: 11, label: '11 (standard)' }, { value: 9, label: '9 (easier for ' + THEME.liberal.team + ')' },
    { value: 10, label: '10' }, { value: 12, label: '12 (harder for ' + THEME.liberal.team + ')' }
  ] },
  { key: 'liberalCards', label: THEME.liberal.member + ' policies in the deck', short: THEME.liberal.member + ' cards', type: 'select', default: 6, options: [
    { value: 6, label: '6 (standard)' }, { value: 5, label: '5' }, { value: 7, label: '7' }, { value: 8, label: '8' }
  ] },
  { key: 'dictatorZone', label: THEME.Leader + ' wins as ' + THEME.chancellor + ' after', short: THEME.leaderName + ' zone', type: 'select', default: 3, options: [
    { value: 3, label: '3 ' + THEME.fascist.member + ' policies (standard)' }, { value: 2, label: '2 policies' },
    { value: 4, label: '4 policies' }
  ] },
  { key: 'veto', label: 'Veto power after 5 ' + THEME.fascist.member + ' policies', short: 'Veto', type: 'toggle', default: true },
  { key: 'night', label: 'Night phase', short: 'Night', type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto (on in TV mode, off with phones only)' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }
  ], help: 'Like the board game: after the roles, everyone closes their eyes and the ' + THEME.fascist.team + ' open theirs to see their team on their phone. Off: the ' + THEME.fascist.team + ' see their team right away.' },
  { key: 'nightTimer', label: 'Night phase length', short: 'Night timer', type: 'select', default: 30, options: [
    { value: 15, label: '15 seconds' }, { value: 10, label: '10 seconds' }, { value: 30, label: '30 seconds (standard)' }, { value: 0, label: 'No timer (the host wakes everyone)' }
  ], help: 'The host or TV can always wake everyone early.' },
  { key: 'discussTimer', label: 'Discussion before each vote', short: 'Discussion', type: 'select', default: 0, options: [
    { value: 0, label: 'Off (vote right away)' }, { value: 60, label: '1 minute' }, { value: 120, label: '2 minutes' }
  ] },
  { key: 'revealDead', label: 'Reveal party when executed', short: 'Reveal executed', type: 'toggle', default: false,
    help: 'Off is standard: the table only learns they were not ' + THEME.leader + '.' }
];

// Roles by player count: [liberals, fascists] (+ 1 Dictator).
const ROLE_COUNTS = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] };
// The 5 slots on the Fascist track that can hold a power. Slot 6 wins the game.
const POWER_TRACKS = {
  standard: {
    small: [null, null, 'peek', 'execute', 'execute'],
    medium: [null, 'investigate', 'special', 'execute', 'execute'],
    large: ['investigate', 'investigate', 'special', 'execute', 'execute']
  },
  fewer: {
    small: [null, null, 'peek', 'execute', null],
    medium: [null, null, 'peek', 'execute', null],
    large: [null, 'investigate', 'special', 'execute', null]
  },
  more: {
    small: ['investigate', 'peek', 'special', 'execute', 'execute'],
    medium: ['investigate', 'investigate', 'special', 'execute', 'execute'],
    large: ['investigate', 'investigate', 'special', 'execute', 'execute']
  },
  none: { small: [null, null, null, null, null], medium: [null, null, null, null, null], large: [null, null, null, null, null] }
};
const LIB_GOAL = 5;
const FAS_GOAL = 6;
const PAUSE_MS = { vote: 3200, enact: 4200, execute: 4200, veto: 3500 };

function sizeOf(n) { return n <= 6 ? 'small' : n <= 8 ? 'medium' : 'large'; }
function powerTrack(n, preset) { return (POWER_TRACKS[preset] || POWER_TRACKS.standard)[sizeOf(n)].slice(); }
const partyOf = (role) => (role === 'liberal' ? 'liberal' : 'fascist');
const nameOf = (state, pid) => state.names[pid] || 'Someone';

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const s = ctx.settings;
  const players = ctx.players.slice();
  const n = players.length;
  if (n < meta.min) ctx.fail(meta.name + ' needs at least ' + meta.min + ' players.');
  if (n > meta.max) ctx.fail(meta.name + ' is for ' + meta.min + ' to ' + meta.max + ' players. ' + (n - meta.max) + ' will need to watch this one.');
  const [libs, fas] = ROLE_COUNTS[n];
  const pile = shuffle([].concat(Array(libs).fill('liberal'), Array(fas).fill('fascist'), ['dictator']));
  const state = {
    theme: THEMES[s.theme] ? s.theme : 'hitler',
    phase: 'roles',            // roles -> nominate -> (discuss) -> vote -> pause -> legPres -> legChan -> (veto) -> pause -> (power) -> nominate ... -> over
    dealId: randomUUID(), // A restart can deal new cards while still in the roles phase.
    step: 1,                   // bumps on every phase change (the client uses it to replay animations once)
    n,
    seats: players.map((p) => p.id),
    names: {}, colors: {},
    roles: {}, alive: {}, ready: {},
    deck: [], discard: [],
    totalCards: 0,
    lib: 0, fas: 0, tracker: 0,
    track: powerTrack(n, s.powers),
    knows: s.dictatorKnows === 'always' ? true : s.dictatorKnows === 'never' ? false : n <= 6,
    zone: Number(s.dictatorZone) || 3,
    vetoOn: s.veto !== false,
    showVotes: s.showVotes !== false,
    revealDead: !!s.revealDead,
    discussSecs: Number(s.discussTimer) || 0,
    // Night phase: Fascists only see their team once everyone has "closed their eyes".
    nightOn: s.night === 'on' || s.night === true || ((s.night === 'auto' || s.night === undefined) && ctx.mode !== 'phones'),
    nightSecs: s.nightTimer === undefined ? 30 : Math.max(0, Number(s.nightTimer) || 0),
    nightDone: false, nightAt: 0,
    presIdx: Math.floor(Math.random() * n), // seat index of the regular rotation
    president: null, chancellor: null,       // chancellor = nominee until elected
    lastPres: null, lastChan: null,          // term limits (last elected government)
    votes: {}, lastVote: null,
    presHand: null, chanHand: null,
    vetoRefused: false,
    power: null,               // { type, target, result }
    peek: null,
    investigated: {},          // pid -> true (each player once)
    intel: {},                 // president pid -> [{ target, party }] (private notes)
    pause: null,               // { kind, id, ... } timed TV moment
    history: [],               // public record of each government
    log: [],
    winner: null, winReason: '', winHow: '',
    timerEnds: null
  };
  players.forEach((p, i) => {
    state.names[p.id] = p.name;
    state.colors[p.id] = p.color;
    state.roles[p.id] = pile[i];
    state.alive[p.id] = true;
  });
  const libCards = Number(s.liberalCards) || 6;
  const fasCards = Number(s.fascistCards) || 11;
  state.deck = shuffle([].concat(Array(libCards).fill('liberal'), Array(fasCards).fill('fascist')));
  state.totalCards = libCards + fasCards;
  state.log.push('Roles are dealt. Check your phone.');
  armAwayWatch(ctx);
  return state;
}

// ---------------------------------------------------------------- helpers
function setPhase(state, phase) { state.phase = phase; state.step += 1; }
function aliveIds(state) { return state.seats.filter((pid) => state.alive[pid]); }
function isSeated(state, pid) { return state.seats.includes(pid); }
function eligibleChancellors(state) {
  const alive = aliveIds(state);
  const out = alive.filter((pid) => {
    if (pid === state.president) return false;
    if (pid === state.lastChan) return false;
    if (pid === state.lastPres && alive.length > 5) return false;
    return true;
  });
  // Safety net: never leave a President with nobody to pick.
  return out.length ? out : alive.filter((pid) => pid !== state.president);
}
function termLimited(state, pid) {
  if (!state.alive[pid]) return false;
  if (pid === state.lastChan) return true;
  return pid === state.lastPres && aliveIds(state).length > 5;
}
function nextAliveIdx(state, idx) {
  for (let k = 1; k <= state.seats.length; k++) {
    const j = (idx + k) % state.seats.length;
    if (state.alive[state.seats[j]]) return j;
  }
  return idx;
}
function reshuffleIfNeeded(state) {
  if (state.deck.length >= 3) return false;
  state.deck = shuffle(state.deck.concat(state.discard));
  state.discard = [];
  state.log.push('The discard pile was shuffled back into the draw pile.');
  return true;
}
function clearRound(state) {
  state.chancellor = null;
  state.votes = {};
  state.presHand = null;
  state.chanHand = null;
  state.vetoRefused = false;
  state.power = null;
  state.peek = null;
  state.timerEnds = null;
}

function startPause(state, ctx, kind, data, then) {
  const id = state.step + 1;
  setPhase(state, 'pause');
  state.pause = Object.assign({ kind, id, then }, data || {});
  const ms = PAUSE_MS[kind] + (kind === 'vote' ? state.n * 180 : 0);
  state.timerEnds = null;
  ctx.setTimer('pause', ms, (st, c) => { if (st.phase === 'pause' && st.pause && st.pause.id === id) endPause(st, c); });
}
function endPause(state, ctx) {
  const p = state.pause;
  if (!p) return;
  ctx.clearTimer('pause');
  state.pause = null;
  state.lastPause = { kind: p.kind, policy: p.policy || null };
  if (p.then === 'win') { finish(state, ctx, p.winner, p.reason, p.how); return; }
  if (state.phase === 'over') return;
  if (p.then === 'afterVote') {
    // Someone in the new government left during the reveal: the round is void.
    if (state.lastVote.passed && (!state.alive[state.lastVote.president] || !state.alive[state.lastVote.chancellor])) { nextRound(state, ctx); return; }
    afterVote(state, ctx);
  } else if (p.then === 'afterEnact') afterEnact(state, ctx, p.policy, p.chaos);
  else if (p.then === 'afterVeto') failElection(state, ctx);
  else nextRound(state, ctx);
}

// Everyone has seen their role: the night (eyes closed, Fascists see each other), or straight to round 1.
function afterRoles(state, ctx) {
  if (state.nightOn && !state.nightDone) startNight(state, ctx);
  else startRounds(state, ctx);
}
function startNight(state, ctx) {
  setPhase(state, 'night');
  state.nightAt = Date.now();
  state.timerEnds = state.nightSecs > 0 ? state.nightAt + state.nightSecs * 1000 : null;
  state.log.push('Night falls. Everyone closes their eyes.');
  if (state.nightSecs > 0) {
    const step = state.step;
    ctx.setTimer('night', state.nightSecs * 1000, (st, c) => { if (st.phase === 'night' && st.step === step) endNight(st, c); });
  }
}
function endNight(state, ctx) {
  if (state.phase !== 'night') return;
  ctx.clearTimer('night');
  state.nightDone = true;
  state.timerEnds = null;
  state.log.push('Morning. Everyone opens their eyes.');
  startRounds(state, ctx);
}

function startRounds(state, ctx) {
  state.nightDone = true;
  state.president = state.seats[state.presIdx];
  if (!state.alive[state.president]) { state.presIdx = nextAliveIdx(state, state.presIdx); state.president = state.seats[state.presIdx]; }
  clearRound(state);
  setPhase(state, 'nominate');
  state.log.push(nameOf(state, state.president) + ' is the first ' + TT(state).president + '.');
}
function nextRound(state, ctx, specialPid) {
  clearRound(state);
  if (specialPid) {
    state.president = specialPid; // the rotation anchor (presIdx) stays on the caller
  } else {
    state.presIdx = nextAliveIdx(state, state.presIdx);
    state.president = state.seats[state.presIdx];
  }
  setPhase(state, 'nominate');
}

function openVote(state, ctx) {
  state.votes = {};
  state.timerEnds = null;
  ctx.clearTimer('discuss');
  setPhase(state, 'vote');
}
function allVoted(state) { return aliveIds(state).every((pid) => state.votes[pid] !== undefined); }
function resolveVote(state, ctx) {
  const alive = aliveIds(state);
  const ja = alive.filter((pid) => state.votes[pid] === true).length;
  const nein = alive.length - ja;
  const passed = ja > alive.length / 2;
  state.lastVote = {
    president: state.president, chancellor: state.chancellor, ja, nein, passed,
    votes: alive.map((pid) => ({ id: pid, ja: state.votes[pid] === true }))
  };
  state.history.push({ president: state.president, chancellor: state.chancellor, ja, nein, passed, policy: null, veto: false });
  state.log.push((passed ? 'Elected: ' : 'Rejected: ') + nameOf(state, state.president) + ' and ' + nameOf(state, state.chancellor) + ' (' + ja + '-' + nein + ').');
  startPause(state, ctx, 'vote', { passed, ja, nein }, 'afterVote');
}
function afterVote(state, ctx) {
  const v = state.lastVote;
  if (v.passed) {
    // the tracker resets only when a policy is enacted, so a veto still moves it forward
    state.lastPres = v.president;
    state.lastChan = v.chancellor;
    if (state.fas >= state.zone && state.roles[v.chancellor] === 'dictator') {
      finish(state, ctx, 'fascist', TT(state).Leader + ' (' + nameOf(state, v.chancellor) + ') was elected ' + TT(state).chancellor + '.', 'elected');
      return;
    }
    reshuffleIfNeeded(state);
    state.presHand = state.deck.splice(0, 3);
    setPhase(state, 'legPres');
    return;
  }
  failElection(state, ctx);
}
// The election tracker moves. On the third failure the top policy is enacted with no power.
function failElection(state, ctx) {
  state.tracker += 1;
  if (state.tracker >= 3) {
    reshuffleIfNeeded(state);
    const card = state.deck.shift();
    state.tracker = 0;
    state.lastPres = null;
    state.lastChan = null;
    const t = TT(state);
    state.log.push(plainTheme(t) ? 'Three failed governments. The country is in chaos: the top policy is enacted.'
      : 'Three failed votes. ' + t.copy.chaos + '! The top ' + cardWord(t) + ' is enacted.');
    state.history.push({ chaos: true, policy: card });
    enactPolicy(state, ctx, card, true);
    return;
  }
  nextRound(state, ctx);
}
function enactPolicy(state, ctx, card, chaos) {
  state.tracker = 0;
  if (card === 'liberal') state.lib += 1; else state.fas += 1;
  reshuffleIfNeeded(state);
  state.presHand = null;
  state.chanHand = null;
  state.log.push((card === 'liberal' ? TT(state).liberal.policy : TT(state).fascist.policy) + ' enacted' + (chaos ? ' by ' + TT(state).copy.chaos.toLowerCase() + '.' : '.'));
  startPause(state, ctx, 'enact', { policy: card, chaos: !!chaos }, 'afterEnact');
}
function afterEnact(state, ctx, card, chaos) {
  if (state.lib >= LIB_GOAL) { finish(state, ctx, 'liberal', 'Five ' + TT(state).liberal.policies + ' were enacted.', 'policies'); return; }
  if (state.fas >= FAS_GOAL) { finish(state, ctx, 'fascist', 'Six ' + TT(state).fascist.policies + ' were enacted.', 'policies'); return; }
  const power = !chaos && card === 'fascist' && state.alive[state.president] ? state.track[state.fas - 1] : null;
  if (power) { startPower(state, ctx, power); return; }
  nextRound(state, ctx);
}
function startPower(state, ctx, type) {
  state.power = { type, target: null, result: null };
  if (type === 'peek') { reshuffleIfNeeded(state); state.peek = state.deck.slice(0, 3); }
  setPhase(state, 'power');
  state.log.push(TT(state).president + ' ' + nameOf(state, state.president) + ' gets a power: ' + TT(state).powers[type].name + '.');
}
function powerTargets(state) {
  if (state.phase !== 'power' || !state.power || state.power.target) return [];
  const others = aliveIds(state).filter((pid) => pid !== state.president);
  if (state.power.type === 'investigate') {
    const fresh = others.filter((pid) => !state.investigated[pid]);
    return fresh.length ? fresh : others;
  }
  if (state.power.type === 'peek') return [];
  return others;
}
function finish(state, ctx, winner, reason, how) {
  ctx.clearTimer('pause');
  ctx.clearTimer('discuss');
  state.pause = null;
  state.winner = winner;
  state.winReason = reason;
  state.winHow = how || '';
  state.timerEnds = null;
  state.presHand = null;
  state.chanHand = null;
  setPhase(state, 'over');
  state.log.push((winner === 'liberal' ? TT(state).liberal.team : TT(state).fascist.team) + ' win! ' + reason);
  ctx.win(state.seats.filter((pid) => partyOf(state.roles[pid]) === winner));
}
// Kill a player (execution or leaving). Returns true if the game ended.
function killPlayer(state, ctx, pid) {
  state.alive[pid] = false;
  delete state.votes[pid];
  if (state.roles[pid] === 'dictator') return true;
  return false;
}

// Return any cards in hand to the top of the draw pile (when a round is aborted).
function returnHands(state) {
  const back = [].concat(state.chanHand || [], state.presHand || []);
  if (back.length) state.deck = back.concat(state.deck);
  state.presHand = null;
  state.chanHand = null;
}

// ---------------------------------------------------------------- actions
const actions = {
  ready(state, actor, msg, ctx) {
    if (state.phase !== 'roles' || !isSeated(state, actor.id)) return;
    state.ready[actor.id] = true;
    if (aliveIds(state).every((pid) => state.ready[pid])) afterRoles(state, ctx);
  },
  // TV or host: end the night ("everyone open your eyes").
  wake(state, actor, msg, ctx) {
    if (state.phase !== 'night' || !actor.isController) return;
    endNight(state, ctx);
  },
  nominate(state, actor, { target }, ctx) {
    if (state.phase !== 'nominate' || actor.id !== state.president) return;
    if (!eligibleChancellors(state).includes(target)) ctx.fail('That player can not be ' + TT(state).chancellor + ' this round.');
    state.chancellor = target;
    state.log.push(nameOf(state, state.president) + ' nominated ' + nameOf(state, target) + ' for ' + TT(state).chancellor + '.');
    if (state.discussSecs > 0) {
      setPhase(state, 'discuss');
      state.timerEnds = Date.now() + state.discussSecs * 1000;
      const step = state.step;
      ctx.setTimer('discuss', state.discussSecs * 1000, (st, c) => { if (st.phase === 'discuss' && st.step === step) openVote(st, c); });
    } else {
      openVote(state, ctx);
    }
  },
  startVote(state, actor, msg, ctx) {
    if (state.phase !== 'discuss' || (actor.id !== state.president && !actor.isController)) return;
    openVote(state, ctx);
  },
  vote(state, actor, { ja }, ctx) {
    if (state.phase !== 'vote' || !isSeated(state, actor.id)) return;
    if (!state.alive[actor.id]) ctx.fail('You are out of the game and can not vote.');
    state.votes[actor.id] = ja === true || ja === 1 || ja === 'true' || ja === 'ja';
    if (allVoted(state)) resolveVote(state, ctx);
  },
  discard(state, actor, { index }, ctx) {
    if (state.phase !== 'legPres' || actor.id !== state.president || !state.presHand) return;
    const i = Number(index);
    if (!(i >= 0 && i < state.presHand.length)) ctx.fail('Pick a policy to discard.');
    state.discard.push(state.presHand.splice(i, 1)[0]);
    state.chanHand = state.presHand;
    state.presHand = null;
    state.vetoRefused = false;
    setPhase(state, 'legChan');
  },
  enact(state, actor, { index }, ctx) {
    if (state.phase !== 'legChan' || actor.id !== state.chancellor || !state.chanHand) return;
    const i = Number(index);
    if (!(i >= 0 && i < state.chanHand.length)) ctx.fail('Pick a policy to enact.');
    const card = state.chanHand.splice(i, 1)[0];
    state.discard.push(...state.chanHand);
    state.chanHand = null;
    const h = state.history[state.history.length - 1];
    if (h) h.policy = card;
    enactPolicy(state, ctx, card, false);
  },
  proposeVeto(state, actor, msg, ctx) {
    if (state.phase !== 'legChan' || actor.id !== state.chancellor) return;
    if (!state.vetoOn || state.fas < 5) ctx.fail('Veto is not unlocked yet.');
    if (state.vetoRefused) ctx.fail('The ' + TT(state).president + ' already refused the veto.');
    state.log.push(TT(state).chancellor + ' ' + nameOf(state, state.chancellor) + ' proposed a veto.');
    setPhase(state, 'veto');
  },
  vetoReply(state, actor, { accept }, ctx) {
    if (state.phase !== 'veto' || actor.id !== state.president) return;
    const yes = accept === true || accept === 1 || accept === 'true' || accept === 'yes';
    if (!yes) {
      state.vetoRefused = true;
      state.log.push(TT(state).president + ' ' + nameOf(state, state.president) + ' refused the veto.');
      setPhase(state, 'legChan');
      return;
    }
    state.discard.push(...state.chanHand);
    state.chanHand = null;
    const h = state.history[state.history.length - 1];
    if (h) h.veto = true;
    state.log.push('Veto! Both ' + cardWord(TT(state), true) + ' were discarded.');
    reshuffleIfNeeded(state);
    startPause(state, ctx, 'veto', {}, 'afterVeto');
  },
  investigate(state, actor, { target }, ctx) { usePower(state, actor, target, 'investigate', ctx); },
  special(state, actor, { target }, ctx) { usePower(state, actor, target, 'special', ctx); },
  execute(state, actor, { target }, ctx) { usePower(state, actor, target, 'execute', ctx); },
  powerDone(state, actor, msg, ctx) {
    if (state.phase !== 'power' || actor.id !== state.president || !state.power) return;
    const p = state.power;
    if (p.type === 'investigate' && !p.target) ctx.fail('Pick someone to investigate first.');
    if (p.type !== 'investigate' && p.type !== 'peek') return;
    nextRound(state, ctx);
  },
  // TV / host: skip a timed moment.
  advance(state, actor, msg, ctx) {
    if (!actor.isController || state.phase !== 'pause') return;
    endPause(state, ctx);
  },
  // TV / host: unstick a step when someone wandered off.
  forceSkip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    const pres = nameOf(state, state.president);
    switch (state.phase) {
      case 'roles': afterRoles(state, ctx); break;
      case 'night': endNight(state, ctx); break;
      case 'nominate':
        state.log.push(pres + ' was skipped as ' + TT(state).president + '.');
        nextRound(state, ctx);
        break;
      case 'discuss': openVote(state, ctx); break;
      case 'vote':
        aliveIds(state).forEach((pid) => { if (state.votes[pid] === undefined) state.votes[pid] = false; });
        state.log.push('Missing votes were counted as ' + TT(state).nein);
        resolveVote(state, ctx);
        break;
      // Never play a card for someone: a random policy could decide the game. The government is skipped
      // instead: the cards go back on the deck and it counts as a failed government (the tracker moves).
      case 'legPres':
      case 'legChan': {
        const who = nameOf(state, state.phase === 'legPres' ? state.president : state.chancellor);
        returnHands(state);
        state.log.push(who + ' was skipped, so this government did not pass a ' + cardWord(TT(state)) + '.');
        failElection(state, ctx);
        break;
      }
      case 'veto': actions.vetoReply(state, { id: state.president }, { accept: false }, ctx); break;
      case 'power': {
        // never act at random: a random Execution could hit the Leader and end the game
        const p = state.power;
        if (!p.target && p.type !== 'peek') state.log.push(pres + "'s power was skipped.");
        nextRound(state, ctx);
        break;
      }
      case 'pause': endPause(state, ctx); break;
      default: break;
    }
  }
};

function usePower(state, actor, target, type, ctx) {
  if (state.phase !== 'power' || !state.power || state.power.type !== type || actor.id !== state.president) return;
  if (state.power.target) return;
  if (!powerTargets(state).includes(target)) ctx.fail('Pick another player.');
  const pres = nameOf(state, state.president);
  state.power.target = target;
  if (type === 'investigate') {
    state.investigated[target] = true;
    const party = partyOf(state.roles[target]);
    state.power.result = party;
    (state.intel[state.president] = state.intel[state.president] || []).push({ target, party });
    state.log.push(pres + (plainTheme(TT(state)) ? ' investigated ' : ' checked ') + nameOf(state, target) + '.');
    state.step += 1;
    return;
  }
  if (type === 'special') {
    state.log.push(pres + ' chose ' + nameOf(state, target) + ' as the next ' + TT(state).president + '.');
    nextRound(state, ctx, target);
    return;
  }
  if (type === 'execute') {
    const wasLeader = killPlayer(state, ctx, target);
    state.log.push(pres + ' ' + TT(state).copy.executed + ' ' + nameOf(state, target) + '.');
    if (wasLeader) {
      startPause(state, ctx, 'execute', { target, leader: true, winner: 'liberal', reason: TT(state).Leader + ' (' + nameOf(state, target) + ') was ' + TT(state).copy.executed + '.', how: 'executed' }, 'win');
    } else {
      startPause(state, ctx, 'execute', { target, leader: false, party: state.revealDead ? partyOf(state.roles[target]) : null }, 'next');
    }
  }
}

// ---------------------------------------------------------------- test bots
// One move per call, or null. Bots only act on what their seat could know (role, teammates,
// their own investigations, the public record), plus a dash of chance so games differ.
const chance = (p) => Math.random() < p;
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
// Who this bot knows is on the bad team: Fascists know all; the Dictator only when the rule says so.
function botSeesTeams(state, me) {
  const r = state.roles[me];
  return r === 'fascist' || (r === 'dictator' && state.knows);
}
function botIsBad(state, me, pid) { return botSeesTeams(state, me) && state.roles[pid] !== 'liberal'; }
// Suspicion from the public record and private intel: higher = more likely bad.
function botSuspicion(state, me) {
  const s = {};
  state.seats.forEach((pid) => { s[pid] = 0; });
  state.history.forEach((h) => {
    if (h.chaos || !h.passed || !h.policy || h.veto) return;
    const d = h.policy === 'fascist' ? 1 : -0.6;
    s[h.president] += d;
    s[h.chancellor] += d * 1.3;
  });
  (state.intel[me] || []).forEach((x) => { s[x.target] += x.party === 'fascist' ? 20 : -20; });
  s[me] = -100;
  return s;
}
// Lowest (trust) or highest (suspect) suspicion among ids, ties broken at random.
function botRank(state, me, ids, most, sure) {
  if (!ids.length) return null;
  const s = botSuspicion(state, me);
  const shuffled = shuffle(ids.slice());
  shuffled.sort((a, b) => (most ? s[b] - s[a] : s[a] - s[b]));
  return sure || chance(0.8) ? shuffled[0] : anyOf(shuffled);
}
// A bad bot's pick: a teammate (the Leader first when that wins), else anyone.
function botPickBad(state, me, ids, preferLeader) {
  const mates = ids.filter((pid) => botIsBad(state, me, pid));
  const leader = mates.find((pid) => state.roles[pid] === 'dictator');
  if (preferLeader && leader) return leader;
  if (mates.length && chance(0.6)) return anyOf(mates);
  return anyOf(ids);
}
function bot(state, me, ctx) {
  if (!isSeated(state, me) || !state.alive[me] || state.phase === 'over' || state.phase === 'pause') return null;
  const role = state.roles[me];
  const party = partyOf(role);
  const bad = party === 'fascist';
  const sees = botSeesTeams(state, me);
  switch (state.phase) {
    case 'roles':
      return state.ready[me] ? null : { type: 'ready' };
    case 'night':
      // The host bot wakes everyone after a short look (the night timer also ends it).
      return ctx && ctx.actor && ctx.actor.isController && (!state.nightSecs || Date.now() - state.nightAt > 4000) ? { type: 'wake' } : null;
    case 'nominate': {
      if (me !== state.president) return null;
      const ids = eligibleChancellors(state);
      let target;
      if (bad && sees) target = botPickBad(state, me, ids, state.fas >= state.zone);
      else if (bad) target = anyOf(ids); // a Dictator who knows nobody acts like a Liberal
      else target = botRank(state, me, ids, false, state.fas >= state.zone);
      return { type: 'nominate', target };
    }
    case 'discuss':
      return me === state.president ? { type: 'startVote' } : null;
    case 'vote': {
      if (state.votes[me] !== undefined) return null;
      const P = state.president, C = state.chancellor;
      if (me === P || me === C) return { type: 'vote', ja: true };
      if (sees) {
        // Leader as Chancellor in the danger zone wins the game: always Ja.
        if (state.fas >= state.zone && state.roles[C] === 'dictator') return { type: 'vote', ja: true };
        const friendly = botIsBad(state, me, P) || botIsBad(state, me, C);
        return { type: 'vote', ja: friendly ? chance(0.9) : chance(state.tracker >= 2 ? 0.6 : 0.4) };
      }
      const s = botSuspicion(state, me);
      if (s[P] >= 10 || s[C] >= 10) return { type: 'vote', ja: false };
      let p = 0.75 - 0.15 * Math.max(0, s[P]) - 0.2 * Math.max(0, s[C]);
      // Careful once the Leader can win by election: only trust a proven Chancellor.
      const zone = !bad && state.fas >= state.zone;
      if (zone) p = s[C] < 0 ? Math.min(p, 0.6) : 0.07;
      if (state.tracker >= 2 && !(zone && s[C] >= 0)) p += 0.2;
      if (role === 'dictator') p = Math.max(p, 0.6);
      return { type: 'vote', ja: chance(Math.max(0.1, Math.min(0.95, p))) };
    }
    case 'legPres': {
      if (me !== state.president || !state.presHand) return null;
      const hand = state.presHand;
      // Liberals bin a Fascist card; Fascists bin a Liberal one (a hidden Dictator sometimes plays nice).
      const bin = bad && !(role === 'dictator' && state.fas < state.zone && chance(0.4)) ? 'liberal' : 'fascist';
      let i = hand.indexOf(bin);
      if (i < 0) i = Math.floor(Math.random() * hand.length);
      return { type: 'discard', index: i };
    }
    case 'legChan': {
      if (me !== state.chancellor || !state.chanHand) return null;
      const hand = state.chanHand;
      const canVeto = state.vetoOn && state.fas >= 5 && !state.vetoRefused;
      if (canVeto && hand.every((c) => c !== party) && chance(bad ? 0.5 : 0.85)) return { type: 'proposeVeto' };
      let i = hand.indexOf(party);
      if (bad && role === 'dictator' && state.fas < state.zone && chance(0.3)) i = hand.indexOf('liberal');
      if (i < 0) i = 0;
      return { type: 'enact', index: i };
    }
    case 'veto': {
      if (me !== state.president || !state.chanHand) return null;
      return { type: 'vetoReply', accept: state.chanHand.every((c) => c !== party) };
    }
    case 'power': {
      if (me !== state.president || !state.power) return null;
      const pw = state.power;
      if (pw.type === 'peek') return { type: 'powerDone' };
      if (pw.type === 'investigate' && pw.target) return { type: 'powerDone' };
      const ids = powerTargets(state);
      if (!ids.length) return null;
      if (pw.type === 'investigate') return { type: 'investigate', target: sees ? anyOf(ids) : botRank(state, me, ids, true) };
      if (pw.type === 'special') return { type: 'special', target: sees ? botPickBad(state, me, ids, false) : botRank(state, me, ids, false) };
      if (pw.type === 'execute') {
        if (sees) {
          const good = ids.filter((pid) => !botIsBad(state, me, pid));
          return { type: 'execute', target: anyOf(good.length ? good : ids) };
        }
        return { type: 'execute', target: botRank(state, me, ids, true) };
      }
      return null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- joins and leaves
function playerJoined(state, p) {
  // Joined mid-game: they watch. Keep the name for display.
  state.names[p.id] = p.name;
  state.colors[p.id] = p.color;
}

// Leaving mid-game counts as being executed.
// A phone that dies (battery, lock screen) freezes the step that waits on it. On the real server a watch
// looks every 15 s; once the player the game waits on has been gone for 45 s, steps that decide nothing
// move on the same way the host's Skip would (roles, a nomination, a power, a veto). Votes and the two
// policy picks are never made for an away player: the game waits, and the host can skip from the ⋯ menu. Tests' fake rooms have no
// connection info, so the watch only runs on the real server. It stops when no person is connected.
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
  } else if ((ph === 'nominate' || ph === 'veto' || ph === 'power') && gone(state.president)) {
    note(state.president); actions.forceSkip(state, { isController: true }, {}, ctx);
  }
  armAwayWatch(ctx);
}
function playerLeft(state, pid, ctx) {
  if (!isSeated(state, pid) || state.phase === 'over' || !state.alive[pid]) return;
  const leader = killPlayer(state, ctx, pid);
  state.log.push(nameOf(state, pid) + ' left the game and is out.');
  if (leader) {
    finish(state, ctx, 'liberal', TT(state).Leader + ' (' + nameOf(state, pid) + ') left the game.', 'left');
    return;
  }
  const ph = state.phase;
  if (ph === 'roles') { if (aliveIds(state).every((x) => state.ready[x])) afterRoles(state, ctx); return; }
  if (ph === 'night') return;
  if (ph === 'pause') {
    // A paused moment can name the leaver; the round logic below will catch up after the pause.
    return;
  }
  const isPres = pid === state.president;
  const isChan = pid === state.chancellor;
  if (isPres) {
    returnHands(state);
    ctx.clearTimer('discuss');
    nextRound(state, ctx);
    return;
  }
  if (isChan) {
    if (ph === 'discuss' || ph === 'vote') {
      ctx.clearTimer('discuss');
      clearRound(state);
      setPhase(state, 'nominate');
      return;
    }
    if (ph === 'legPres' || ph === 'legChan' || ph === 'veto') {
      // The Chancellor is gone before (or during) their turn with the laws:
      // the round is void instead of waiting on a dead player.
      returnHands(state);
      nextRound(state, ctx);
      return;
    }
  }
  if (ph === 'vote' && allVoted(state)) resolveVote(state, ctx);
  if (ph === 'power' && state.power && !state.power.target && state.power.type !== 'peek' && !powerTargets(state).length) nextRound(state, ctx);
}

// ---------------------------------------------------------------- views
// Game-over stats, computed only from what the game already keeps: the
// policy tracks, the government history (president, chancellor, passed,
// veto, chaos) and how the game was won.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const t = TT(state);
  const govs = state.history.filter((h) => !h.chaos);
  const elected = govs.filter((h) => h.passed).length;
  const failed = govs.filter((h) => !h.passed).length;
  const chaos = state.history.filter((h) => h.chaos).length;
  const vetoes = govs.filter((h) => h.veto).length;
  const presCount = {};
  govs.forEach((h) => { if (h.president) presCount[h.president] = (presCount[h.president] || 0) + 1; });
  const mostPres = maxBy(Object.keys(presCount), (pid) => presCount[pid]);
  const stats = [];
  // The base game keeps its own words. Themes use their card word ("Rules passed", "Zoomies rules").
  const plain = plainTheme(t);
  const cards = cardWord(t, true);
  const Cards = cards.charAt(0).toUpperCase() + cards.slice(1);
  stats.push({ label: Cards + ' passed', value: state.lib + ' ' + t.liberal.policies + ' · ' + state.fas + ' ' + t.fascist.policies });
  if (elected) stats.push({ label: plain ? 'Governments elected' : 'Votes passed', value: String(elected) });
  if (failed) stats.push({ label: plain ? 'Failed elections' : 'Votes failed', value: String(failed) });
  if (chaos) stats.push({ label: plain ? 'Chaos policies' : t.copy.chaos + ' ' + cards, value: String(chaos) });
  if (vetoes) stats.push({ label: 'Vetoes', value: String(vetoes) });
  if (mostPres && presCount[mostPres] > 1) stats.push({ label: 'Most turns as ' + t.president, value: name(mostPres) + ' · ' + presCount[mostPres] });
  const dictator = state.seats.find((pid) => state.roles[pid] === 'dictator');
  let bestMoment = null;
  if (state.winHow === 'elected') bestMoment = name(dictator) + ' was elected ' + t.chancellor + ' and was ' + t.leader + ' all along.';
  else if (state.winHow === 'executed') bestMoment = 'The table ' + t.copy.executed + ' ' + t.leader + ' (' + name(dictator) + ').';
  else if (mostPres && presCount[mostPres] > 1) bestMoment = name(mostPres) + ' ran the table as ' + t.president + ' ' + presCount[mostPres] + ' times.';
  else if (elected) bestMoment = plain ? elected + ' government' + (elected === 1 ? '' : 's') + ' formed, ' + failed + ' rejected.' : elected + ' vote' + (elected === 1 ? '' : 's') + ' passed, ' + failed + ' failed.';
  return { stats, bestMoment };
}

function view(state, viewer, ctx) {
  const over = state.phase === 'over';
  const seated = isSeated(state, viewer.id);
  const myRole = seated ? state.roles[viewer.id] : null;
  const conn = {};
  ctx.players.forEach((p) => { conn[p.id] = p.connected; });
  const inRoom = new Set(ctx.players.map((p) => p.id));
  const eligible = state.phase === 'nominate' ? eligibleChancellors(state) : [];
  const voteShown = state.phase === 'pause' && state.pause && state.pause.kind === 'vote';
  const revealVotes = voteShown && state.showVotes;
  // An investigation is the investigating President's secret: only they see the marker.
  const myInvestigated = new Set((state.intel[viewer.id] || []).map((x) => x.target));

  const seats = state.seats.map((pid, i) => {
    const s = {
      id: pid, seat: i + 1, name: state.names[pid], color: state.colors[pid],
      connected: inRoom.has(pid) ? !!conn[pid] : false, left: !inRoom.has(pid),
      alive: !!state.alive[pid],
      president: pid === state.president && !over,
      chancellor: pid === state.chancellor && !over,
      termLimited: !over && termLimited(state, pid),
      investigated: myInvestigated.has(pid),
      ready: state.phase === 'roles' ? !!state.ready[pid] : undefined,
      voted: state.phase === 'vote' ? state.votes[pid] !== undefined : undefined,
      vote: revealVotes ? (state.votes[pid] === undefined ? null : state.votes[pid]) : undefined,
      role: over ? state.roles[pid] : undefined,
      party: over ? partyOf(state.roles[pid]) : (!state.alive[pid] && state.revealDead ? partyOf(state.roles[pid]) : undefined)
    };
    return s;
  });

  const pause = state.pause ? Object.assign({}, state.pause) : null;
  if (pause) { delete pause.then; delete pause.reason; }
  const lastVote = state.lastVote ? {
    president: state.lastVote.president, chancellor: state.lastVote.chancellor,
    ja: state.lastVote.ja, nein: state.lastVote.nein, passed: state.lastVote.passed,
    votes: state.showVotes ? state.lastVote.votes : null
  } : null;

  const v = {
    theme: TT(state),
    themeId: TT(state).id,
    phase: state.phase,
    step: state.step,
    n: state.n,
    seats,
    lib: state.lib, fas: state.fas, libGoal: LIB_GOAL, fasGoal: FAS_GOAL,
    track: state.track,
    zone: state.zone,
    vetoOn: state.vetoOn,
    vetoUnlocked: state.vetoOn && state.fas >= 5,
    vetoRefused: state.vetoRefused,
    tracker: state.tracker,
    drawCount: state.deck.length,
    discardCount: state.discard.length,
    totalCards: state.totalCards,
    inHand: (state.presHand ? state.presHand.length : 0) + (state.chanHand ? state.chanHand.length : 0),
    president: state.president,
    chancellor: state.chancellor,
    lastPres: state.lastPres, lastChan: state.lastChan,
    eligible,
    votedCount: state.phase === 'vote' ? Object.keys(state.votes).length : 0,
    voterCount: aliveIds(state).length,
    readyCount: Object.keys(state.ready).filter((pid) => state.alive[pid]).length,
    lastVote,
    pause,
    lastPause: state.lastPause || null,
    power: state.power ? { type: state.power.type, target: state.power.target } : null,
    powerTargets: powerTargets(state),
    showVotes: state.showVotes,
    knowsRule: state.knows,
    nightOn: state.nightOn, nightSecs: state.nightSecs,
    // At game over the whole government history is replayed on the
    // game-over screen; during play only the last few are shown.
    history: state.phase === 'over' ? state.history : state.history.slice(-8),
    log: state.log.slice(-6),
    winner: state.winner, winReason: state.winReason, winHow: state.winHow,
    timerEnds: state.timerEnds,
    now: Date.now(),
    me: null
  };

  if (seated) {
    const me = {
      dealId: state.dealId,
      id: viewer.id,
      role: myRole,
      party: partyOf(myRole),
      alive: !!state.alive[viewer.id],
      ready: !!state.ready[viewer.id],
      isPres: viewer.id === state.president,
      isChan: viewer.id === state.chancellor,
      vote: state.phase === 'vote' && state.votes[viewer.id] !== undefined ? state.votes[viewer.id] : null,
      knows: [],
      hand: null,
      canVeto: false,
      peek: null,
      result: null,
      intel: (state.intel[viewer.id] || []).map((x) => ({ target: x.target, party: x.party }))
    };
    // Who this player knows: Fascists see their team and the Dictator; the Dictator sees the
    // Fascists only when the rule allows it; Liberals see nobody.
    // With the night phase on, nobody learns their team until the night starts.
    me.opensEyes = myRole === 'fascist' || (myRole === 'dictator' && state.knows);
    if (me.opensEyes && !(state.nightOn && state.phase === 'roles')) {
      me.knows = state.seats.filter((pid) => pid !== viewer.id && state.roles[pid] !== 'liberal')
        .map((pid) => ({ id: pid, role: state.roles[pid] }));
    }
    if (state.phase === 'legPres' && me.isPres && state.presHand) me.hand = state.presHand.slice();
    if (state.phase === 'legChan' && me.isChan && state.chanHand) {
      me.hand = state.chanHand.slice();
      me.canVeto = state.vetoOn && state.fas >= 5 && !state.vetoRefused;
    }
    if (state.phase === 'veto' && (me.isPres || me.isChan) && state.chanHand) me.hand = state.chanHand.slice();
    if (state.phase === 'power' && me.isPres && state.power) {
      if (state.power.type === 'peek') me.peek = state.peek ? state.peek.slice() : null;
      if (state.power.type === 'investigate' && state.power.target) me.result = { target: state.power.target, party: state.power.result };
    }
    v.me = me;
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

// The host can switch the theme mid-game (live setting): names, words and look follow at once.
function liveSetting(state, key, value) { if (key === 'theme' && THEMES[value]) state.theme = value; return state; }

module.exports = { meta, settings, setup, actions, view, bot, playerJoined, playerLeft, liveSetting, THEME };
