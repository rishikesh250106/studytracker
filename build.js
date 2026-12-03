// Build step for Vercel (and local use).
// Copies the static site into dist/ and generates dist/config.js from environment
// variables, because Vercel does not inject env vars into plain HTML files.
//
//   Vercel:  set SUPABASE_URL and SUPABASE_ANON_KEY in Project Settings > Environment Variables
//   Local:   either export those two variables, or fill in config.js, then run `node build.js`
const fs = require('fs');
const path = require('path');

const pick = (...names) => {
  for (const n of names) if (process.env[n] && process.env[n].trim()) return process.env[n].trim();
  return '';
};

let url = pick('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'VITE_SUPABASE_URL');
let key = pick(
  'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY'
);

// Local fallback: read the values from config.js
if ((!url || !key) && fs.existsSync('config.js')) {
  const src = fs.readFileSync('config.js', 'utf8');
  url = url || (src.match(/SUPABASE_URL\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '';
  key = key || (src.match(/SUPABASE_ANON_KEY\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '';
}

function fail(msg) {
  console.error('\n[StudyFlow build] ' + msg + '\n');
  process.exit(1);
}

if (!url || !key || url.includes('YOUR_') || key.includes('YOUR_')) {
  fail(
    'Supabase is not configured.\n' +
    'Set these two environment variables (Vercel: Project Settings > Environment Variables):\n' +
    '  SUPABASE_URL       = https://xxxx.supabase.co\n' +
    '  SUPABASE_ANON_KEY  = your anon / publishable key\n' +
    'Then redeploy.'
  );
}
if (!/^https:\/\/.+/.test(url)) fail('SUPABASE_URL must start with https:// (got: ' + url + ')');
url = url.replace(/\/+$/, '').replace(/\/rest\/v1$/, '');

// Safety: never ship a service-role / secret key to the browser.
if (key.startsWith('sb_secret_')) fail('That is a SECRET key. Use the anon / publishable key instead.');
try {
  const parts = key.split('.');
  if (parts.length === 3) {
    const role = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()).role;
    if (role === 'service_role') fail('That is the service_role key. NEVER put it in a website. Use the anon key.');
  }
} catch (e) { /* not a JWT (new publishable key format) - fine */ }

const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'app.js', 'style.css']) fs.copyFileSync(f, path.join(out, f));
fs.writeFileSync(
  path.join(out, 'config.js'),
  'window.STUDYFLOW_CONFIG = ' + JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key }, null, 2) + ';\n'
);
console.log('[StudyFlow build] OK -> dist/ (Supabase project: ' + new URL(url).host + ')');
