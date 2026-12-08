export const BIBLE_STORY_THEMES = [
  { id: "walk-on-water", label: "Jesus Walks on Water", image: "/branding/verse-card-walk-on-water.webp", color: "#26354a" },
  { id: "healing-the-blind", label: "Jesus Heals the Blind", image: "/branding/verse-card-healing-the-blind.webp", color: "#553b29" },
  { id: "red-sea", label: "Moses Parts the Red Sea", image: "/branding/verse-card-red-sea.webp", color: "#263f44" },
  { id: "jericho", label: "The Walls of Jericho", image: "/branding/verse-card-jericho.webp", color: "#4b3529" },
] as const;

export const VERSE_CARD_THEMES = [
  { id: "sunrise", label: "Golden Lake", image: "/branding/verse-card-lake.webp", color: "#243427" },
  { id: "waterfall", label: "Forest Waterfall", image: "/branding/verse-card-waterfall.webp", color: "#233f30" },
  { id: "garden", label: "Rose Garden", image: "/branding/verse-card-garden.webp", color: "#45362f" },
  { id: "wildlife", label: "Wildlife", image: "/branding/verse-card-wildlife.webp", color: "#4d3c29" },
  { id: "city", label: "City Lights", image: "/branding/verse-card-city.webp", color: "#26354a" },
  { id: "birthday", label: "Birthday", image: "/branding/verse-card-birthday.webp", color: "#593840" },
  { id: "wedding", label: "Wedding", image: "/branding/verse-card-wedding.webp", color: "#494232" },
  { id: "parchment", label: "Family Blessing", image: "/branding/verse-card-family.webp", color: "#493021" },
  { id: "christmas", label: "Christmas", image: "/branding/christmas-reading.webp", color: "#44382e" },
  ...BIBLE_STORY_THEMES,
] as const;

export type VerseCardTheme = (typeof VERSE_CARD_THEMES)[number]["id"];
export const CARD_PHOTO_MAX_BYTES = 20 * 1024 * 1024;

export interface VerseCardArtworkOptions {
  verseText: string;
  reference: string;
  translation: string;
  theme?: VerseCardTheme;
  title?: string;
  recipientName?: string;
  senderName?: string;
  fontSize?: number;
  textColor?: string;
  isBold?: boolean;
  isItalic?: boolean;
  textOutline?: boolean;
  photo?: File;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image could not be opened."));
    image.src = url;
  });
}

async function readPhoto(file: File) {
  if (file.size > CARD_PHOTO_MAX_BYTES) throw new Error("Choose a photo under 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } catch {
    throw new Error("This photo could not be opened. Try a JPEG, PNG, or WebP.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number, contain = false) {
  const scale = (contain ? Math.min : Math.max)(w / image.naturalWidth, h / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height);
}

function wrapVerse(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = "";
    }
    if (ctx.measureText(word).width > maxWidth) {
      for (const letter of word) {
        if (line && ctx.measureText(line + letter).width > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += letter;
      }
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderVerseCard(options: VerseCardArtworkOptions): Promise<Blob | null> {
  const theme = VERSE_CARD_THEMES.find(item => item.id === options.theme) ?? VERSE_CARD_THEMES[0];
  const [background, photo] = await Promise.all([
    loadImage(theme.image).catch(() => null),
    options.photo ? readPhoto(options.photo) : null,
  ]);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const w = 1080;
  const margin = 84;
  const textWidth = w - margin * 2 - 90;
  const size = Math.min(82, Math.max(34, options.fontSize ?? 62));
  const font = `${options.isItalic ? "italic " : ""}${options.isBold === false ? 400 : 700} ${size}px Georgia, serif`;
  ctx.font = font;
  const lines = wrapVerse(ctx, options.verseText, textWidth);
  const lineHeight = Math.ceil(size * 1.22);
  const top = photo ? 464 : 218;
  const titleHeight = options.title ? 76 : 0;
  const recipientHeight = options.recipientName ? 54 : 0;
  const senderHeight = options.senderName ? 56 : 0;
  const panelHeight = 176 + titleHeight + recipientHeight + lines.length * lineHeight + senderHeight;
  const h = Math.max(photo ? 1350 : 1080, top + panelHeight + 125);
  if (h > 8192) throw new Error("This passage is too long for a single card.");
  canvas.width = w;
  canvas.height = h;
  ctx.fillStyle = theme.color;
  ctx.fillRect(0, 0, w, h);
  if (background) drawImage(ctx, background, 0, 0, w, h);
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "rgba(10,14,19,.12)");
  shade.addColorStop(0.6, "rgba(10,14,19,.28)");
  shade.addColorStop(1, "rgba(10,14,19,.76)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  if (photo) {
    ctx.fillStyle = "rgba(12,17,22,.58)";
    ctx.fillRect(margin, 56, w - margin * 2, 374);
    drawImage(ctx, photo, margin + 12, 68, w - margin * 2 - 24, 350, true);
  }
  const panelY = photo ? top : Math.max(top, (h - panelHeight) / 2 - 18);
  const color = options.textColor ?? "#fffaf0";
  const rgb = /^#[a-f\d]{6}$/i.test(color) ? Number.parseInt(color.slice(1), 16) : 0xffffff;
  const lightPanel = ((rgb >> 16) * .2126 + ((rgb >> 8) & 255) * .7152 + (rgb & 255) * .0722) < 145;
  const ink = lightPanel ? "#34251c" : "#fffaf0";
  ctx.fillStyle = lightPanel ? "rgba(255,249,234,.94)" : "rgba(15,21,25,.88)";
  ctx.beginPath();
  ctx.roundRect(margin, panelY, w - margin * 2, panelHeight, 28);
  ctx.fill();
  ctx.strokeStyle = lightPanel ? "#9b7043" : "#d0ad72";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let y = panelY + 48;
  if (options.title) {
    ctx.fillStyle = ink;
    ctx.font = "700 55px Georgia, serif";
    ctx.fillText(options.title, w / 2, y, textWidth);
    y += titleHeight;
  }
  if (options.recipientName) {
    ctx.fillStyle = ink;
    ctx.font = "600 34px system-ui, sans-serif";
    ctx.fillText(`To ${options.recipientName}`, w / 2, y, textWidth);
    y += recipientHeight;
  }
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.strokeStyle = lightPanel ? "#fffaf0" : "#101418";
  ctx.lineWidth = 3;
  lines.forEach((line, index) => {
    const lineY = y + index * lineHeight;
    if (options.textOutline) ctx.strokeText(line, w / 2, lineY);
    ctx.fillText(line, w / 2, lineY);
  });
  y += lines.length * lineHeight + 31;
  ctx.fillStyle = lightPanel ? "#6c472b" : "#f0cf93";
  ctx.font = "700 36px system-ui, sans-serif";
  ctx.fillText(`${options.reference} (${options.translation})`, w / 2, y, textWidth);
  if (options.senderName) {
    ctx.fillStyle = ink;
    ctx.font = "600 34px system-ui, sans-serif";
    ctx.fillText(`From ${options.senderName}`, w / 2, y + 61, textWidth);
  }
  ctx.fillStyle = "#fff4de";
  ctx.font = "600 27px system-ui, sans-serif";
  ctx.fillText("365 Daily Devotional", w / 2, h - 67, textWidth);
  return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}
