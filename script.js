// @ts-nocheck
const searchBtn = document.getElementById("searchBtn");
const inputField = document.getElementById("inputField");
const labelInput = document.getElementById("labelInput");
const resultArea = document.getElementById("hasil");
const gridArea = document.getElementById("gridHasil");
const gridList = document.getElementById("gridList");
const linkList = document.getElementById("linkList");
const errorMsg = document.getElementById("error");
const loading = document.getElementById("loading");
const videoBox = document.getElementById("videoContainer");
const backBtn = document.getElementById("backBtn");
const tabs = document.querySelectorAll(".tab");

const API_BASE = "/api/am";

let mode = "link";

// ============================================
// FETCH API BAWAAN
// ============================================
async function fetchAPI(action, params = {}) {
  const url = new URL(API_BASE, location.origin);
  url.searchParams.set("action", action);
  Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));

  let res;
  try {
    res = await fetch(url, { cache: "no-store" });
  } catch (e) {
    throw new Error("Tidak bisa terhubung ke server. Cek internet, lalu coba lagi.");
  }
  let json = null;
  try { json = await res.json(); } catch (e) {}
  if (!res.ok || !json || !json.status) {
    throw new Error((json && json.message) || ("Server error (HTTP " + res.status + ")"));
  }
  return json.result;
}

// ============================================
// TAB SWITCHING
// ============================================
tabs.forEach(t => {
  t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    mode = t.dataset.mode;
    resetAll();

    searchBtn.innerText = "Cari";
    if (mode === "link") {
      labelInput.innerText = "Masukan url tiktok";
      inputField.placeholder = "https://vt.tiktok.com/...";
    } else if (mode === "song") {
      labelInput.innerText = "Ketik judul lagu / keyword";
      inputField.placeholder = "contoh: ku bukan superstar";
    }
  });
});

backBtn.addEventListener("click", () => {
  // Di mode lagu, "Kembali" menutup hasil saja dan daftar video tetap ada
  if (mode === "song" && gridList.children.length) {
    resetResult();
    gridList.querySelectorAll(".card.selected").forEach(c => c.classList.remove("selected"));
    gridArea.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    resetAll();
  }
});

// ============================================
// TOMBOL CARI
// ============================================
searchBtn.addEventListener("click", async () => {
  // Logika Link Video / Judul Lagu
  const val = inputField.value.trim();
  if (!val) { alert("Isi dulu cuy!"); return; }

  resetAll();
  loading.classList.remove("hidden");
  searchBtn.disabled = true;
  searchBtn.innerText = "Mencari...";

  try {
    if (mode === "link") {
      if (!val.includes("tiktok.com") && !val.startsWith("http")) { 
        alert("Bukan link TikTok yang valid!"); 
        return; 
      }
      await prosesLinkVideo(val);
    } else {
      await cariLagu(val);
    }
  } catch (e) {
    console.error(e);
    resultArea.classList.remove("hidden");
    errorMsg.classList.remove("hidden");
    errorMsg.innerText = "ERROR: " + e.message;
  } finally {
    loading.classList.add("hidden");
    searchBtn.disabled = false;
    searchBtn.innerText = "Cari";
  }
});

function resetResult() {
  resultArea.classList.add("hidden");
  errorMsg.classList.add("hidden");
  linkList.innerHTML = "";
  videoBox.innerHTML = "";
}

function resetAll() {
  resultArea.classList.add("hidden");
  gridArea.classList.add("hidden");
  errorMsg.classList.add("hidden");
  linkList.innerHTML = "";
  videoBox.innerHTML = "";
  gridList.innerHTML = "";
}

// ============================================
// FITUR 1: LINK VIDEO (AM Preset Finder)
// ============================================
async function prosesLinkVideo(url, keepGrid = false) {
  const data = await fetchAPI("ampreset", { url });
  
  if (!keepGrid) gridArea.classList.add("hidden");
  resultArea.classList.remove("hidden");

  tampilVideo(data.video);
  tampilPreset(data.presetLinks);
}

// ============================================
// FITUR 2: JUDUL LAGU (TikTok Search)
// ============================================
async function cariLagu(keyword) {
  const query = `preset ${keyword}`;
  const data = await fetchAPI("search", { q: query, count: 10 });
  
  const videos = data.videos;
  if (!videos || videos.length === 0) {
    throw new Error("Video tidak ditemukan.");
  }

  gridArea.classList.remove("hidden");
  gridList.innerHTML = "";

  videos.forEach(v => {
    const card = document.createElement("div");
    card.className = "card";

    const img = document.createElement("img");
    img.src = v.cover || "";
    img.loading = "lazy";
    card.appendChild(img);

    const overlay = document.createElement("div");
    overlay.className = "card-info";
    const user = v.author?.username || "unknown";
    overlay.innerHTML = `<span>@${user}</span><span>Putar</span>`;
    card.appendChild(overlay);

    card.addEventListener("click", async () => {
      if (gridList.classList.contains("busy")) return;
      gridList.querySelectorAll(".card.selected").forEach(c => c.classList.remove("selected"));
      card.classList.add("selected", "busy");
      gridList.classList.add("busy");
      resetResult();
      try {
        // keepGrid: daftar video tetap tampil, hasil muncul di atasnya
        await prosesLinkVideo(v.url, true);
        resultArea.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (err) {
        card.classList.remove("selected");
        alert("Gagal ambil preset: " + err.message);
      } finally {
        card.classList.remove("busy");
        gridList.classList.remove("busy");
      }
    });
    
    gridList.appendChild(card);
  });
}

// ============================================
// TAMPILKAN VIDEO PLAYER
// ============================================
function tampilVideo(v) {
  if (!v || !v.playUrl) return;

  const video = document.createElement("video");
  video.src = v.playUrl;
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.poster = v.cover || "";
  video.style.width = "100%";
  video.style.borderRadius = "8px";
  video.style.border = "2px solid black";
  video.style.background = "black";
  
  videoBox.appendChild(video);

  const info = document.createElement("p");
  info.innerText = `@${v.author || 'unknown'} • Like ${v.stats?.likes || 0} • Komen ${v.stats?.comments || 0}`;
  info.style.fontSize = "12px";
  info.style.color = "#555";
  info.style.marginTop = "8px";
  info.style.textAlign = "center";
  videoBox.appendChild(info);
}

// ============================================
// TAMPILKAN LIST PRESET
// ============================================
function tampilPreset(links) {
  resultArea.classList.remove("hidden");
  
  if (!links || links.length === 0) {
    errorMsg.classList.remove("hidden");
    errorMsg.innerText = "Preset tidak ditemukan di video ini.";
    return;
  }

  links.forEach(item => {
    const li = document.createElement("li");
    const lowType = item.type?.toLowerCase() || "";
    const lowUrl = item.url.toLowerCase();

    let label = "Link";
    let href = item.url;
    let kelas = "";

    if (lowType.includes("xml") || lowUrl.includes("drive.google")) {
      label = "File XML (Drive)";
      href = ubahDrive(item.url);
      kelas = "drive";
    } else if (lowType.includes("5mb") || lowUrl.includes("alightcreative")) {
      label = "5mb.app";
    }

    if (kelas) li.classList.add(kelas);

    const spanLabel = document.createElement("span");
    spanLabel.className = "link-label";
    spanLabel.innerText = `${label} ${item.size ? `(${item.size})` : ''}`;
    li.appendChild(spanLabel);

    if (item.title) {
      const titleEl = document.createElement("div");
      titleEl.innerText = item.title;
      titleEl.style.fontWeight = "bold";
      titleEl.style.marginBottom = "4px";
      li.appendChild(titleEl);
    }

    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.innerText = item.url;
    li.appendChild(a);

    if (item.detail) {
      const detailEl = document.createElement("div");
      detailEl.innerText = `Sumber: ${item.detail}`;
      detailEl.style.fontSize = "10px";
      detailEl.style.color = "#666";
      detailEl.style.marginTop = "4px";
      li.appendChild(detailEl);
    }

    if (lowUrl.includes("drive.google")) {
      const btn = document.createElement("a");
      btn.href = href;
      btn.target = "_blank";
      btn.rel = "noopener noreferrer";
      btn.className = "btn-download";
      btn.innerText = "Download XML";
      li.appendChild(document.createElement("br"));
      li.appendChild(btn);
    }

    linkList.appendChild(li);
  });
}

// ============================================
// KONVERSI LINK GOOGLE DRIVE
// ============================================
function ubahDrive(url) {
  let id = null;
  const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) id = m1[1];
  if (!id) {
    const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m2) id = m2[1];
  }
  if (id) return `https://drive.google.com/uc?export=download&id=${id}`;
  return url;
}

inputField.addEventListener("keypress", e => {
  if (e.key === "Enter") searchBtn.click();
});