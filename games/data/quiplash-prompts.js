// Prompts for Quiplash. Short, open, easy to be funny about. "spicy" is adults-only flavored.
const classic = `
The worst thing to hear your pilot say over the speaker
A terrible name for a retirement home
The real reason dinosaurs went extinct
The worst thing to find in your burrito
A rejected flavor of Gatorade
What your dog is actually thinking when it stares at you
The worst possible theme for a wedding
A bad thing to yell during a moment of silence
The secret ingredient in grandma's famous cookies
A sign you're at a really cheap hotel
The worst superpower to get stuck with
A rejected name for a new state
What the Statue of Liberty is thinking about all day
The most useless thing to bring to a deserted island
A terrible slogan for a funeral home
The worst thing to say on a first date
A ride that got shut down at Disney World
The first thing aliens would complain about on Earth
A fortune cookie message that would ruin your day
The worst job to have on a pirate ship
What's really at the center of the Earth
A new Olympic sport nobody asked for
The worst thing to whisper to a stranger in an elevator
A terrible name for a boat
A bad name for a perfume
What cats would do if they had thumbs
A weird thing to collect
The worst reason to call 911
A rejected Crayola crayon color
A movie that would be better with more goats
The worst kind of person to be stuck next to on a flight
A bad thing to put on a resume
What babies are actually crying about
The worst way to start a eulogy
A terrible name for a band
A fact about yourself that would clear a room
The worst item to find in the office fridge
A rejected Hallmark card message
A new holiday that should exist
The most awkward thing to say to your boss
What the tooth fairy does with all those teeth
A bad thing to name your Wi-Fi network
The worst thing a magician could pull out of a hat
A rejected title for a Fast and Furious movie
A strange thing to bring to a job interview
The world's least popular ice cream flavor
A terrible thing to hear from your dentist
A new reality show that would be a guaranteed hit
What squirrels are really planning
The worst prize at a carnival
A terrible name for a dog
A text you never want to get from your mom
The worst thing to say right after "I do"
A rejected Pixar movie
The weirdest thing to do at a funeral
A bad thing to say when meeting the Queen
The real reason the Titanic sank
What your car would say if it could talk
A rejected cereal mascot
The worst thing about being a ghost
A tradition at the worst family reunion ever
A terrible thing to engrave on a trophy
A bad name for a hospital
The worst video game ever made
What Bigfoot does on his day off
A thing you should never microwave
The worst advice a life coach could give
A terrible first line for a novel
A new law that would make the world better
The worst thing to find written on a bathroom stall
What the Mona Lisa is smirking about
A bad thing to hear at the end of a magic show
A terrible name for a cruise ship
The worst thing to see on a restaurant menu
What happens to all the lost socks
A rejected sequel to Home Alone
The worst way to break up with someone
A weird thing to say to a cop who just pulled you over
A rejected name for a hurricane
The least intimidating war cry
A reason to cancel Christmas
The best thing to scream on a roller coaster
A bad thing to name a baby
A new feature nobody wants on their phone
The worst thing to step on barefoot
What ghosts do for fun
A hobby that should be illegal
A terrible thing to put in a time capsule
A rejected Tinder bio
The worst flavor of toothpaste
A sign your roommate is a vampire
The worst possible Uber driver
A rejected name for a sports team
What's actually inside a hot dog
The first thing you would do as president
A terrible thing to hear from a surgeon mid-surgery
A bad title for a self-help book
`;

const spicy = `
The worst thing to whisper during sex
A terrible name for a strip club
The real reason you got kicked out of the bar
What your search history says about you
A rejected flavor of condom
The worst thing to drunk text your ex
A terrible name for a cocktail
The worst thing to find in your partner's nightstand
What happens in Vegas that should definitely not stay in Vegas
A terrible pickup line that might actually work
The worst thing to say during a hangover
A bad name for a sex toy
The worst thing you could say at your own bachelor party
What your mom definitely did in college
A rejected Hooters menu item
A terrible thing to hear on a walk of shame
The worst safe word
What your friend's tattoo actually means
A terrible thing to put in a dating profile
The most embarrassing thing to get caught doing by your parents
A rejected name for a dating app
The worst thing to bring to an orgy
The real reason the frat got shut down
A bad thing to say when you meet your partner's parents
The worst wedding night surprise
A terrible theme for a bachelorette party
What the bartender is really thinking about you
The worst place to get a tattoo
A rejected Victoria's Secret product
A bad excuse for being late to work after a wild night
The worst possible hangover cure
A terrible thing to yell at a kid's soccer game
What your Uber driver heard last night
A rejected beer slogan
The weirdest thing someone has done in an IKEA bed
`;

const toList = (b) => b.split('\n').map((s) => s.trim()).filter(Boolean);
module.exports = { classic: toList(classic), spicy: toList(spicy) };
