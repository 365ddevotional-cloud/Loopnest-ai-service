const bookTopics: Record<string, string> = {
  "praywithconfidence": "Prayer & devotion",
  "OzmMJ": "Prayer & devotion",
  "practicingthanksgiving": "Prayer & devotion",
  "6cd8c9e3280740b09b8d03051bca95d8": "Prayer & devotion",
  "dfe85b71e2614bd99676e28960a1a6a0": "Prayer & devotion",
  "3ac26146b37f4f5090cd08848cbf2156": "Prayer & devotion",
  "01473b3527d7449990da4a7f345e8871": "Prayer & devotion",
  "tKgAC": "Family & relationships",
  "4f28ec864bd94f42a9e6730ed62cece5": "Family & relationships",
  "97b5261326284e88bb3bb0f27bc991bf": "Family & relationships",
  "0183da3c54574347b827bf367643613d": "Family & relationships",
  "ca1b6edd72b64b469d81956f03c4b288": "Family & relationships",
  "forgivingwithwisdom": "Family & relationships",
  "c262fda741d7444491cb43b4137495ad": "Family & relationships",
  "28fb7b94eb8c432797e4f05797344a5a": "Family & relationships",
  "1267b6b3ea694668931dea8ea27d0a07": "Family & relationships",
  "homeschoolingwithpurpose": "Parenting & education",
  "0c45fe2da3b54876929e0e427eae6be0": "Parenting & education",
  "4854d555a55845c4b76d5b1f7689846f": "Parenting & education",
  "024fff8d114c4587ae7b615333bbddff": "Parenting & education",
  "2649ed8e76a441eea70db959ff57429c": "Parenting & education",
  "littleheartsoldtestament": "Children’s Bible",
  "littleheartsnewtestament": "Children’s Bible",
  "c405d87ed7b74f8aadfe3ae229501fc3": "Bible study & commentary",
  "fd31953f5e344e4e951c0da2974d6a4d": "Bible study & commentary",
  "999160f461334b238ad92662c57c8d08": "Bible study & commentary",
  "d8abe5d22e4b4f30b66ab6381527f443": "Bible study & commentary",
  "254882aabacf4c8bb1ad655a606e7863": "Bible study & commentary",
  "998199d4804e496c828f8910e4fe7e82": "Bible study & commentary",
  "6d4cb0c6bf764b8081ac895c39c8a846": "Bible study & commentary",
  "3dd74af3fee642e7874e01bba733e852": "Bible study & commentary",
  "810c91d7808f4f46b480bb73f75acb7a": "Bible study & commentary",
  "b3e4dcf778ed4222b7246bc34665d552": "Bible study & commentary",
  "2da45bb5989b4fc88b37d66db2a35bd8": "Bible study & commentary",
  "d7d3e1e8ae2c48a382ded6fb69af98c2": "Bible study & commentary",
  "a805f4d238ed45e0a660ebf8d191a277": "Bible study & commentary",
  "337655aa08c040f385f1ccc95a78f6f1": "Bible study & commentary",
  "2339c3f6faff43cc9193bb3bf234371e": "Bible study & commentary",
  "7b4cdb9d0cd74e5a98e44b0952f86559": "Bible study & commentary",
  "6555e9924c334f088446c4edddd615cb": "Bible study & commentary",
  "1bba40cc97204b8aa57361330939018b": "Bible study & commentary",
  "2438bd410f1e432397be569385cb5ab6": "Bible study & commentary",
  "23ce0f52a3634309bce035ae507f931d": "Bible study & commentary",
  "47637a5cb56b453b9ffa5e4e21ee48fd": "Bible study & commentary",
  "b688a14e581f4f19864f8bb6c16eb6a2": "Bible study & commentary",
  "tRDg7": "Christian living",
  "4dc651f5e23c45ba8fdc51ce76e24c07": "Christian living",
  "2b57c7fba656483bb8bc1359ba509200": "Christian living",
  "unx3y": "Personal growth",
  "b72a916fefc04e9bbe513321a73a9436": "Personal growth",
  "b017a8022751470dae609a1ccc63aba9": "Personal growth",
  "e30ffcbad64848d0a106ed18a51e92da": "Personal growth",
  "ef86ddfa66a34cfb8ac91fb578602f44": "Personal growth",
  "791001575ffa4bfda0e04a9a945246d7": "Personal growth",
  "18a0be0cff2b4ecb904dea10ee78e534": "Personal growth",
  "58793ac4d8674b75a8133e2155be5369": "Work & stewardship",
  "350fd530b3184b79a60cf6d87aea9e22": "Work & stewardship",
  "49a8fb592de342519c1a26391140e6a2": "Work & stewardship",
  "servantleadershipforministryteams": "Ministry leadership",
  "18357431242a4bb7a65c130d98c60ca4": "Health & caregiving",
  "b8815609cae2473085ed48be9c8c52cf": "Health & caregiving",
  "f21b868ca38245889dd1dea56ca94e52": "Health & caregiving",
  "1b0c5d890e45416ea2d2740ce333d05c": "Health & caregiving",
  "009705965dc94dc4b8998d2447fb9480": "Health & caregiving",
  "03a1d06a261b4476a0b9e7c56a3e7445": "Devotional booklets",
  "280ec3a8bacf4e88b44eb76e7e391649": "Devotional booklets",
  "7b72ddf6d5cf4d4c99ac14216161bad3": "Devotional booklets",
  "9cee117989194c38bbb6aa558432278c": "Devotional booklets",
  "8c85a697ad1742889d798e5793d94381": "Devotional booklets",
  "3e814d816b8b4700ae1c964754444a3a": "Devotional booklets",
  "53197b74d3384b7bb04b4a15f4d29185": "Devotional booklets",
  "97c058564e2a47749ebf5cf39e2de560": "Home & practical skills",
  "1d20c71e0bb84896bc081f8463ffd515": "Home & practical skills",
  "488a605fdf214a50a0c6e1487c439899": "Home & practical skills",
  "536bc4bfe47844c987ddf092ac569032": "Church history",
  "littleheartsbibleset": "Children’s Bible"
};

export type ShopBook = {
  id: string;
  title: string;
  kind: string;
  artworkUrl?: string;
  image?: string;
  sourcePrice?: string;
  pageCount?: number;
  postedAt?: string;
  published?: boolean;
  replacedBy?: unknown;
};

export function getBookTopic(book: ShopBook) {
  if (/\b(christmas|advent|nativity|noël|navidad)\b/i.test(book.title)) return "Christmas";
  if (/\bcommentary\b/i.test(book.title)) return "Bible study & commentary";
  return bookTopics[book.id] ?? "Christian living";
}

export const WEEKLY_BOOKS_PATH = "/shop/weekly-books";
const firstWeek = Date.UTC(2026, 11, 7, 6);
const weekMilliseconds = 7 * 24 * 60 * 60 * 1000;
const prayAhead = "6cd8c9e3280740b09b8d03051bca95d8";
const firstFive = [
  prayAhead,
  "009705965dc94dc4b8998d2447fb9480",
  "1267b6b3ea694668931dea8ea27d0a07",
  "18a0be0cff2b4ecb904dea10ee78e534",
  "1b0c5d890e45416ea2d2740ce333d05c",
];

export function getWeeklyBooks<T extends ShopBook>(books: T[], now: number): T[] {
  const available = new Map(books.filter(book => book.kind === "Book" && !book.replacedBy && book.published !== false && (book.artworkUrl || book.image)).map(book => [book.id, book]));
  const cycle = Math.max(0, Math.floor((now - firstWeek) / weekMilliseconds));
  const recent = [...available.values()].sort((a,b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "") || a.id.localeCompare(b.id));
  const date = new Date(now);
  const christmas = date.getUTCMonth() === 11 || (date.getUTCMonth() === 0 && date.getUTCDate() <= 14);
  const seasonal = christmas ? recent.find(book => getBookTopic(book) === "Christmas") : undefined;
  const featured = cycle === 0 ? firstFive : [];
  const rotating = recent.filter(book => book.id !== seasonal?.id && book.id !== (cycle === 0 ? prayAhead : undefined));
  const start = rotating.length ? ((cycle - 1) * 5 + rotating.length) % rotating.length : 0;
  const selected = new Set([...(seasonal ? [seasonal.id] : []), ...featured, ...rotating.slice(start).map(book => book.id), ...rotating.slice(0,start).map(book => book.id)]);
  return [...selected].flatMap(id => available.get(id) ?? []).slice(0, 5);
}
