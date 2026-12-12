import fs from 'node:fs';
import zlib from 'node:zlib';

const PWD_ID = process.env.QUARK_PWD || '5c74d48f8a36';
const ROOT = '苹果 IOS 软件';
const H = {
  'content-type': 'application/json',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
  origin: 'https://pan.quark.cn',
  referer: 'https://pan.quark.cn/',
};

const tok = await (await fetch('https://drive-pc.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc', {
  method: 'POST', headers: H, body: JSON.stringify({ pwd_id: PWD_ID, passcode: '' }),
})).json();
const stoken = tok?.data?.stoken;
if (!stoken) { console.error('no stoken', JSON.stringify(tok).slice(0, 200)); process.exit(1); }

const files = [];
async function ls(fid, path) {
  let page = 1;
  for (;;) {
    const u = `https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?pr=ucpro&fr=pc&pwd_id=${PWD_ID}&stoken=${encodeURIComponent(stoken)}&pdir_fid=${fid}&force=0&_page=${page}&_size=200&_fetch_total=1&_sort=file_type:asc,updated_at:desc`;
    const r = await (await fetch(u, { headers: H })).json();
    const list = r?.data?.list || [];
    for (const f of list) {
      const p = path + '/' + f.file_name;
      if (f.file_type === 0) await ls(f.fid, p);
      else files.push({ name: f.file_name, path: p, size: f.size });
    }
    const total = r?.metadata?._total || 0;
    if (page * 200 >= total || !list.length) break;
    page++;
  }
}

// 找根目录
const rootResp = await (await fetch(`https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?pr=ucpro&fr=pc&pwd_id=${PWD_ID}&stoken=${encodeURIComponent(stoken)}&pdir_fid=0&force=0&_page=1&_size=50&_fetch_total=1`, { headers: H })).json();
const rootDir = (rootResp?.data?.list || []).find(x => x.file_name === ROOT);
if (!rootDir) { console.error('root not found'); process.exit(1); }
await ls(rootDir.fid, ROOT);

function kindOf(cat, name) {
  const t = (cat + ' ' + name).toLowerCase();
  if (/签名|证书|自签|越狱|巨魔|trollstore|降级|砸壳|文件管理|插件|注入|dylib/.test(t)) return 'tool';
  if (/游戏|game|gta|赛车|塔防|射击|rpg|模拟器|我的世界|红警|暗黑|植物/.test(t)) return 'game';
  if (/影视|电影|追剧|播放器|直播|视频|音乐|听书|小说|漫画|短剧|动漫|tv/.test(t)) return 'media';
  if (/微信|qq|社交|多开|分身|增强|外挂|定位|红包/.test(t)) return 'social';
  if (/相机|修图|摄影|剪辑|抠图|滤镜|壁纸|美化/.test(t)) return 'photo';
  if (/办公|效率|笔记|扫描|翻译|工具|助手|文件|下载/.test(t)) return 'util';
  return 'other';
}
const PRICE = { tool: 9.9, game: 8, social: 6, photo: 5, media: 4, util: 4, other: 3 };

const rows = [];
for (const f of files) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (!['ipa', 'zip', 'deb', 'dylib', 'tipa'].includes(ext)) continue;
  const seg = f.path.split('/');
  const cat = seg.length > 2 ? seg[1] : '合集';
  const base = f.name.replace(/\.[^.]+$/, '');
  const c = ext === 'ipa' ? 'ok' : (ext === 'zip' ? 'ok' : 'no');
  const k = kindOf(cat, base);
  rows.push([base.slice(0, 22), `${cat} · ${ext.toUpperCase()}${ext === 'zip' ? '（需解压）' : ''}`.slice(0, 24), f.path, c, cat.slice(0, 10), k, PRICE[k]]);
}
rows.sort((a, b) => (a[3] === b[3] ? 0 : a[3] === 'no' ? 1 : -1));

const tools = [
  ['AirSign 本机签名', 'ok', '中文 IPA 签名安装工具，不用电脑，自带无线配对。', 'https://github.com/'],
  ['SideStore / SideInstaller', 'ok', '用你自己的 Apple ID 自签，iOS 27 上最稳的路子。', 'https://sideinstaller.net/install.html'],
  ['Swipt 跳过开屏广告', 'ok', '自动点掉 App 开屏广告的跳过按钮，需配对 + 回环 VPN。', 'https://github.com/swipt-automation/swipt/releases'],
  ['AdGuard DNS', 'ok', '系统级 DNS 去广告，拦截穿山甲/广点通等广告 SDK 域名。', 'https://adguard-dns.io/'],
  ['LiveContainer', 'ok', '免签名跑 IPA，配合 SideStore 使用。', 'https://github.com/LiveContainer/LiveContainer'],
];

const payload = JSON.stringify({ r: rows, t: tools, k: { game: '游戏', tool: '签名/工具', social: '社交增强', photo: '影像美化', media: '影音阅读', util: '效率工具', other: '通用' }, q: `https://pan.quark.cn/s/${PWD_ID}` });
const b64 = zlib.gzipSync(Buffer.from(payload), { level: 9 }).toString('base64');
fs.writeFileSync('data.txt', b64);
console.log('files', files.length, 'rows', rows.length, 'b64', b64.length);
