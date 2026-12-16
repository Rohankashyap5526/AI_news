const $ = id => document.getElementById(id);
const PAGE_SIZE = 12;
const STORAGE = { bookmarks: "ai-pulse-bookmarks", history: "ai-pulse-history", theme: "ai-pulse-theme" };
let articles = [], category = "All", date = "all", sort = "newest", page = 1, savedOnly = false;

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const readStore = key => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
const writeStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
const bookmarks = () => readStore(STORAGE.bookmarks);
const topic = article => {
  const text = ((article.title || "") + " " + (article.source || "")).toLowerCase();
  if (/anthropic|claude/.test(text)) return "Anthropic";
  if (/openai|chatgpt|gpt/.test(text)) return "OpenAI";
  if (/google|deepmind|gemini/.test(text)) return "Google";
  if (/machine learning|neural network|deep learning/.test(text)) return "Machine Learning";
  return "AI";
};
function storyId(article) {
  let hash = 2166136261;
  for (const char of (article.link || article.title || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}
function safeImage(article) {
  try { const url = new URL(article.image || ""); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; }
  catch { return ""; }
}
function summaryFor(article) {
  const summary = (article.summary || "").trim();
  return !summary || summary.toLowerCase() === (article.title || "").toLowerCase()
    ? "Open the original report for the full story, context and details." : summary;
}
const publishedLabel = article => article.published || article.date || "Recent";
const isSaved = article => bookmarks().includes(storyId(article));
const readMinutes = article => Math.max(1, Math.ceil(((article.summary || "") + " " + (article.title || "")).trim().split(/\\s+/).length / 220)) + " MIN READ";
function imageMarkup(article) {
  const src = safeImage(article);
  return '<div class="story-image ' + (src ? "" : "image-fallback") + '">' +
    (src ? '<img src="' + esc(src) + '" alt="Image accompanying ' + esc(article.title) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove();this.parentElement.classList.add(\'image-fallback\')">' : '<span class="image-placeholder">AI PULSE ✳</span>') +
    '<span class="image-credit">' + (src ? "SOURCE IMAGE" : "AI PULSE") + '</span></div>';
}
const storyUrl = article => "article.html?id=" + encodeURIComponent(storyId(article));
function metaMarkup(article) {
  return '<div class="meta"><span>' + esc(article.source || "AI News") + '</span><i class="source-dot"></i><span>' + esc(publishedLabel(article)) + '</span></div>';
}
function storyActions(article) {
  const id = storyId(article), saved = isSaved(article);
  return '<div class="story-actions"><button class="text-action bookmark-action ' + (saved ? "is-saved" : "") + '" data-bookmark="' + id + '" aria-pressed="' + saved + '">' + (saved ? "★ Saved" : "☆ Save") + '</button><button class="text-action" data-share="' + id + '">↗ Share</button></div>';
}
function card(article) {
  return '<article class="card">' + imageMarkup(article) + '<div class="card-copy"><div class="card-topline"><span class="topic-pill">' + esc(topic(article).toUpperCase()) + '</span><span class="reading-time">' + readMinutes(article) + '</span></div><h3>' + esc(article.title) + '</h3><p>' + esc(summaryFor(article)) + '</p><div class="card-bottom">' + metaMarkup(article) + '<a class="read-link" href="' + esc(storyUrl(article)) + '">Read story <span>↗</span></a>' + storyActions(article) + '</div></div></article>';
}
function filteredArticles() {
  const query = $("search").value.trim().toLowerCase();
  let list = articles.filter(article =>
    (!savedOnly || isSaved(article)) &&
    (category === "All" || topic(article) === category) &&
    (date === "all" || article.date === date) &&
    [article.title, article.summary, article.source].join(" ").toLowerCase().includes(query)
  );
  list.sort((a, b) => {
    if (sort === "title") return (a.title || "").localeCompare(b.title || "");
    const parseDate = value => { const normalized = String(value || "").replace(" IST", "+05:30").replace(" ", "T"); const parsed = Date.parse(normalized); return Number.isFinite(parsed) ? parsed : 0; };\n    const left = parseDate(a.published), right = parseDate(b.published);
    return sort === "oldest" ? left - right : right - left;
  });
  return list;
}
function render() {
  const list = filteredArticles();
  $("result").textContent = list.length + (savedOnly ? " SAVED STORIES" : " STORIES FOUND");
  $("savedFilter").classList.toggle("active", savedOnly);
  $("savedFilter").textContent = "Saved (" + bookmarks().length + ")";
  $("empty").hidden = !!list.length;
  if (!list.length) {
    $("pagination").innerHTML = ""; $("featured").innerHTML = ""; $("grid").innerHTML = "";
    $("emptyTitle").textContent = savedOnly ? "No saved stories yet" : "No matching stories";
    $("emptyText").textContent = savedOnly ? "Save an article with the ☆ Save control and it will appear here." : "Try another keyword or clear your filters.";
    return;
  }
  const pages = Math.ceil(list.length / PAGE_SIZE);
  page = Math.min(page, pages);
  const visible = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const featured = visible[0];
  $("featured").innerHTML = '<article class="feature">' + imageMarkup(featured) + '<div class="feature-copy"><span class="tag">✦ FEATURED STORY · ' + esc(topic(featured).toUpperCase()) + '</span><h3>' + esc(featured.title) + '</h3><p>' + esc(summaryFor(featured)) + '</p>' + metaMarkup(featured) + '<a class="read-link" href="' + esc(storyUrl(featured)) + '">Read story <span>↗</span></a>' + storyActions(featured) + '</div></article>';
  $("grid").innerHTML = visible.slice(1).map(card).join("");
  $("pagination").innerHTML = pages > 1
    ? '<button data-page="prev" ' + (page === 1 ? "disabled" : "") + '>← Previous</button><span>PAGE ' + page + ' OF ' + pages + '</span><button data-page="next" ' + (page === pages ? "disabled" : "") + '>Next →</button>' : "";
  renderHistory();
}
function renderHistory() {
  const history = readStore(STORAGE.history).filter(item => item && item.id).slice(0, 4);
  const section = $("recentSection");
  if (!history.length) { section.hidden = true; return; }
  section.hidden = false;
  $("recentList").innerHTML = history.map(item => {
    const article = articles.find(candidate => storyId(candidate) === item.id);
    return article ? '<a class="recent-item" href="' + esc(storyUrl(article)) + '"><span>' + esc(article.title) + '</span><small>' + esc(article.source || "AI News") + '</small></a>' : "";
  }).join("");
  if (!$("recentList").innerHTML.trim()) section.hidden = true;
}
function toggleBookmark(id) {
  const current = bookmarks();
  writeStore(STORAGE.bookmarks, current.includes(id) ? current.filter(item => item !== id) : [id, ...current]);
  render();
}
async function shareStory(id) {
  const article = articles.find(item => storyId(item) === id);
  if (!article) return;
  const url = new URL(storyUrl(article), location.href).href;
  try {
    if (navigator.share) await navigator.share({ title: article.title, text: summaryFor(article), url });
    else if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
      announce("Story link copied.");
    } else announce("Copy this link: " + url);
  } catch (error) { if (error.name !== "AbortError") announce("Unable to share this story."); }
}
let noticeTimer;
function announce(message) {
  const node = $("toast"); node.textContent = message; node.classList.add("show");
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => node.classList.remove("show"), 2600);
}
function setTheme(light) {
  document.body.classList.toggle("light", light);
  $("themeToggle").textContent = light ? "☾" : "☼";
  localStorage.setItem(STORAGE.theme, light ? "light" : "dark");
}
async function loadNews() {
  $("grid").innerHTML = '<div class="loading">Gathering the latest AI signals…</div>';
  try {
    const response = await fetch("./news/index.json", { cache: "no-store" });
    if (!response.ok) throw new Error("News index unavailable");
    const data = await response.json();
    articles = (data.articles || []).filter(item => item && item.title && item.link);
    $("count").textContent = articles.length;
    $("sources").textContent = new Set(articles.map(item => item.source).filter(Boolean)).size;
    const generated = data.generated_at ? new Date(data.generated_at) : null;
    $("updated").textContent = generated && !isNaN(generated) ? generated.toLocaleTimeString("en-IN", {hour:"2-digit", minute:"2-digit"}) : "—";
    $("days").textContent = new Set(articles.map(item => item.date).filter(Boolean)).size;
    const dates = [...new Set(articles.map(item => item.date).filter(Boolean))].sort().reverse();
    $("date").innerHTML = '<option value="all">All dates</option>' + dates.map(value =>
      '<option value="' + esc(value) + '">' + esc(new Date(value + "T00:00:00").toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric"})) + '</option>'
    ).join("");
    $("lastUpdatedLabel").textContent = generated && !isNaN(generated) ? "Updated " + generated.toLocaleString("en-IN", {dateStyle:"medium", timeStyle:"short"}) : "Latest archive";
    render();
  } catch (error) {
    $("grid").innerHTML = '<div class="loading">The news feed could not be loaded. Check your connection and try again.</div>';
    $("result").textContent = "NEWS FEED UNAVAILABLE";
    console.error(error);
  }
}
document.querySelectorAll("[data-cat]").forEach(button => button.addEventListener("click", () => {
  category = button.dataset.cat; savedOnly = false; page = 1;
  document.querySelectorAll("[data-cat]").forEach(item => item.classList.toggle("active", item === button));
  render();
}));
$("savedFilter").addEventListener("click", () => { savedOnly = !savedOnly; page = 1; document.querySelectorAll("[data-cat]").forEach(item => item.classList.toggle("active", item.dataset.cat === "All" && !savedOnly)); render(); });
$("search").addEventListener("input", () => { page = 1; render(); });
$("date").addEventListener("change", event => { date = event.target.value; page = 1; render(); });
$("sort").addEventListener("change", event => { sort = event.target.value; page = 1; render(); });
$("themeToggle").addEventListener("click", () => setTheme(!document.body.classList.contains("light")));
$("refreshNews").addEventListener("click", loadNews);
$("clearFilters").addEventListener("click", () => {
  category = "All"; date = "all"; sort = "newest"; savedOnly = false; page = 1;
  $("search").value = ""; $("date").value = "all"; $("sort").value = "newest";
  document.querySelectorAll("[data-cat]").forEach(item => item.classList.toggle("active", item.dataset.cat === "All"));
  render();
});
document.addEventListener("click", event => {
  const bookmark = event.target.closest("[data-bookmark]");
  const share = event.target.closest("[data-share]");
  if (bookmark) toggleBookmark(bookmark.dataset.bookmark);
  if (share) shareStory(share.dataset.share);
});
document.addEventListener("keydown", event => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { event.preventDefault(); $("search").focus(); }
  if (event.key.toLowerCase() === "b" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { savedOnly = !savedOnly; page = 1; render(); }
  if (event.key === "Escape" && document.activeElement === $("search")) { $("search").value = ""; page = 1; render(); $("search").blur(); }
});
$("pagination").addEventListener("click", event => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  page += button.dataset.page === "next" ? 1 : -1; render(); $("latest").scrollIntoView({behavior:"smooth"});
});
$("year").textContent = new Date().getFullYear();
$("today").textContent = new Date().toLocaleDateString("en-IN", {weekday:"long", day:"numeric", month:"long"}).toUpperCase();
setTheme(localStorage.getItem(STORAGE.theme) === "light");
loadNews();
