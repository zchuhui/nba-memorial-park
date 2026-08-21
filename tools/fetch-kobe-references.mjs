import { mkdir, writeFile } from "node:fs/promises";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(projectRoot, "assets", "source", "kobe", "references", "commons-index");
const years = [2007, 2009, 2012, 2015, 2016];
const userAgent = "nba-memorial-park/0.1 (Kobe memorial reference index)";

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function requestBuffer(url) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await new Promise((resolve, reject) => {
      const request = https.get(url, { headers: { "user-agent": userAgent, "api-user-agent": userAgent } }, (incoming) => {
        if (incoming.statusCode >= 300 && incoming.statusCode < 400 && incoming.headers.location) {
          incoming.resume();
          requestBuffer(new URL(incoming.headers.location, url).toString()).then(resolve, reject);
          return;
        }
        const chunks = [];
        incoming.on("data", (chunk) => chunks.push(chunk));
        incoming.on("end", () => resolve({ status: incoming.statusCode ?? 0, headers: incoming.headers, body: Buffer.concat(chunks) }));
      });
      request.on("error", reject);
    });
    if (response.status >= 200 && response.status < 300) return response.body;
    if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 5) {
      throw new Error(`Reference request failed ${response.status}: ${url}`);
    }
    const retryAfter = Number(response.headers["retry-after"]);
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 3000 * (attempt + 1));
  }
  throw new Error(`Reference request failed after retries: ${url}`);
}

function plain(value = "") {
  return value.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

function safeExtension(mime) {
  return mime === "image/png" ? ".png" : ".jpg";
}

async function requestJson(url) {
  return JSON.parse((await requestBuffer(url)).toString("utf8"));
}

async function listYear(year) {
  const category = encodeURIComponent(`Category:Kobe Bryant in ${year}`);
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=${category}&gcmtype=file&gcmlimit=100&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=640&format=json`;
  const data = await requestJson(url);
  return Object.values(data.query?.pages ?? {})
    .filter((page) => ["image/jpeg", "image/png"].includes(page.imageinfo?.[0]?.mime))
    .sort((a, b) => a.title.localeCompare(b.title));
}

async function download(url, destination) {
  await writeFile(destination, await requestBuffer(url));
}

async function contactSheet(entries, pageIndex) {
  const columns = 6;
  const rows = 8;
  const tileWidth = 240;
  const tileHeight = 190;
  const pageEntries = entries.slice(pageIndex * columns * rows, (pageIndex + 1) * columns * rows);
  const composites = [];
  for (let index = 0; index < pageEntries.length; index += 1) {
    const entry = pageEntries[index];
    const left = (index % columns) * tileWidth;
    const top = Math.floor(index / columns) * tileHeight;
    const image = await sharp(entry.localPath)
      .resize(tileWidth - 12, tileHeight - 38, { fit: "contain", background: "#17191f" })
      .jpeg({ quality: 82 })
      .toBuffer();
    composites.push({ input: image, left: left + 6, top: top + 6 });
    const label = Buffer.from(`<svg width="${tileWidth}" height="32"><rect width="100%" height="100%" fill="#111318"/><text x="8" y="21" fill="#f2c866" font-family="Arial" font-size="15">${entry.id}</text></svg>`);
    composites.push({ input: label, left, top: top + tileHeight - 32 });
  }
  await sharp({ create: { width: columns * tileWidth, height: rows * tileHeight, channels: 3, background: "#0c0e13" } })
    .composite(composites)
    .jpeg({ quality: 88 })
    .toFile(path.join(outputRoot, `contact-sheet-${pageIndex + 1}.jpg`));
}

await mkdir(outputRoot, { recursive: true });
const entries = [];
for (const year of years) {
  const pages = await listYear(year);
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    const info = page.imageinfo[0];
    const id = `${year}-${String(index + 1).padStart(2, "0")}`;
    const localFile = `${id}${safeExtension(info.mime)}`;
    const localPath = path.join(outputRoot, localFile);
    await download(info.thumburl ?? info.url, localPath);
    entries.push({
      id,
      year,
      title: page.title,
      width: info.width,
      height: info.height,
      mime: info.mime,
      previewUrl: info.thumburl ?? info.url,
      originalUrl: info.url,
      descriptionUrl: info.descriptionurl,
      artist: plain(info.extmetadata?.Artist?.value),
      credit: plain(info.extmetadata?.Credit?.value),
      license: plain(info.extmetadata?.LicenseShortName?.value),
      localFile,
      localPath,
    });
  }
  console.log(`Indexed ${pages.length} Kobe Bryant references for ${year}.`);
  await sleep(750);
}

await writeFile(path.join(outputRoot, "index.json"), `${JSON.stringify(entries.map(({ localPath: _localPath, ...entry }) => entry), null, 2)}\n`);
for (let pageIndex = 0; pageIndex < Math.ceil(entries.length / 48); pageIndex += 1) {
  await contactSheet(entries, pageIndex);
}
console.log(`Created ${entries.length} reference previews and ${Math.ceil(entries.length / 48)} contact sheets.`);
