// Which skins count as which colour, for the colour lists and the loadouts. The
// skin data has no colour, so this is our own pick (the pages say so). A name
// that isn't in the catalog is caught by the tests.
export const COLORS = ['red', 'blue', 'green', 'yellow', 'black', 'white', 'purple', 'pink'];

// Knife finishes, on every knife that has them. A Doppler's colour depends on
// its phase, so it is left out.
export const KNIFE_FINISHES = {
  red: ['Slaughter', 'Crimson Web', 'Autotronic'],
  blue: ['Blue Steel', 'Bright Water'],
  green: ['Gamma Doppler', 'Boreal Forest', 'Forest DDPAT'],
  yellow: ['Lore', 'Tiger Tooth'],
  black: ['Night', 'Night Stripe'],
  white: ['Urban Masked'],
  purple: ['Ultraviolet'],
  pink: ['Fade'],
};

const list = (weapon, finishes) => finishes.split(', ').map((f) => `${weapon} | ${f}`);

export const GLOVE_COLORS = {
  red: [
    ...list('Driver Gloves', 'Crimson Weave, Rezan the Red'), ...list('Specialist Gloves', 'Crimson Kimono, Crimson Web'),
    ...list('Sport Gloves', 'Scarlet Shamagh, Slingshot'), ...list('Hand Wraps', 'Slaughter'), ...list('Moto Gloves', 'Blood Pressure'),
  ],
  blue: [
    ...list('Sport Gloves', 'Amphibious'), ...list('Moto Gloves', 'Polygon'),
    ...list('Hand Wraps', 'Cobalt Skulls'),
  ],
  green: [
    ...list('Sport Gloves', 'Hedge Maze'), ...list('Moto Gloves', 'Turtle'), ...list('Driver Gloves', 'Racing Green'), ...list('Specialist Gloves', 'Emerald Web, Forest DDPAT, Lime Polycam'),
    ...list('Broken Fang Gloves', 'Jade'), ...list('Hand Wraps', 'Arboreal'),
  ],
  yellow: [
    ...list('Sport Gloves', 'Omega'),
    ...list('Hand Wraps', 'CAUTION!'), ...list('Broken Fang Gloves', 'Yellow-banded'),
  ],
  black: [
    ...list('Sport Gloves', 'Nocts'), ...list('Specialist Gloves', 'Blackbook'),
  ],
  white: [...list('Driver Gloves', 'King Snake, Snow Leopard'), ...list('Hand Wraps', 'Duct Tape')],
  purple: [...list('Sport Gloves', "Pandora's Box, Violet Beadwork, Ultra Violent"), ...list('Driver Gloves', 'Imperial Plaid, Plum Quill')],
  pink: list('Sport Gloves', 'Vice'),
};

// Guns: what each colour can use in each slot of a loadout. A weapon with no skin
// of a colour is left out of that colour's loadouts.
export const GUN_COLORS = {
  red: {
    'AK-47': 'Redline, Bloodsport, Red Laminate, Orbit Mk01',
    'M4A4': 'Hellfire, Red DDPAT', 'M4A1-S': 'Cyrex, Blood Tiger, Chantico\'s Fire',
    'AWP': 'Redline, Wildfire', 'Desert Eagle': 'Code Red, Crimson Web', 'USP-S': 'Kill Confirmed', 'Glock-18': 'Candy Apple',
  },
  blue: {
    'AK-47': 'Blue Laminate, Frontside Misty',
    'M4A4': 'Poseidon', 'M4A1-S': 'Bright Water, Blue Phosphor',
    'AWP': 'Corticera, Gungnir', 'Desert Eagle': 'Cobalt Disruption, Blue Ply', 'USP-S': 'Royal Blue, Blueprint', 'Glock-18': 'Blue Fissure, Bunsen Burner',
  },
  green: {
    'AK-47': 'Green Laminate, Hydroponic, Jungle Spray, Wild Lotus',
    'M4A4': 'Jungle Tiger, Choppa', 'M4A1-S': 'Moss Quartz, Boreal Forest',
    'AWP': 'Atheris, Containment Breach', 'Desert Eagle': 'Emerald Jörmungandr', 'USP-S': 'Para Green, Forest Leaves, Overgrowth', 'Glock-18': 'Groundwater, Green Line, Gamma Doppler',
  },
  yellow: {
    'AK-47': 'Fuel Injector, Gold Arabesque',
    'M4A4': 'Buzz Kill', 'M4A1-S': 'Golden Coil',
    'Glock-18': 'Brass',
  },
  black: {
    'AK-47': 'Slate, Elite Build, Black Laminate',
    'M4A1-S': 'Basilisk',
    'AWP': 'Graphite, Redline, Black Box', 'Desert Eagle': 'Night', 'USP-S': 'Night Ops, Lead Conduit', 'Glock-18': 'Night',
  },
  white: {
    'AK-47': 'Asiimov',
    'M4A4': 'Asiimov, Urban DDPAT', 'M4A1-S': 'Printstream',
    'AWP': 'Asiimov, Printstream', 'Desert Eagle': 'Printstream, Urban DDPAT', 'USP-S': 'Whiteout, Printstream',
  },
  purple: {
    'AK-47': 'Neon Rider, Nightwish',
    'M4A4': 'Desolate Space', 'M4A1-S': 'Decimator, Vaporwave',
    'AWP': 'Fever Dream, Neo-Noir, Lightning Strike', 'USP-S': 'Purple DDPAT', 'Glock-18': 'Moonrise',
  },
  pink: {
    'AK-47': 'Neon Rider',
    'M4A4': 'Neo-Noir, Temukau', 'M4A1-S': 'Vaporwave',
    'AWP': 'Pink DDPAT, Neo-Noir', 'Desert Eagle': 'Trigger Discipline', 'USP-S': 'Neo-Noir, Cortex', 'Glock-18': 'Pink DDPAT, Vogue',
  },
};
