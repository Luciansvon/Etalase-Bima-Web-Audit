(() => {
const categoryNames = new Map([
  ["skill-ai", "Skill AI"],
  ["plugin", "Plugin"],
]);

const collection = document.querySelector("#koleksi");
const grid = document.querySelector("#kartu");
const search = document.querySelector("#cari");
const status = document.querySelector("#status");
const empty = document.querySelector("#hasil-kosong");
const emptyMessage = document.querySelector("#pesan-kosong");
const clearSearch = document.querySelector("#hapus-cari");
const filters = document.querySelectorAll("[data-filter]");
const categoryLinks = document.querySelectorAll("[data-nav]");
const navLinks = document.querySelectorAll(".site-nav [data-nav]");
const controls = document.querySelector("#controls");
if (![collection, grid, search, status, empty, emptyMessage, clearSearch, controls].every(Boolean)) return;
const detail = document.querySelector("#detail-karya");
const detailCover = detail?.querySelector(".detail-cover");
const detailCategory = detail?.querySelector(".detail-category");
const detailTitle = detail?.querySelector("#judul-detail");
const detailSummary = detail?.querySelector(".detail-summary");
const detailLink = detail?.querySelector(".detail-link");
const copyLink = detail?.querySelector("#salin-link-karya");
const copyStatus = detail?.querySelector("#status-link-karya");
const copyFallback = detail?.querySelector("#url-karya");
const canShowWork = typeof detail?.showModal === "function" &&
  [detailCover?.querySelector("img"), detailCategory, detailTitle, detailSummary, detailLink].every(Boolean);
const artwork = new Map();
let openId = null;

let activeCategory = "semua";

function normalizeSearch(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function setCover(cover, photo, alt = "") {
  const image = cover.querySelector("img");
  cover.hidden = !photo;
  image.alt = alt;
  if (photo) image.src = photo;
  else image.removeAttribute("src");
}

function setWorkLink(link, item) {
  link.hidden = !item.tautan;
  link.removeAttribute("aria-label");
  if (item.tautan) {
    link.href = item.tautan;
    link.textContent = item.aksi;
    if (item.aksiLabel) link.setAttribute("aria-label", item.aksiLabel);
  } else {
    link.removeAttribute("href");
  }
}

function showWork(id) {
  const work = artwork.get(id);
  if (!work || !canShowWork) return false;

  const {item, label, preview} = work;
  openId = id;
  detailCategory.textContent = label;
  detailTitle.textContent = item.judul;
  detailSummary.replaceChildren(item.detail.content.cloneNode(true));
  detail.classList.toggle("preview-detail", Boolean(item.foto));
  setCover(detailCover, item.foto, item.alt);
  setWorkLink(detailLink, item);
  if (copyStatus) copyStatus.textContent = "";
  if (copyFallback) copyFallback.hidden = true;
  if (!detail.open) {
    preview.focus({ preventScroll: true });
    detail.showModal();
  }
  detail.scrollTop = 0;
  return true;
}

if (copyLink && copyStatus && copyFallback) copyLink.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    copyStatus.textContent = "Tautan disalin.";
  } catch {
    copyFallback.value = window.location.href;
    copyFallback.hidden = false;
    copyFallback.focus();
    copyFallback.select();
    copyStatus.textContent = "Salin tautan dari kolom di bawah.";
  }
});

// Same backdrop behavior where the dialog closedby attribute is unavailable.
if (canShowWork && !("closedBy" in detail)) {
  let backed=false;
  const outside=event=>{
    const r=detail.getBoundingClientRect();
    return event.target===detail && (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom);
  };
  detail.addEventListener("pointerdown",event=>{backed=outside(event);});
  detail.addEventListener("click",event=>{if(backed&&outside(event))detail.close();backed=false;});
}
detail?.addEventListener("close", () => {
  const id = openId;
  openId = null;
  if (!id || window.location.hash !== `#karya-${id}`) return;
  if (history.state?.etalaseModal) {
    history.back();
  } else {
    history.replaceState(null, "", "#koleksi");
    selectCategory("semua");
  }
});

const cards = Array.from(grid.querySelectorAll(".work-card")).map((card) => {
  const title = card.querySelector(".card-title-link");
  const label = card.querySelector(".card-category")?.textContent.trim() || categoryNames.get(card.dataset.category) || "";
  const summary = card.querySelector(".card-summary")?.textContent.trim() || "";
  const proof = card.querySelector(".card-link");
  const image = card.querySelector(".card-cover img");
  const item = {
    id: card.id.slice("karya-".length),
    kategori: card.dataset.category,
    judul: title?.textContent.trim() || card.id,
    foto: image?.getAttribute("src"),
    alt: image?.alt,
    detail: card.querySelector(".card-detail-data"),
    tautan: proof?.getAttribute("href"),
    aksi: proof?.textContent.trim(),
    aksiLabel: proof?.getAttribute("aria-label"),
  };

  if (canShowWork && item.id && title && item.detail?.content) {
    artwork.set(item.id, {item, label, preview: title});
    title.setAttribute("aria-haspopup", "dialog");
    title.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState({etalaseModal: true}, "", title.getAttribute("href"));
      showWork(item.id);
    });
  }

  return {
    card,
    category: item.kategori,
    searchText: normalizeSearch([item.judul, summary, card.dataset.keywords, categoryNames.get(item.kategori)].join(" ")),
  };
});

function updateResults() {
  const query = normalizeSearch(search.value.trim());
  const terms = query.split(/\s+/).filter(Boolean);
  let visible = 0;

  for (const entry of cards) {
    const matchesCategory = activeCategory === "semua" || entry.category === activeCategory;
    const matchesSearch = terms.every((term) => entry.searchText.includes(term));
    entry.card.hidden = !matchesCategory || !matchesSearch;
    if (!entry.card.hidden) visible += 1;
  }

  grid.classList.toggle("bento-grid", visible >= 3 && activeCategory === "semua");
  grid.classList.toggle("plugin-catalog", visible >= 2 && activeCategory !== "semua");
  grid.classList.toggle("single-result", visible === 1);
  status.textContent = `${visible} karya`;
  empty.hidden = visible > 0;
  clearSearch.hidden = !query;
  emptyMessage.textContent = query ? "Nggak ada karya yang cocok. Coba kata lain atau hapus pencarian." : "Kategori ini belum berisi karya.";
}

function selectCategory(category) {
  activeCategory = category;
  for (const button of filters) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === activeCategory));
  }

  for (const link of navLinks) {
    if (link.dataset.nav === activeCategory) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }

  updateResults();
}

function readCategoryFromUrl() {
  const hash = window.location.hash.slice(1);
  if (hash.startsWith("karya-")) {
    const work = artwork.get(hash.slice(6));
    if (work) {
      if (!detail.open) {
        collection.scrollIntoView({ behavior: "instant", block: "start" });
        search.value = "";
        selectCategory(work.item.kategori);
      }
      showWork(work.item.id);
      return;
    }
  }
  if (detail?.open) {
    openId = null;
    detail.close();
  }
  if (categoryNames.has(hash)) selectCategory(hash);
  else if (!hash || hash === "koleksi") selectCategory("semua");
}

for (const button of filters) {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    const hash = category === "semua" ? "koleksi" : category;
    history.replaceState(null, "", `#${hash}`);
    selectCategory(category);
  });
}

for (const link of categoryLinks) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    search.value = "";
    selectCategory(link.dataset.nav);
    collection.focus({ preventScroll: true });
  });
}

search.addEventListener("input", updateResults);
clearSearch.addEventListener("click", () => {
  search.value = "";
  search.focus();
  updateResults();
});

window.addEventListener("hashchange", readCategoryFromUrl);
controls.hidden = false;
selectCategory("semua");
readCategoryFromUrl();

for (const link of document.querySelectorAll('a[href="#koleksi"]')) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    search.value = "";
    selectCategory("semua");
    collection.focus({preventScroll:true});
  });
}
})();
