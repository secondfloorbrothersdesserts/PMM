// Instagram Reels uploader. Node 18+, no packages to install.
// Set: ACCESS_TOKEN, SITE_PASSWORD (12+ characters)
// IG_USER_ID is optional: if it is not a number, it is looked up by IG_USERNAME
const http = require('http');
const crypto = require('crypto');

const { IG_USER_ID, ACCESS_TOKEN, SITE_PASSWORD, PORT = 3000 } = process.env;
const IG_USERNAME = (process.env.IG_USERNAME || 'erlaotangshuipu').replace('@', '').toLowerCase();
const GRAPH = process.env.GRAPH_URL || 'https://graph.facebook.com/v26.0';

if (!ACCESS_TOKEN || !SITE_PASSWORD || SITE_PASSWORD.length < 12) {
  console.error('Set ACCESS_TOKEN and SITE_PASSWORD (12+ characters).');
  process.exit(1);
}

const PAGE = `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reel Uploader</title>
<style>
body{font-family:system-ui;max-width:420px;margin:24px auto;padding:0 16px}
input,textarea,button{width:100%;box-sizing:border-box;margin:6px 0;padding:12px;font-size:16px}
</style>
<h2>Post a Reel</h2>
<form id="f">
<input id="pw" type="password" placeholder="Site password" required>
<input id="video" type="file" accept="video/mp4,video/quicktime" required>
<textarea id="caption" rows="5" maxlength="2200" placeholder="Caption"></textarea>
<button id="btn">Post now</button>
</form>
<p id="out"></p>
<script>
f.onsubmit = async (e) => {
  e.preventDefault();
  btn.disabled = true;
  out.textContent = 'Uploading. This can take a few minutes, keep this page open.';
  try {
    const r = await fetch('/post', {
      method: 'POST',
      headers: {
        'x-password': encodeURIComponent(pw.value),
        'x-caption': encodeURIComponent(caption.value)
      },
      body: video.files[0]
    });
    out.textContent = await r.text();
  } catch (err) {
    out.textContent = 'Connection lost. Check Instagram before trying again.';
  }
  btn.disabled = false;
};
</script>`;

const hash = (s) => crypto.createHash('sha256').update(s).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;

async function api(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: `OAuth ${ACCESS_TOKEN}`, ...options.headers },
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error?.message || JSON.stringify(data));
  return data;
}

async function findUserId() {
  if (/^\d+$/.test(IG_USER_ID || '')) return IG_USER_ID;
  const { data } = await api(`${GRAPH}/me/accounts?fields=instagram_business_account{id,username}&limit=100`);
  const found = data.map((page) => page.instagram_business_account).filter(Boolean);
  const match = found.find((ig) => ig.username?.toLowerCase() === IG_USERNAME);
  if (match) return match.id;
  const names = found.map((ig) => '@' + ig.username).join(', ') || 'none';
  throw new Error(`@${IG_USERNAME} not found for this token. Instagram accounts it can see: ${names}`);
}

async function postReel(req, caption, size) {
  const userId = await findUserId();
  const params = new URLSearchParams({ media_type: 'REELS', upload_type: 'resumable', caption });
  const box = await api(`${GRAPH}/${userId}/media?${params}`, { method: 'POST' });

  // Stream the video from the phone straight to Meta
  await api(box.uri, {
    method: 'POST',
    headers: { offset: '0', file_size: String(size), 'Content-Length': String(size) },
    body: req,
    duplex: 'half',
  });

  // Wait up to 5 minutes for Instagram to process it
  for (let i = 0; i < 60; i++) {
    const { status_code } = await api(`${GRAPH}/${box.id}?fields=status_code`);
    if (status_code === 'FINISHED') {
      await api(`${GRAPH}/${userId}/media_publish?creation_id=${box.id}`, { method: 'POST' });
      return;
    }
    if (status_code === 'ERROR' || status_code === 'EXPIRED') {
      throw new Error('Instagram rejected the video. Check its format and length.');
    }
    await sleep(Number(process.env.POLL_MS || 5000));
  }
  throw new Error('Still processing after 5 minutes, not published.');
}

const server = http.createServer(async (req, res) => {
  const reply = (code, text, type = 'text/plain') => {
    res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8` });
    res.end(text);
  };
  if (req.method === 'GET' && req.url === '/') return reply(200, PAGE, 'text/html');
  if (req.method !== 'POST' || req.url !== '/post') return reply(404, 'Not found');

  try {
    if (failures >= 10) return reply(429, 'Too many wrong passwords. Restart the server.');
    const password = decodeURIComponent(req.headers['x-password'] || '');
    if (!crypto.timingSafeEqual(hash(password), hash(SITE_PASSWORD))) {
      failures++;
      return reply(401, 'Wrong password');
    }
    failures = 0;
    const size = Number(req.headers['content-length']);
    if (!size) return reply(400, 'No video received');
    await postReel(req, decodeURIComponent(req.headers['x-caption'] || ''), size);
    reply(200, 'Posted to Instagram.');
  } catch (err) {
    reply(500, 'Failed: ' + err.message);
  }
});

server.requestTimeout = 0;
server.listen(PORT, () => console.log(`Running on port ${PORT}`));
