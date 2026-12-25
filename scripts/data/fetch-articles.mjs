import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';

const cache = new URL('../../data/cache/articles/', import.meta.url);
await mkdir(cache, { recursive: true });
const site = 'https://learningenglish.voanews.com';
const api = 'https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&redirects=1&titles=';
const words = text => text.trim().split(/\s+/).filter(Boolean).length;

async function download(url, file) {
  const path = new URL(file, cache);
  if (!url.startsWith(api)) {
    assert(!url.includes('?') && !new URL(url).pathname.startsWith('/z/'));
  }
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  // Manual redirects keep query strings and restricted paths out of VOA requests.
  const audio = url.endsWith('.mp3');
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: audio ? 'HEAD' : 'GET',
      headers: { 'User-Agent': 'language-learning-data/1.0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(30000)
    });
    if (response.status === 200) {
      const data = audio ? Buffer.from(response.headers.get('content-type') ?? '')
        : Buffer.from(await response.arrayBuffer());
      if (audio && !/^audio\//i.test(data.toString())) return null;
      await writeFile(path, data);
      return data;
    }
    await response.body?.cancel();
    if (response.status !== 429 && response.status < 500) return null;
    if (attempt >= 4) throw Error(`${response.status} for ${url}`);
    const delay = Number(response.headers.get('retry-after')) || 0;
    await sleep(1000 * Math.max(delay, 2 ** attempt));
  }
}

async function mapFour(items, fn) {
  const results = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return results.filter(Boolean);
}

const xml = gunzipSync(await download(site + '/sitemap_428_1.xml.gz', 'sitemap.gz')).toString();
const urls = new Map();
for (const [, url, id] of xml.matchAll(/<loc>(https:\/\/learningenglish\.voanews\.com\/a\/[\w-]+\/(\d+)\.html)<\/loc>/g)) {
  urls.set(id, url);
}

const subjects = {
  Environment: 'Mangrove|Coral reef|Wetland|Rainforest|Reforestation|Urban forestry|Water conservation|Composting',
  Science: 'Solar System|Aurora|Volcano|Glacier|Ocean current|Plate tectonics|Cloud',
  Technology: 'Printing press|History of photography|Steam engine|Optical fiber|Bicycle',
  Health: 'Sleep|Circadian rhythm|Nutrition|Dental hygiene|Aerobic exercise',
  Education: 'Montessori education|Experiential learning|Literacy|Distance education|Public library|Bilingual education',
  Society: 'Urban planning|Public transport|Walkability|Community garden|Sociolinguistics|Language acquisition',
  Culture: 'Watercolor painting|Pottery|Bread|Tea|Calligraphy|Impressionism',
  History: 'Archaeology|Indus Valley Civilisation|History of paper|Domestication of plants|Rosetta Stone',
  Business: 'Supply chain management|Economies of scale|Cooperative|Retail',
  Travel: 'Ecotourism|High-speed rail|Bicycle touring|Hiking|Canal',
  Animals: 'Animal migration|Bird navigation|Honey bee|Animal communication|Tool use by non-humans',
  Psychology: 'Working memory|Creativity|Attention|Motivation|Perception|Curiosity'
};

const slug = title => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');

async function reading([topic, subject]) {
  const data = await download(api + encodeURIComponent(subject), slug(subject) + '.json');
  if (!data) return;
  const { title, extract } = Object.values(JSON.parse(data).query.pages)[0];
  if (!extract) return;
  const paragraphs = [];
  let count = 0;
  // TextExtracts sometimes wraps prose in the middle of a sentence.
  const lines = extract.replace(/(?<=[a-z,])[ \t]*\n(?=[a-z])/g, ' ').split('\n');
  for (const line of lines) {
    if (/^==+\s*(see also|references|further reading|bibliography|external links|notes)\s*==+/i.test(line)) break;
    // Skip list fragments, dictionary entries, and editorial notes.
    if (/^(?:Note:|[a-z]+, n\. |This section |Article \d|[\w ]{2,32} [–—] [A-Z]|Inability to )/.test(line)) continue;
    const p = line
      .replace(/\s*\(see [^()]+\)|; see spelling differences| and outlined in Figure 1 below/gi, '')
      .replace(/\s*\((?:(?:US|UK|or|English|American|British)|[\s:;,])*\)/g, '')
      .trim().replace(/\s+/g, ' ').replace(/ +([,)]|\.(?!\.))/g, '$1').replace(/\( /g, '(');
    if (/^=|[{}|=\\]|\bdisplaystyle\b|[\uFFFD\u2060]/.test(p)) continue;
    const length = words(p);
    if (!/[.!?][”’"')\]]*$/.test(p) || length < 23) continue;
    if (count + length > 1800) break;
    paragraphs.push(p);
    count += length;
    if (count >= 1250) break;
  }
  if (count < 1000) {
    console.warn('Short extract:', title, count);
    return;
  }
  return {
    id: 'wiki-' + slug(title), kind: 'reading', title, topic, sourceName: 'Wikipedia',
    sourceUrl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replaceAll(' ', '_')),
    license: 'CC BY-SA 4.0', text: paragraphs.join('\n\n')
  };
}

const entities = {
  amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—'
};

function plain(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&(#x?[\da-f]+|\w+);/gi, (match, key) =>
    key.startsWith('#') ? String.fromCodePoint(Number(key.slice(1).replace(/^x/i, '0x')))
      : entities[key] ?? match).replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
}

// Include photo credits and related material outside the player and transcript.
const agency = /\b(?:AP|AFP|Reuters)\b|Associated\s+Press|Agence\s+France[\s–—-]*Presse/i;
const signoff = /^(?:And )?(?:I['’]m |I am |that['’]s (?:the|this)|you['’]re listening)/i;
const credit = /\b(?:adapted (?:it|this)|wrote this (?:story|report)|reported (?:on )?this (?:story|report) for VOA|was written by|Words in This Story)\b/i;

function transcript(html) {
  const body = html.match(/<body\b[\s\S]*/i)?.[0];
  if (!body || agency.test(body) || agency.test(plain(body))) return;
  // Match nested divs so sharing links and related stories stay outside the transcript.
  const content = body.split('id="article-content"')[1];
  if (!content) return;
  let depth = 1;
  let end;
  for (const tag of content.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += tag[0][1] === '/' ? -1 : 1;
    if (!depth) {
      end = tag.index;
      break;
    }
  }
  if (!end) return;
  const article = content.slice(0, end).split(/Words in This Story|_{4,}|<h\d[^>]*>Quiz/i)[0];
  const paragraphs = [];
  // Indented quotations and list items can be part of the narration.
  const blocks = /<(p|li)(?: class="Mso[^"]*"| style="margin-left:[^"]*")?>(.*?)<\/\1>/gs;
  for (const [, tag, raw] of article.matchAll(blocks)) {
    let p = plain(raw).replace(/^(?:Narrator \d|Book narration): |^\d+-(?=[A-Z])/, '');
    if (tag === 'li' && p && !/[.!?]$/.test(p)) p += '.';
    if (!p || /^(?:From VOA Learning English|This is VOA Learning English)/i.test(p)) continue;
    if (signoff.test(p) || credit.test(p) || /^(?:.{0,30}and )?let us know/i.test(p)) break;
    if (/^<(strong|b)>[^<]*<\/\1>$/.test(raw.trim()) && words(p) < 14) continue;
    paragraphs.push(p);
  }
  return paragraphs.join('\n\n');
}

// Reviewed feature stories, keyed by sitemap ID so new headlines cannot change the selection.
const stories = {
  Science: '7782117 7713189 7585439 7407145 6569215',
  Technology: '7545989 7605113 7624454 7099496 6539581',
  Animals: '6894375 5578709',
  Health: '7861654 6307164 5686230',
  Education: '6868477 7075563 7206702 6587004 6876626 7485587',
  Society: '7014637 7085809 6764139',
  Environment: '6641310 7148920 6808280 5651322',
  Business: '7466813 7642462 6656971 7556528',
  Culture: '6998098 5896434 7193840',
  History: '7263653 6808379',
  Psychology: '5855771 5651046 5728658',
  Travel: '7974034 6455950 6802851'
};

async function listening([topic, id]) {
  const sourceUrl = urls.get(id);
  if (!sourceUrl) return;
  const html = (await download(sourceUrl, id + '.html'))?.toString();
  if (!html) return;
  const text = transcript(html);
  if (!text || words(text) < 350 || words(text) > 1000) return;
  const metadata = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const title = plain(metadata.headline);
  const date = metadata.datePublished.slice(0, 10);
  if (date < '2020-01-01' || /\b(quiz|grammar|war|crime|election)\b/i.test(title)) return;
  const content = html.split('id="article-content"')[1];
  const sources = content.matchAll(/<source src="(https:\/\/voa-audio\.voanews\.eu\/[^"?]+\.mp3)"/g);
  for (const [, audioUrl] of sources) {
    const type = await download(audioUrl, audioUrl.split('/').pop() + '.head');
    if (type && /^audio\//i.test(type.toString())) {
      return { id: 'voa-' + id, kind: 'listening', title, topic, sourceName: 'VOA Learning English',
        sourceUrl, license: 'Public domain (VOA)', audioUrl, date, text };
    }
  }
}

const readings = await mapFour(Object.entries(subjects).flatMap(([topic, names]) =>
  names.split('|').map(name => [topic, name])), reading);
const recordings = await mapFour(Object.entries(stories).flatMap(([topic, ids]) =>
  ids.split(' ').map(id => [topic, id])), listening);

const records = [];
const titles = new Set();
const ids = new Set();

function select(candidates, kind, target) {
  const before = records.length;
  for (const record of candidates) {
    const { id, title, topic, sourceUrl, text } = record;
    const key = title.trim().toLowerCase();
    if (titles.has(key)) continue;
    assert(key && !ids.has(id) && Object.hasOwn(subjects, topic), id);
    assert(record.kind === kind && record.sourceName && record.license, id);
    assert(!/<[^>]+>|&(?:#\d+|\w+);|\b(?:Words in This Story|No media source|Start Quiz|Embed share|Comments section)\b/im.test(text), id);
    const count = words(text);
    if (kind === 'reading') {
      assert(/^wiki-[a-z0-9-]+$/.test(id) && sourceUrl.startsWith('https://en.wikipedia.org/wiki/'), id);
      assert(count >= 1000 && count <= 1800 && !/^=|[{}\\]/m.test(text), id);
    } else {
      assert(/^voa-\d+$/.test(id) && urls.get(id.slice(4)) === sourceUrl, id);
      assert(/^https:\/\/voa-audio\.voanews\.eu\/[^?]+\.mp3$/.test(record.audioUrl), id);
      assert(new Date(record.date).toISOString().slice(0, 10) === record.date, id);
      assert(count >= 350 && count <= 1000 && !agency.test(text), id);
    }
    titles.add(key);
    ids.add(id);
    records.push(record);
    if (records.length - before === target) break;
  }
  assert.equal(records.length - before, target, `Only ${records.length - before} of ${target} ${kind} records`);
  console.log(kind, target);
}

select(readings, 'reading', 68);
select(recordings, 'listening', 43);
const output = new URL('../../data/raw/articles.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(records, null, 2) + '\n');
