export interface CardTheme {
  id: string;
  label: string;
  image: string;
  color: string;
  tile?: number;
}

function single(id: string, label: string, color: string, image = `verse-card-${id}.webp`): CardTheme {
  return { id, label, color, image: `/branding/${image}` };
}

function atlas(name: string, labels: string[]): CardTheme[] {
  return labels.map((label, tile) => ({
    id: `${name}-${tile + 1}`,
    label,
    tile,
    color: "#302c25",
    image: `/branding/verse-card-${name}.webp`,
  }));
}

const oldTestament = atlas("bible-old", [
  "Creation", "Garden of Eden", "Noah’s Ark", "The Rainbow Covenant", "Abraham Under the Stars",
  "Abraham Welcomes Visitors", "Isaac at the Well", "Jacob’s Ladder", "Joseph’s Coat", "Joseph Before Pharaoh",
  "Baby Moses in the Basket", "The Burning Bush", "The Passover Doorway", "The Pillar of Cloud", "Manna in the Wilderness",
  "Water from the Rock", "The Tablets at Sinai", "The Bronze Serpent", "Crossing the Jordan", "Rahab’s Scarlet Cord",
  "Gideon’s Torches", "Ruth Gleans", "Samuel Hears God", "David the Shepherd", "David and Goliath",
]);
const secondBibleSheet = atlas("bible-new", [
  "David Plays the Harp", "Solomon’s Temple", "Elijah at the Altar", "Elijah and the Ravens", "The Widow’s Oil",
  "Naaman in the Jordan", "Esther Before the King", "Daniel in the Lions’ Den", "The Fiery Furnace", "Jonah and the Great Fish",
  "Nehemiah Rebuilds the Wall", "The Nativity", "Shepherds at Night", "The Magi", "Jesus Is Baptized",
  "The Wedding at Cana", "The Sermon on the Mount", "Loaves and Fish", "Jesus Calms the Storm", "The Good Samaritan",
  "The Lost Sheep", "The Prodigal Son", "The Empty Tomb",
]);
const outdoors = atlas("outdoors", [
  "Misty Pine Forest", "Ocean Cliffs", "Alpine Ridge", "Desert Dunes", "Northern Lights",
  "Autumn Lane", "Dawn Beach", "Tropical Lagoon", "Snowy Mountains", "Meadow Stream",
  "Oak Forest", "Sunset Valley", "Prairie Storm Clouds", "Moonlit Lake", "River Canyon",
  "Savanna Lion", "Giraffes", "Zebra Herd", "Forest Deer", "Sea Turtle",
  "Kingfisher", "Hummingbird", "Monarch Butterfly", "Eagle in Flight", "Horses in Pasture",
]);
const occasions = atlas("celebration", [
  "Paris at Dusk", "New York Skyline", "Lagos Waterfront", "London Bridge", "Tokyo Lantern Street",
  "White Rose Bouquet", "Lavender Field", "Tulip Garden", "Cherry Blossoms", "Sunflower Field",
  "Birthday Cupcakes", "Golden Anniversary", "Baby Shower", "Graduation", "Wedding Flowers",
  "A Gift of Red Roses", "Thanksgiving Table", "Candlelit Christmas", 
]);

export const VERSE_CARD_COLLECTIONS = [
  { label: "Nature", themes: [
    single("sunrise", "Golden Lake", "#243427", "verse-card-lake.webp"),
    single("waterfall", "Forest Waterfall", "#233f30"),
    ...outdoors.slice(0, 15),
  ] },
  { label: "Wildlife", themes: [single("wildlife", "Elephants at Sunset", "#4d3c29"), ...outdoors.slice(15)] },
  { label: "Cities", themes: [single("city", "City Lights", "#26354a"), ...occasions.slice(0, 5)] },
  { label: "Gardens & Flowers", themes: [single("garden", "Rose Garden", "#45362f"), ...occasions.slice(5, 10), occasions[15]] },
  { label: "Celebrations & Holidays", themes: [
    single("birthday", "Birthday Cake", "#593840"),
    single("wedding", "Wedding Cake", "#494232"),
    single("parchment", "Family Blessing", "#493021", "verse-card-family.webp"),
    single("christmas", "Christmas", "#44382e", "christmas-reading.webp"),
    ...occasions.slice(10, 15),
    ...occasions.slice(16),
  ] },
];

export const BIBLE_STORY_COLLECTIONS = [
  { label: "Old Testament", themes: [
    ...oldTestament,
    single("red-sea", "Moses Parts the Red Sea", "#263f44"),
    single("jericho", "The Walls of Jericho", "#4b3529"),
    ...secondBibleSheet.slice(0, 11),
  ] },
  { label: "New Testament", themes: [
    single("walk-on-water", "Jesus Walks on Water", "#26354a"),
    single("healing-the-blind", "Jesus Heals the Blind", "#553b29"),
    ...secondBibleSheet.slice(11),
  ] },
];

export const VERSE_CARD_THEMES = [...VERSE_CARD_COLLECTIONS, ...BIBLE_STORY_COLLECTIONS].flatMap(collection => collection.themes);
