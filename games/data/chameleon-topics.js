// Topic cards for Chameleon: 16 words each, shown as a 4 x 4 grid.
// pack: 'classic' (anyone can play) or 'pop' (movies, shows, games, heroes).
const T = (name, pack, words) => ({ name, pack, words: words.split(',').map((w) => w.trim()) });

module.exports = [
  T('Food', 'classic', 'Pizza, Burger, Sushi, Pasta, Tacos, Curry, Salad, Steak, Soup, Pancakes, Hot Dog, Fries, Ice Cream, Cake, Donut, Sandwich'),
  T('Animals', 'classic', 'Lion, Elephant, Giraffe, Penguin, Shark, Dolphin, Monkey, Kangaroo, Panda, Tiger, Zebra, Owl, Snake, Frog, Bear, Wolf'),
  T('Sports', 'classic', 'Soccer, Basketball, Baseball, Football, Tennis, Golf, Hockey, Boxing, Swimming, Skiing, Surfing, Cycling, Volleyball, Bowling, Wrestling, Rugby'),
  T('Jobs', 'classic', 'Doctor, Teacher, Chef, Pilot, Firefighter, Police Officer, Farmer, Lawyer, Dentist, Plumber, Artist, Scientist, Nurse, Mechanic, Astronaut, Actor'),
  T('Travel', 'classic', 'Paris, London, New York, Tokyo, Rome, Hawaii, Las Vegas, Egypt, Australia, Mexico, Dubai, Iceland, Brazil, Canada, India, Greece'),
  T('Instruments', 'classic', 'Guitar, Piano, Drums, Violin, Trumpet, Saxophone, Flute, Harp, Cello, Banjo, Ukulele, Accordion, Harmonica, Tuba, Xylophone, Bagpipes'),
  T('School', 'classic', 'Homework, Teacher, Recess, Lunch, Bus, Exam, Locker, Library, Gym, Science, Math, History, Art, Principal, Detention, Graduation'),
  T('Weather', 'classic', 'Rain, Snow, Sun, Wind, Fog, Hail, Thunder, Lightning, Tornado, Hurricane, Rainbow, Cloud, Sleet, Drought, Heatwave, Frost'),
  T('The Body', 'classic', 'Head, Hand, Foot, Knee, Elbow, Nose, Ear, Eye, Mouth, Heart, Brain, Shoulder, Toe, Finger, Neck, Back'),
  T('Transport', 'classic', 'Car, Bus, Train, Plane, Boat, Bicycle, Motorcycle, Helicopter, Taxi, Subway, Truck, Scooter, Rocket, Tractor, Skateboard, Hot Air Balloon'),
  T('Fairy Tales', 'classic', 'Cinderella, Snow White, Rapunzel, Pinocchio, Peter Pan, Goldilocks, Red Riding Hood, Hansel and Gretel, Jack and the Beanstalk, Sleeping Beauty, Three Little Pigs, Aladdin, Beauty and the Beast, Little Mermaid, Rumpelstiltskin, Frog Prince'),
  T('Kitchen', 'classic', 'Fridge, Oven, Microwave, Toaster, Kettle, Blender, Sink, Dishwasher, Spoon, Fork, Knife, Plate, Mug, Frying Pan, Cutting Board, Apron'),
  T('Desserts', 'classic', 'Cheesecake, Brownie, Cupcake, Pie, Cookie, Muffin, Tiramisu, Pudding, Waffle, Churros, Macaron, Eclair, Jelly, Sundae, Crumble, Fudge'),
  T('Drinks', 'classic', 'Coffee, Tea, Juice, Lemonade, Milk, Soda, Water, Smoothie, Milkshake, Hot Chocolate, Iced Tea, Coconut Water, Energy Drink, Kombucha, Root Beer, Slushie'),
  T('Hobbies', 'classic', 'Reading, Gaming, Painting, Fishing, Hiking, Cooking, Gardening, Knitting, Dancing, Singing, Camping, Photography, Yoga, Chess, Skateboarding, Baking'),
  T('Clothes', 'classic', 'Shirt, Pants, Dress, Skirt, Jacket, Hat, Socks, Shoes, Scarf, Gloves, Hoodie, Jeans, Shorts, Suit, Pajamas, Boots'),
  T('Space', 'classic', 'Sun, Moon, Mars, Saturn, Jupiter, Star, Comet, Asteroid, Galaxy, Black Hole, Rocket, Astronaut, Alien, UFO, Satellite, Telescope'),
  T('Spooky', 'classic', 'Ghost, Vampire, Zombie, Witch, Werewolf, Mummy, Skeleton, Pumpkin, Bat, Spider, Haunted House, Candy, Costume, Graveyard, Black Cat, Frankenstein'),
  T('Holidays', 'classic', 'Santa, Reindeer, Snowman, Presents, Christmas Tree, Elf, Stocking, Candy Cane, Sleigh, Mistletoe, Gingerbread, Carols, Tinsel, Wreath, Turkey, Fireplace'),
  T('Beach', 'classic', 'Sand, Waves, Sunscreen, Towel, Umbrella, Shells, Surfboard, Swimsuit, Crab, Seagull, Lifeguard, Sandcastle, Ice Cream, Flip Flops, Boat, Pier'),
  T('Landmarks', 'classic', 'Eiffel Tower, Big Ben, Statue of Liberty, Great Wall, Pyramids, Colosseum, Taj Mahal, Mount Rushmore, Stonehenge, Golden Gate Bridge, Leaning Tower, Sydney Opera House, Christ the Redeemer, Machu Picchu, Mount Everest, Niagara Falls'),
  T('Fruit', 'classic', 'Apple, Banana, Orange, Grape, Strawberry, Watermelon, Pineapple, Mango, Cherry, Peach, Pear, Lemon, Kiwi, Coconut, Blueberry, Plum'),
  T('Feelings', 'classic', 'Happy, Sad, Angry, Scared, Excited, Bored, Nervous, Proud, Jealous, Confused, Embarrassed, Surprised, Lonely, Calm, Tired, Grumpy'),
  T('Party', 'classic', 'Balloons, Cake, Music, Dancing, Presents, Games, Pizza, Candles, Confetti, Karaoke, Costumes, Invitations, DJ, Snacks, Fireworks, Pinata'),
  T('Board Games', 'classic', 'Monopoly, Chess, Scrabble, Clue, Checkers, Jenga, Uno, Risk, Sorry, Twister, Battleship, Connect Four, Catan, Pictionary, Trivial Pursuit, Operation'),
  T('Movies', 'pop', 'Titanic, Jaws, Frozen, Shrek, Avatar, Rocky, Grease, Toy Story, Star Wars, Jurassic Park, The Lion King, Home Alone, Ghostbusters, Finding Nemo, Harry Potter, Back to the Future'),
  T('Superheroes', 'pop', 'Superman, Batman, Spider-Man, Wonder Woman, Iron Man, Hulk, Thor, Black Panther, Captain America, The Flash, Aquaman, Wolverine, Deadpool, Black Widow, Green Lantern, Doctor Strange'),
  T('Video Games', 'pop', 'Mario, Minecraft, Fortnite, Pac-Man, Tetris, Zelda, Pokemon, Sonic, Call of Duty, Roblox, Among Us, Halo, Street Fighter, Animal Crossing, Grand Theft Auto, The Sims'),
  T('TV Shows', 'pop', 'Friends, The Office, Stranger Things, The Simpsons, Game of Thrones, Breaking Bad, SpongeBob, Seinfeld, Squid Game, The Mandalorian, Grey\'s Anatomy, Family Guy, The Crown, Wednesday, Bluey, Survivor')
];
