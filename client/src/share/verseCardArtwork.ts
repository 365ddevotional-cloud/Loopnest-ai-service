import { VERSE_CARD_THEMES } from "./verseCardThemes";

export type VerseCardTheme = string;
export const CARD_WEBSITE_DOMAIN = "365dailydevotional.com";
export const CARD_WEBSITE_URL = `https://${CARD_WEBSITE_DOMAIN}`;
export const CARD_PHOTO_MAX_BYTES = 20 * 1024 * 1024;

export const NAME_POSITIONS = [
  ["top-left", "Above, left"], ["top-center", "Above, center"], ["top-right", "Above, right"],
  ["bottom-left", "Below, left"], ["bottom-center", "Below, center"], ["bottom-right", "Below, right"],
] as const;

export type NamePosition = (typeof NAME_POSITIONS)[number][0];

export type CardLayer = "panel" | "writeup" | "recipient" | "sender";
export type CardPoint = { x: number; y: number };
export type CardBox = CardPoint & { width: number; height: number };
export type CardLayout = { layers: Partial<Record<CardLayer, CardBox>>; contentBottom: number };

export interface VerseCardArtworkOptions {
  verseText: string;
  reference: string;
  translation: string;
  theme?: VerseCardTheme;
  title?: string;
  recipientName?: string;
  recipientLabel?: string;
  senderLabel?: string;
  direction?: CanvasDirection;
  attribution?: string;
  sourceUrl?: string;
  senderName?: string;
  recipientPosition?: NamePosition;
  senderPosition?: NamePosition;
  layoutPositions?: Partial<Record<CardLayer, CardPoint>>;
  panelScale?: number;
  writeupScale?: number;
  panelColor?: string;
  panelOpacity?: number;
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

export async function renderVerseCard(options: VerseCardArtworkOptions, onLayout?: (layout: CardLayout) => void): Promise<Blob | null> {
  const theme = VERSE_CARD_THEMES.find(item => item.id === options.theme) ?? VERSE_CARD_THEMES[0];
  const [background, photo, logo, playBadge] = await Promise.all([
    loadImage(theme.image).catch(() => null),
    options.photo ? readPhoto(options.photo) : null,
    loadImage("/icon-192.png"),
    loadImage("/card-google-play.png").catch(() => null),
  ]);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  const ctx = context;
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
  const positions = [
    { layer: "recipient" as const, name: options.recipientName && `${options.recipientLabel ?? "To"} ${options.recipientName}`, position: options.recipientPosition ?? "top-center" },
    { layer: "sender" as const, name: options.senderName && `${options.senderLabel ?? "From"} ${options.senderName}`, position: options.senderPosition ?? "bottom-center" },
  ];
  const above = positions.filter(item => item.name && item.position.startsWith("top"));
  const below = positions.filter(item => item.name && item.position.startsWith("bottom"));
  const nameHeight = 60;
  const footerHeight = 104;
  const panelHeight = 176 + titleHeight + lines.length * lineHeight + (options.attribution ? 34 : 0);
  const h = Math.max(photo ? 1350 : 1080, top + above.length * nameHeight + panelHeight + below.length * nameHeight + footerHeight + 24);
  if (h > 8192) throw new Error("This passage is too long for a single card.");
  canvas.width = w;
  canvas.height = h;
  ctx.fillStyle = theme.color;
  ctx.fillRect(0, 0, w, h);
  if (background && theme.tile !== undefined) {
    const tileWidth = background.naturalWidth / 5;
    const tileHeight = background.naturalHeight / 5;
    const scale = Math.max(w / tileWidth, h / tileHeight);
    const dw = tileWidth * scale;
    const dh = tileHeight * scale;
    ctx.drawImage(background, theme.tile % 5 * tileWidth, Math.floor(theme.tile / 5) * tileHeight, tileWidth, tileHeight,
      (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else if (background) {
    drawImage(ctx, background, 0, 0, w, h);
  }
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
  const panelY = photo ? top + above.length * nameHeight : Math.max(top, (h - footerHeight - panelHeight - (above.length + below.length) * nameHeight) / 2) + above.length * nameHeight;
  const layout: CardLayout = { layers: {}, contentBottom: (h - footerHeight) / h };
  function place(layer: CardLayer, width: number, height: number, defaultX: number, defaultY: number) {
    const point = options.layoutPositions?.[layer];
    const x = Math.max(8, Math.min(w - width - 8, point ? point.x * w : defaultX));
    const y = Math.max(8, Math.min(h - footerHeight - height - 8, point ? point.y * h : defaultY));
    layout.layers[layer] = { x: x / w, y: y / h, width: width / w, height: height / h };
    return { x, y };
  }
  const scale = Math.max(.75, Math.min(1, options.panelScale ?? 1));
  const panelWidth = w - 2 * margin;
  const panel = place("panel", panelWidth * scale, panelHeight * scale,
    (w - panelWidth * scale) / 2, panelY + panelHeight * (1 - scale) / 2);
  const writeupScale = Math.max(.75, Math.min(1, options.writeupScale ?? 1));
  const writeupHeight = panelHeight - 96;
  const writeup = place("writeup", textWidth * writeupScale, writeupHeight * writeupScale,
    (w - textWidth * writeupScale) / 2, panelY + 48 + writeupHeight * (1 - writeupScale) / 2);
  const fullyBacked = writeup.x >= panel.x - 1 && writeup.y >= panel.y - 1 &&
    writeup.x + textWidth * writeupScale <= panel.x + panelWidth * scale + 1 &&
    writeup.y + writeupHeight * writeupScale <= panel.y + panelHeight * scale + 1;
  const panelColor = options.panelColor ?? "#0f1519";
  const opacity = Math.min(1, Math.max(0, options.panelOpacity ?? .88));
  const rgb = /^#[a-f\d]{6}$/i.test(panelColor) ? Number.parseInt(panelColor.slice(1), 16) : 0;
  const lightPanel = fullyBacked && opacity >= .65 && ((rgb >> 16) * .2126 + ((rgb >> 8) & 255) * .7152 + (rgb & 255) * .0722) > 150;
  const ink = lightPanel ? "#34251c" : "#fffaf0";
  const color = options.textColor ?? ink;
  if (opacity > 0) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = panelColor;
    ctx.beginPath();
    ctx.roundRect(panel.x, panel.y, panelWidth * scale, panelHeight * scale, 28 * scale);
    ctx.fill();
    ctx.strokeStyle = lightPanel ? "#9b7043" : "#d0ad72";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  const needsOutline = !fullyBacked || opacity < .65;
  ctx.save();
  ctx.translate(writeup.x, writeup.y);
  ctx.scale(writeupScale, writeupScale);
  ctx.translate(-(w - textWidth) / 2, -panelY - 48);
  ctx.direction = options.direction ?? "ltr";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let y = panelY + 48;
  if (options.title) {
    ctx.fillStyle = ink;
    ctx.font = "700 55px Georgia, serif";
    if (needsOutline) {
      ctx.strokeStyle = "#101418";
      ctx.lineWidth = 5;
      ctx.strokeText(options.title, w / 2, y, textWidth);
    }
    ctx.fillText(options.title, w / 2, y, textWidth);
    y += titleHeight;
  }
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.strokeStyle = lightPanel ? "#fffaf0" : "#101418";
  ctx.lineWidth = needsOutline ? 6 : 3;
  ctx.lineJoin = "round";
  lines.forEach((line, index) => {
    const lineY = y + index * lineHeight;
    if (options.textOutline || needsOutline) ctx.strokeText(line, w / 2, lineY);
    ctx.fillText(line, w / 2, lineY);
  });
  y += lines.length * lineHeight + 31;
  ctx.fillStyle = lightPanel ? "#6c472b" : "#f0cf93";
  ctx.font = "700 36px system-ui, sans-serif";
  ctx.direction = "ltr";
  const citation = `${options.reference} (${options.translation})`;
  if (needsOutline) ctx.strokeText(citation, w / 2, y, textWidth);
  ctx.fillText(citation, w / 2, y, textWidth);
  if (options.attribution) {
    ctx.font = "600 24px system-ui, sans-serif";
    const credit = options.attribution.replace("CC BY-SA 4.0", "CC BY-SA 4.0 · creativecommons.org/licenses/by-sa/4.0");
    if (needsOutline) ctx.strokeText(credit, w / 2, y + 40, textWidth);
    ctx.fillText(credit, w / 2, y + 40, textWidth);
  }
  ctx.restore();
  function drawNames(items: typeof positions, start: number) {
    ctx.save();
    ctx.textBaseline = "top";
    ctx.direction = options.direction ?? "ltr";
    ctx.font = "700 37px system-ui, sans-serif";
    ctx.fillStyle = "#fffaf0";
    ctx.strokeStyle = "#13151a";
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    items.forEach(({ layer, name, position }, index) => {
      if (!name) return;
      const align = position.endsWith("left") ? "left" : position.endsWith("right") ? "right" : "center";
      const width = Math.min(w - 2 * margin, ctx.measureText(name).width);
      const defaultX = align === "left" ? margin : align === "right" ? w - margin - width : (w - width) / 2;
      const point = place(layer, width, nameHeight, defaultX, start + index * nameHeight);
      ctx.textAlign = "left";
      ctx.strokeText(name, point.x, point.y, width);
      ctx.fillText(name, point.x, point.y, width);
    });
    ctx.restore();
  }
  drawNames(above, panelY - above.length * nameHeight);
  drawNames(below, panelY + panelHeight + 12);

  ctx.textBaseline = "top";
  ctx.fillStyle = "#141c21";
  ctx.fillRect(0, h - footerHeight, w, footerHeight);
  ctx.font = "700 30px system-ui, sans-serif";
  const brand = CARD_WEBSITE_DOMAIN;
  const labelWidth = ctx.measureText(brand).width;
  const logoWidth = 66;
  const badgeWidth = playBadge ? 230 : 0;
  const brandX = (w - labelWidth - logoWidth - badgeWidth) / 2;
  drawImage(ctx, logo, brandX, h - 77, 50, 50, true);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff4de";
  ctx.fillText(brand, brandX + logoWidth, h - 69);
  if (playBadge) drawImage(ctx, playBadge, brandX + logoWidth + labelWidth, h - footerHeight + 3, badgeWidth, footerHeight - 6, true);
  onLayout?.(layout);
  return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}
