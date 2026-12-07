// Proxy untuk Alight Motion Finder (Vercel Serverless Function).
// Browser memanggil /api/am di domain sendiri, jadi tidak kena CORS / "Failed to fetch".
// Urutan: 1) API lama (synoxcloud), 2) cadangan lewat tikwm + ambil link preset dari caption/komentar.

const PRIMARY = process.env.AM_API_BASE || "https://api.synoxcloud.xyz";
const PRIMARY_KEY = process.env.AM_API_KEY || "FREE";
const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36";

async function getJSON(url, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": UA, accept: "application/json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// ---------- jalur utama ----------
async function viaPrimary(action, q) {
  const path = action === "search" ? "/search/tiktok" : "/search/ampreset";
  const u = new URL(PRIMARY + path);
  Object.keys(q).forEach(k => u.searchParams.set(k, q[k]));
  u.searchParams.set("apikey", PRIMARY_KEY);
  const j = await getJSON(u.toString());
  if (!j || !j.status) throw new Error((j && j.message) || "API utama menolak");
  return j.result;
}

// ---------- jalur cadangan ----------
const URL_RE = /https?:\/\/[^\s"'<>)\]]+/gi;

function klasifikasi(url) {
  const l = url.toLowerCase();
  if (l.includes("drive.google")) return "xml";
  if (l.includes("alightcreative") || l.includes("alight.link") || l.includes("5mb.app") || l.includes("alightmotion")) return "5mb";
  return null;
}

function ambilLink(teks, sumber, out, seen) {
  (String(teks || "").match(URL_RE) || []).forEach(u => {
    u = u.replace(/[.,;!?]+$/, "");
    const type = klasifikasi(u);
    if (!type || seen.has(u)) return;
    seen.add(u);
    out.push({ type, url: u, detail: sumber });
  });
}

async function viaTikwm(action, q) {
  if (action === "search") {
    const u = "https://www.tikwm.com/api/feed/search?keywords=" + encodeURIComponent(q.q) + "&count=" + (q.count || 10);
    const j = await getJSON(u);
    if (!j || j.code !== 0) throw new Error((j && j.msg) || "Pencarian cadangan gagal");
    const videos = (j.data && j.data.videos || []).map(v => ({
      cover: v.cover || v.origin_cover || "",
      url: "https://www.tiktok.com/@" + ((v.author && v.author.unique_id) || "_") + "/video/" + (v.video_id || v.id),
      author: { username: v.author && v.author.unique_id }
    }));
    return { videos };
  }

  const j = await getJSON("https://www.tikwm.com/api/?hd=1&url=" + encodeURIComponent(q.url));
  if (!j || j.code !== 0 || !j.data) throw new Error((j && j.msg) || "Video tidak ditemukan");
  const d = j.data;
  const links = [], seen = new Set();
  ambilLink(d.title, "Caption video", links, seen);
  try {
    const c = await getJSON("https://www.tikwm.com/api/comment/list/?count=30&url=" + encodeURIComponent(q.url), 8000);
    ((c && c.data && c.data.comments) || []).forEach(x => ambilLink(x.text, "Komentar", links, seen));
  } catch (e) { /* komentar opsional */ }

  return {
    video: {
      playUrl: d.hdplay || d.play,
      cover: d.cover,
      author: d.author && (d.author.unique_id || d.author.nickname),
      stats: { likes: d.digg_count, comments: d.comment_count }
    },
    presetLinks: links
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const { action, url, q, count } = req.query || {};

  if (action !== "ampreset" && action !== "search") {
    return res.status(400).json({ status: false, message: "action tidak dikenal" });
  }
  if (action === "ampreset" && !/^https?:\/\//i.test(url || "")) {
    return res.status(400).json({ status: false, message: "Link TikTok tidak valid" });
  }
  if (action === "search" && !(q || "").trim()) {
    return res.status(400).json({ status: false, message: "Kata kunci kosong" });
  }

  const params = action === "search" ? { q, count: count || 10 } : { url };
  const errs = [];

  for (const fn of [viaPrimary, viaTikwm]) {
    try {
      const result = await fn(action, params);
      return res.status(200).json({ status: true, result });
    } catch (e) {
      errs.push(e && e.message ? e.message : String(e));
    }
  }
  return res.status(502).json({
    status: false,
    message: "Semua sumber gagal (" + errs.join(" | ") + "). Coba lagi sebentar."
  });
};
