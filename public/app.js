const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog"),
  icon = (n) => `<i data-lucide="${n}"></i>`;
const cats = ["Film", "Dizi", "Müzik"],
  skills = [
    "Karma",
    "Dinleme",
    "Boşluk doldurma",
    "Çeviri",
    "Kelime bilgisi",
    "Gramer",
    "Cümle kurma",
  ],
  kinds = ["solo", "quick", "private"],
  modes = ["Tek Oyunculu", "Hızlı Eşleşme", "Arkadaşlarla"],
  pages = ["Ana Sayfa", "Keşfet", "Sıralama", "Gelişimim"];
let profile = JSON.parse(localStorage.clip || "null") || {
  name: "Oyuncu" + Math.floor(1000 + Math.random() * 9000),
  history: [],
  notes: [],
};
let page = 0,
  filter = 0,
  ws,
  q,
  choice,
  clock,
  sound = new Audio(),
  summary = [],
  toastId,
  activeName;
const save = () => (localStorage.clip = JSON.stringify(profile));
save();
function icons() {
  lucide.createIcons();
}
function toast(t) {
  if (modal.open) {
    let el =
      modal.querySelector("output") ||
      modal.appendChild(document.createElement("output"));
    el.textContent = t;
    return;
  }
  $("aside").textContent = t;
  clearTimeout(toastId);
  toastId = setTimeout(() => ($("aside").textContent = ""), 3500);
}
function pop(title, body) {
  modal.innerHTML = `<div class="row"><h2>${title}</h2><button aria-label="Kapat" onclick="closeModal()">${icon("x")}</button></div>${body}`;
  modal.showModal();
  icons();
}
function account() {
  let days = new Set(
      profile.history.map((x) => new Date(x.date).toDateString()),
    ),
    d = new Date(),
    streak = 0;
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  $("#account").innerHTML =
    `<button class="balance" onclick="edit()" title="Jetonların">${coin()} ${profile.coins}</button><button class="fire" title="Günlük seri" onclick="go(3)">${icon("flame")}${streak}</button><button aria-label="Profil" onclick="edit()">${avatar(profile.avatar)}${icon("chevron-down")}</button>`;
}
const titles = [
    "Interstellar",
    "La Casa de Papel",
    "Taylor Swift",
    "Inception",
    "Stranger Things",
    "The Weeknd",
    "Titanic",
    "Squid Game",
    "Billie Eilish",
    "Dune",
    "Wednesday",
    "Bruno Mars",
    "The Matrix",
    "Bridgerton",
    "Ariana Grande",
    "Don’t Look Up",
    "The White Lotus",
    "Bad Bunny",
    "Friends",
    "How I Met Your Mother",
    "Game of Thrones",
    "Breaking Bad",
    "Prison Break",
    "Lost",
    "The Walking Dead",
    "Sherlock",
    "Peaky Blinders",
    "Harry Potter ve Felsefe Taşı",
    "Yüzüklerin Efendisi: Yüzük Kardeşliği",
    "Avatar",
    "The Dark Knight",
    "Evde Tek Başına",
    "Karayip Korsanları: Siyah İnci’nin Laneti",
    "Michael Jackson",
    "Eminem",
    "Rihanna",
    "Shakira",
    "Adele",
    "Ed Sheeran",
    "Justin Bieber",
    "Lady Gaga",
  ],
  atlas = [0, -1, -1, 4, 1, -1, 5, 2, -1, 6, 3, -1, 8, 7, -1, 9, 10, -1],
  netflix = {
    1: 80192098,
    4: 80057281,
    7: 81040344,
    10: 81231974,
    13: 80232398,
    15: 81252357,
  },
  order = [
    18, 0, 8, 4, 27, 33, 21, 7, 1, 3, 2, 10, 9, 5, 6, 13, 12, 11, 15, 16, 14,
    17, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39,
    40,
  ];
const category = (i) => (i < 18 ? i % 3 : i < 27 ? 1 : i < 33 ? 0 : 2);
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
const aliases = {
  0: "Yıldızlararası",
  1: "Money Heist",
  3: "Başlangıç",
  27: "Harry Potter and the Philosophers Stone Sorcerers Stone",
  28: "The Lord of the Rings The Fellowship of the Ring",
  30: "Kara Şövalye",
  31: "Home Alone",
  32: "Pirates of the Caribbean The Curse of the Black Pearl",
};
let combo = 0,
  winnings = 0,
  audioCtx,
  avatarDraft = 0,
  matchTimer,
  rankDays = 7,
  rankMode = "all",
  statDays = 7,
  rankRows = [],
  statTab = 0;
profile.avatar ??= 0;
profile.coins ??= 0;
const xp = () => profile.history.reduce((s, h) => s + h.score, 0);
const level = () => 1 + Math.floor(xp() / 200);
const avatar = (id = 0) =>
  id === 9
    ? '<b class="avatar penguin"></b>'
    :
  `<b class="avatar" style="background-position:${(id % 3) * 50}% ${Math.floor(id / 3) * 50}%"></b>`;
const coin = () => '<i class="coin">C</i>';
function tone(notes) {
  if (profile.mute || !audioCtx) return;
  notes.forEach((f, i) => {
    const osc = audioCtx.createOscillator(),
      g = audioCtx.createGain(),
      t = audioCtx.currentTime + i * 0.083;
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.054, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
}
document.addEventListener(
  "click",
  (e) => {
    if (!profile.mute && window.AudioContext) {
      audioCtx ??= new AudioContext();
      if (audioCtx.state === "suspended") audioCtx.resume();
      if (e.target.closest("button") && !e.target.closest(".scene"))
        tone([450]);
    }
  },
  true,
);
function shower(big = false) {
  if (
    profile.motionOff ||
    matchMedia("(prefers-reduced-motion:reduce)").matches
  )
    return;
  for (let i = 0; i < (big ? 32 : 14); i++) {
    const el = document.createElement("span");
    el.className = "drop";
    el.innerHTML = i % 3 ? coin() : "✦";
    document.body.append(el);
    el.style.left = Math.random() * 98 + "vw";
    el.animate(
      [
        { transform: "translateY(-5vh) rotateY(0)" },
        { transform: "translateY(110vh) rotateY(800deg)", opacity: 0.4 },
      ],
      {
        duration: 950 + Math.random() * 740,
        delay: Math.random() * 350,
        easing: "ease-in",
      },
    ).onfinish = () => el.remove();
  }
}
function reward(ok) {
  combo = ok ? combo + 1 : 0;
  const gain = ok ? 5 + Math.min(5, combo - 1) : 0;
  winnings += gain;
  if (ok) {
    tone(combo >= 3 ? [523, 659, 784, 1047, 1319] : [659, 880, 1109]);
    shower(combo >= 3);
  } else tone([277, 196]);
  return ok
    ? `<div class="reward">${coin()} +${gain} jeton ${combo > 1 ? icon("flame") + " " + combo + " doğru seri!" : ""}</div>`
    : "";
}
function edit() {
  if (ws) return toast("Profilini oyun bitince düzenleyebilirsin.");
  avatarDraft = profile.avatar;
  pop(
    "Oyuncu profili",
    `<form onsubmit="event.preventDefault();rename()"><div class="identity"><div id="preview">${avatar(profile.avatar)}</div><div>Seviye ${level()} · ${xp()} XP<progress value="${xp() % 200}" max="200"></progress><div class="balance">${coin()} ${profile.coins} jeton</div></div></div>
 <div class="choices">${Array.from({ length: 10 }, (_, i) => `<button type="button" aria-label="Avatar ${i + 1}" aria-pressed="${i === profile.avatar}" onclick="pick(${i})">${avatar(i)}</button>`).join("")}</div>
 <label>Oyuncu adı<input id="nickname" maxlength="20" required value="${profile.name}"></label>
 <label class="toggle">Oyun ses efektleri<input id="fx" type="checkbox" ${profile.mute ? "" : "checked"}></label>
 <label class="toggle">Hareket efektleri<input id="motion" type="checkbox" ${profile.motionOff ? "" : "checked"}></label>
 <button class="primary full">Kaydet</button></form>`,
  );
}
function pick(i) {
  avatarDraft = i;
  $("#preview").innerHTML = avatar(i);
  document
    .querySelectorAll(".choices button")
    .forEach((b, j) => b.setAttribute("aria-pressed", j === i));
}
function home() {
  main.innerHTML = `<section class="hero"><div class="eyebrow">${icon("clapperboard")} ÖNE ÇIKAN DİZİ</div><h1>La Casa de Papel</h1><p>Madrid’de bir soygun, 10 soru, 20 saniye.<br> İpuçlarını İngilizce dinle, doğru cevabı bul.</p><div class="actions"><button class="primary" onclick="connect('solo',1)">${icon("play")} Hemen Oyna</button><button class="secondary" onclick="join()">${icon("door-open")} Odaya Katıl</button></div></section>
<div class="row heading"><h2>Oyun Modları</h2><button class="create" onclick="setup(2)">${icon("plus")} Oda Kur</button></div><section class="modes">${modes.map((m, j) => `<button class="mode m${j}" onclick="setup(${j})"><b>${m}</b><small>${["Tek başına pratik yap.", "Rastgele bir rakiple yarış.", "Özel oda kur, birlikte oyna."][j]}</small><em>${["Başla", "Rakip bul", "Oda kur"][j]} ${icon("arrow-right")}</em><div></div></button>`).join("")}</section>
<div class="row heading"><h2>Popüler İçerikler</h2><button onclick="go(1)">Tümünü gör ${icon("chevron-right")}</button></div><section class="grid"></section>`;
}
function cover(i) {
  if (i === 1) return '<div class="art heist"></div>';
  if (i >= 18 && i < 33)
    return `<div class="art still more"><div style="background-position:${((i - 18) % 3) * 50}% ${Math.floor((i - 18) / 3) * 25}%"></div></div>`;
  if (category(i) === 2)
    return `<div class="art artist" style="background-image:url(/${i}.${[2, 35].includes(i) ? "png" : "jpg"})"></div>`;
  const n = atlas[i];
  return `<div class="art still"><div style="background-position:${(n % 3) * 50}% ${(Math.floor(n / 3) * 100) / 3}%"></div></div>`;
}
function catalog(f = 0, remember = true) {
  filter = f;
  if (page)
    $(".filters").innerHTML = ["Tümü", "Filmler", "Diziler", "Sanatçılar"]
      .map(
        (c, i) =>
          `<button class="${i === f ? "primary" : "secondary"}" onclick="catalog(${i})">${c}</button>`,
      )
      .join("");
  const term = $("#find")?.value.toLowerCase().trim() || "";
  if (page === 1 && remember)
    writeRoute({ ...currentRoute, filter: f, search: $("#find").value }, true);
  const ids = (page ? order : order.slice(0, 8)).filter(
    (i) =>
      (!f || category(i) === f - 1) &&
      normalize(titles[i] + (aliases[i] || "")).includes(normalize(term)),
  );
  $(".grid").innerHTML =
    ids
      .map(
        (i) =>
          `<button class="cover" onclick="setup(-1,${i})">${cover(i)}<small>${icon(["clapperboard", "tv", "music"][category(i)])}${cats[category(i)]}</small><b>${titles[i]}</b></button>`,
      )
      .join("") || "<p>İçerik bulunamadı.</p>";
  icons();
}
function setup(k, source = -1, skill = 0) {
  navigate({ ...baseRoute(), setup: { kind: Math.max(k, 0), source, skill } });
}
function showSetup({ kind, source, skill }) {
  pop(
    source >= 0 ? titles[source] : modes[kind],
    `<div id="setupArt"></div><label>Oyun modu<select id="kind" onchange="describe();rememberSetup()">${options(modes, kind)}</select></label><label>İçerik<select id="source" onchange="describe();rememberSetup()"><option value="-1">Rastgele içerikler</option>${options(titles, source)}</select></label><label>Beceri<select id="skill" onchange="rememberSetup()">${options(skills, skill)}</select></label><p id="desc"></p><button id="launch" class="primary full" onclick="connect(kinds[+$('#kind').value],+$('#source').value,+$('#skill').value)"></button><button class="full" onclick="join()">Oda koduyla katıl</button>`,
  );
  describe();
}
function describe() {
  const k = +$("#kind").value,
    i = +$("#source").value;
  $("#setupArt").innerHTML =
    i < 0
      ? `<div class="mode m${k} banner"><b>10 soru · 20 sn</b><small>Her doğru cevap +10 puan</small><div></div></div>`
      : `<div class="scene banner">${cover(i)}<span>${titles[i]}</span></div>`;
  $("#desc").innerHTML =
    [
      "10 soruluk kişisel pratik.",
      "Aynı ayarları seçen gerçek bir rakiple eşleş.",
      "Odayı kur, kodu paylaş ve en az iki kişiyle başlat.",
    ][k] +
    " Özgün alıştırma · Sentetik ses." +
    (netflix[i]
      ? ` <a target="_blank" rel="noopener" href="https://www.netflix.com/title/${netflix[i]}">Netflix’te aç ↗</a>`
      : i >= 0 && category(i) === 2
        ? ` <a target="_blank" rel="noopener" href="https://open.spotify.com/search/${encodeURIComponent(titles[i])}">Spotify’da ara ↗</a>`
        : "");
  $("#launch").innerHTML =
    icon(["play", "swords", "plus"][k]) +
    ["Oyuna başla", "Rakip bul", "Oda Kur"][k];
  icons();
}
let inviteBase = location.origin;
function lobby(m) {
  inviteBase =
    m.lan && ["127.0.0.1", "localhost"].includes(location.hostname)
      ? "http://" + m.lan + ":" + location.port
      : location.origin;
  const url = inviteBase + "/?oda=" + m.code;
  clearInterval(matchTimer);
  if (m.kind === "solo") return;
  const quick = m.kind === "quick";
  frame(`<div class="waiting"><div class="pulse">${icon(quick ? "swords" : "users")}</div><h2>${quick ? "Rakip aranıyor…" : "Oda " + m.code}</h2><p>${titles[m.source] || "Rastgele içerikler"} · ${skills[m.skill]} · ${quick ? '<b id="elapsed">0 sn</b>' : m.players.length + " / 20 oyuncu"}</p></div>${table(m.players)}
 ${quick ? `<p>Aynı ayarlarla arama yapan bir oyuncu bekleniyor.</p>${m.source !== -1 || m.skill ? `<button class="secondary full" onclick="leave();connect('quick')">Karma havuzda ara</button>` : ""}<button class="secondary full" onclick="leave();connect('solo',${m.source},${m.skill})">Tek başına oyna</button>` : `<button class="secondary full" onclick="copy('${m.code}')">${icon("copy")} Davet bağlantısını kopyala</button><details class="qr"><summary>QR kodla katıl</summary><img alt="Davet QR kodu" width="144" height="144" src="/qr?value=${encodeURIComponent(url)}"><p>${url}</p></details>${m.owner === activeName && m.kind === "private" ? `<button class="primary full" onclick="send({type:'start'})" ${m.players.length < 2 ? "disabled" : ""}>Yarışmayı başlat</button>${m.players.length < 2 ? "<p>Başlamak için bir arkadaşını davet et.</p>" : ""}` : "<p>Yarışmanın başlaması bekleniyor.</p>"}`}<button class="full" onclick="leave()">${quick ? "Aramayı iptal et" : "Odadan ayrıl"}</button>`);
  if (quick) {
    let start = Date.now();
    matchTimer = setInterval(() => {
      if ($("#elapsed"))
        $("#elapsed").textContent =
          Math.floor((Date.now() - start) / 1000) + " sn";
    }, 1000);
  }
}
function rename() {
  let name = $("#nickname").value.trim();
  if (!/^[\p{L}\d _.-]{2,20}$/u.test(name))
    return toast("2–20 harf veya sayı kullan.");
  profile.avatar = avatarDraft;
  profile.motionOff = !$("#motion").checked;
  profile.mute = !$("#fx").checked;
  profile.name = name;
  account();
  activeName = name;
  document.body.classList.toggle("reduced", profile.motionOff);
  save();
  modal.close();
  toast("Profil kaydedildi.");
}
const routeNames = ["ana-sayfa", "kesfet", "siralama", "gelisimim"];
let currentRoute, navIndex = 0, restoringHistory = false, currentURL, pendingRoute;
function baseRoute() {
  return { page, ...(page === 1 ? { filter, search: $("#find")?.value || currentRoute?.search || "" } : {}) };
}
function routeHash(route) {
  if (route.game) return "#/oyun";
  if (route.result) return "#/sonuc";
  const params = new URLSearchParams();
  if (route.page === 1 && route.filter) params.set("filtre", route.filter);
  if (route.page === 1 && route.search) params.set("ara", route.search);
  if (route.setup) {
    params.set("icerik", route.setup.source);
    params.set("mod", route.setup.kind);
    params.set("beceri", route.setup.skill);
  }
  return "#/" + routeNames[route.page] + (params.size ? "?" + params : "");
}
function readRoute() {
  const [path, query] = location.hash.slice(2).split("?");
  const saved = history.state?.clipArena === 1 ? history.state.route : null;
  if (path === "oyun" && saved?.game) return saved;
  if (path === "sonuc" && saved?.result) return saved;
  const i = routeNames.indexOf(path);
  if (i < 0) return { page: 0 };
  const params = new URLSearchParams(query), route = { page: i };
  if (i === 1) {
    const f = Number(params.get("filtre") || 0);
    route.filter = [0, 1, 2, 3].includes(f) ? f : 0;
    route.search = params.get("ara") || "";
  }
  if (params.has("mod")) {
    const kind = Number(params.get("mod")), source = Number(params.get("icerik") ?? -1), skill = Number(params.get("beceri") || 0);
    if ([0, 1, 2].includes(kind) && Number.isInteger(source) && source >= -1 && source < titles.length &&
        Number.isInteger(skill) && skill >= 0 && skill < skills.length)
      route.setup = { kind, source, skill };
  }
  return route;
}
function writeRoute(route, replace = false) {
  const modalParent = route.setup && (replace ? history.state?.modalParent : true);
  if (!replace) navIndex++;
  history[replace ? "replaceState" : "pushState"](
    { clipArena: 1, index: navIndex, route, modalParent: !!modalParent }, "",
    location.pathname + location.search + routeHash(route),
  );
  currentRoute = route;
  currentURL = location.href;
}
function navigate(route, replace = false) {
  if (ws) {
    pendingRoute = route;
    return pop("Oyundan ayrıl?",
      '<p>Devam eden oyuna geri dönemezsin.</p><button class="primary full" onclick="confirmLeave()">Ayrıl</button><button class="full" onclick="closeModal()">Oyuna devam et</button>');
  }
  if (!replace && routeHash(route) === routeHash(currentRoute)) return;
  writeRoute(route, replace);
  drawRoute(route);
}
function confirmLeave() {
  const target = pendingRoute || { page: 0 };
  disconnect();
  navigate(target, true);
}
function closeModal() {
  pendingRoute = null;
  if (currentRoute.setup) {
    if (history.state?.modalParent) history.back();
    else navigate(baseRoute(), true);
  } else modal.close();
}
function rememberSetup() {
  writeRoute({ ...currentRoute, setup: { kind: +$("#kind").value, source: +$("#source").value, skill: +$("#skill").value } }, true);
}
function go(i) { navigate({ page: i }); }
function drawRoute(route) {
  if (route.game) {
    // WebSocket yenilemeyle geri yüklenemez; eski oyunu yeniden başlatma.
    writeRoute(route.returnRoute || { page: 0 }, true);
    drawRoute(currentRoute);
    toast("Önceki oyun bağlantısı artık açık değil. Yeni bir oyun başlatabilirsin.");
    return;
  }
  activeName = profile.name;
  modal.close();
  page = route.page;
  filter = route.filter || 0;
  const i = page;
  window.scrollTo(0, 0);
  $("nav").innerHTML = pages
    .map(
      (p, j) =>
        `<button class="${j === i ? "active" : ""}" onclick="go(${j})">${icon(["house", "compass", "trophy", "chart-no-axes-column"][j])}${p}</button>`,
    )
    .join("");
  account();
  if (route.result) {
    showResult(route.result);
    return;
  }
  if (i === 0) home();
  if (i === 1)
    main.innerHTML =
      '<h1>Keşfet</h1><input type="search" id="find" aria-label="İçerik ara" placeholder="Film, dizi veya sanatçı ara" oninput="catalog(filter)"><div class="filters"></div><section class="grid"></section>';
  if (i <= 1)
    main.insertAdjacentHTML(
      "beforeend",
      '<footer>Özgün İngilizce alıştırmaları · Sentetik seslendirme · <a href="/credits.html" target="_blank">Kaynaklar</a></footer>',
    );
  if (i === 1) $("#find").value = route.search || "";
  if (i <= 1) catalog(filter, false);
  if (i === 2) ranking();
  if (i === 3) stats();
  icons();
  if (route.setup) showSetup(route.setup);
}
function options(arr, selected) {
  return arr
    .map(
      (s, i) =>
        `<option value="${i}" ${selected === i ? "selected" : ""}>${s}</option>`,
    )
    .join("");
}
function join(code = "") {
  pop(
    "Odaya Katıl",
    `<form onsubmit="event.preventDefault();connect('join',-1,0,$('#code').value.trim())"><label>Oda kodu<input id="code" placeholder="CA-XXXXXX" required maxlength="9" value="${code}"></label><label>Oyuncu adı<input id="guest" value="${profile.name}" required maxlength="20"></label><button class="primary full">Katıl</button></form>`,
  );
}
function disconnect() {
  pendingRoute = null;
  clearInterval(matchTimer);
  q = null;
  clearInterval(clock);
  sound.pause();
  if (ws) {
    ws.onclose = ws.onmessage = ws.onopen = null;
    ws.close();
    ws = null;
  }
}
function leave(i = 0) {
  disconnect();
  navigate({ page: i }, true);
}
function send(obj) {
  ws.send(JSON.stringify(obj));
}
function connect(kind, source = -1, skill = 0, code = "") {
  if (ws) return;
  main.innerHTML = "<p>Bağlanıyor…</p>";
  activeName = kind === "join" ? $("#guest").value.trim() : profile.name;
  q = null;
  summary = [];
  combo = 0;
  winnings = 0;
  pendingRoute = null;
  modal.close();
  const returnRoute = currentRoute;
  // Davet bağlantısındaki oda kodu sonraki yenilemelerde yeniden katılım açmasın.
  history.replaceState(history.state, "", location.pathname + location.hash);
  writeRoute({ page, game: true, returnRoute });
  scrollTo(0, 0);
  ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") + location.host,
  );
  ws.onopen = () =>
    send({
      type: "join",
      kind,
      name: activeName,
      avatar: profile.avatar,
      code,
      source,
      skill,
    });
  ws.onmessage = (e) => render(JSON.parse(e.data));
  ws.onclose = () => {
    ws = null;
    leave();
    toast("Bağlantı kapandı. Tekrar dene.");
  };
}
function table(list) {
  return list
    .map(
      (p) =>
        `<div class="score ${p.name === activeName ? "me" : ""}">${avatar(p.avatar)}<span>#${p.rank}　${p.name} ${p.left ? "(ayrıldı)" : ""}</span><b>${p.score} puan</b></div>`,
    )
    .join("");
}
function frame(body) {
  main.innerHTML = `<section class="panel">${body}</section>`;
  icons();
}
async function copy(code) {
  let link = inviteBase + "/?oda=" + code;
  try {
    await navigator.clipboard.writeText(link);
    toast("Davet bağlantısı kopyalandı.");
  } catch {
    prompt("Davet bağlantısı", link);
  }
}
function play() {
  sound.currentTime = 0;
  sound.play().catch(() => toast("Dinlemek için oynat düğmesine bas."));
}
function answer(i) {
  if (q && choice == null && ws) {
    choice = i;
    send({ type: "answer", id: q.id, choice: i });
    $(".answers").children[i].classList.add("selected");
    for (let b of $(".answers").children) b.disabled = true;
  }
}
function render(m) {
  if (m.type === "error") {
    if (!$(".panel") || m.message.includes("isim")) {
      leave();
      if (m.message.includes("isim")) edit();
    }
    toast(m.message);
    return;
  }
  if (m.type === "lobby") {
    q = null;
    lobby(m);
    return;
  }
  if (m.type === "players") $("#board").innerHTML = table(m.players);
  if (m.type === "question") {
    if (!pendingRoute) modal.close();
    clearInterval(matchTimer);
    q = m;
    window.scrollTo(0, 0);
    choice = null;
    clearInterval(clock);
    let i = Math.floor(m.audio / 10);
    frame(
      `<div class="row"><button onclick="go(0)" aria-label="Ayrıl">${icon("x")}</button><strong>${skills[m.mode]} · ${m.n} / 10</strong><b id="time">20 sn</b></div><progress max="20000" value="20000"></progress><button class="scene" onclick="play()">${cover(i)}<span>${icon("volume-2")}${titles[i]} · Dinle</span></button><h3>${m.prompt}</h3><div class="answers">${m.options.map((v, j) => `<button onclick="answer(${j})"><strong>${"ABCD"[j]}</strong>${v}</button>`).join("")}</div><div id="feedback" aria-live="polite"></div><div id="board">${table(m.players)}</div>`,
    );
    const stop = Date.now() + m.deadline - m.now;
    clock = setInterval(() => {
      let left = Math.max(0, stop - Date.now());
      $("progress").value = left;
      $("#time").textContent = Math.ceil(left / 1000) + " sn";
      $("#time").classList.toggle("last", left < 5000);
    }, 100);
    sound.pause();
    if (m.video) {
      $(".scene").outerHTML =
        '<video class="clip" controls playsinline src="/video/' +
        m.audio +
        '.mp4"></video>';
      sound = $(".clip");
    } else sound = new Audio("/audio/" + m.audio + ".mp3");
    play();
  }
  if (m.type === "accepted")
    $("#feedback").textContent = "Cevabın alındı. Diğer oyuncular bekleniyor.";
  if (m.type === "result") {
    clearInterval(clock);
    $("#time").classList.remove("last");
    $("#time").textContent = "Bitti";
    choice = -1;
    let ok = m.answer === m.choice;
    const prize = reward(ok);
    summary.push({ mode: q.mode, ok, note: m.note });
    for (const [i, b] of [...$(".answers").children].entries()) {
      b.disabled = true;
      if (i === m.answer) b.className = "right";
      else if (i === m.choice) b.className = "wrong";
    }
    $("#feedback").innerHTML =
      `${prize}<b>${ok ? "Doğru! +10 puan" : m.choice === null ? "Süre doldu" : "Yanlış cevap"}</b> · ${m.note}<button onclick="bookmark(this)">${icon("bookmark")} Deftere ekle</button>`;
    $("#board").innerHTML = table(m.players);
    icons();
  }
  if (m.type === "end") {
    pendingRoute = null;
    modal.close();
    ws.onclose = null;
    ws.close();
    ws = null;
    sound.pause();
    q = null;
    let score = summary.filter((s) => s.ok).length * 10;
    window.scrollTo(0, 0);
    profile.coins += winnings;
    shower(true);
    tone([523, 659, 784, 1047]);
    profile.history.unshift({ date: Date.now(), score, summary });
    save();
    account();
    navigate({ page, result: { players: m.players, score, winnings, name: activeName } }, true);
  }
}
function showResult(result) {
  activeName = result.name;
  frame(`<h2>Yarışma bitti!</h2><div class="reward">${coin()} +${result.winnings} jeton · +${result.score} XP</div><p>${result.score / 10} doğru · ${result.score} puan</p>${table(result.players)}<button class="primary full" onclick="go(0)">Ana sayfaya dön</button><button class="full" onclick="go(3)">Gelişimimi gör</button>`);
}
function bookmark(b) {
  const note = summary.at(-1).note;
  if (!profile.notes.includes(note)) profile.notes.push(note);
  save();
  b.textContent = "Kaydedildi ✓";
}
const inPeriod = (rows, days) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days + 1);
  return rows.filter((g) => !days || g.date >= +d);
};
function range(days, action) {
  return `<div class="segment">${[7, 30, 0].map((d, i) => `<button class="${days === d ? "on" : ""}" onclick="${action}(${d})">${["7 gün", "30 gün", "Tümü"][i]}</button>`).join("")}</div>`;
}
async function ranking() {
  main.innerHTML = "<p>Sıralama yükleniyor…</p>";
  try {
    const data = await (await fetch("/scores", { cache: "no-store" })).json();
    if (page !== 2 || ws || currentRoute.result) return;
    rankRows = data;
    rank();
  } catch {
    if (page === 2 && !ws && !currentRoute.result)
      frame(
        '<p>Sıralama yüklenemedi.</p><button class="primary" onclick="ranking()">Tekrar dene</button>',
      );
  }
}
function rank(days = rankDays) {
  rankDays = days;
  let map = new Map();
  for (const r of inPeriod(rankRows, days)) {
    if (rankMode !== "all" && (rankMode === "solo") !== (r.kind === "solo"))
      continue;
    const id = r.name.toLocaleLowerCase("tr");
    const p = map.get(id) || { ...r, score: 0, games: 0, best: 0 };
    p.score += r.score;
    p.games++;
    p.best = Math.max(p.best, r.score);
    map.set(id, p);
  }
  const rows = [...map.values()].sort((a, b) => b.score - a.score);
  rows.forEach(
    (p, i) =>
      (p.rank = i && rows[i - 1].score === p.score ? rows[i - 1].rank : i + 1),
  );
  const me = rows.find((r) => r.name === profile.name);
  main.innerHTML = `<section class="champ"><div class="eyebrow">${icon("trophy")} CLIP ARENA</div><h1>Sıralama</h1><p>${me ? "Sıran #" + me.rank + " · " + me.score + " toplam puan" : "İlk oyununu tamamla, sıralamaya gir."}</p><button class="primary" onclick="setup(1)">${icon("swords")} Rakip bul</button></section>
 <div class="row controls">${range(days, "rank")}<select aria-label="Yarışma türü" onchange="rankMode=this.value;rank()">${["all", "solo", "online"].map((m, i) => `<option value="${m}" ${rankMode === m ? "selected" : ""}>${["Tüm oyunlar", "Tek oyunculu", "Çok oyunculu"][i]}</option>`).join("")}</select><button aria-label="Yenile" onclick="ranking()">${icon("refresh-cw")}</button></div>
 <section class="podium">${[1, 0, 2]
   .map((i, j) => {
     let p = rows[i];
     return `<button class="pod p${j}" ${p ? `onclick="document.querySelectorAll('.player')[${i}].open=true;document.querySelectorAll('.player')[${i}].scrollIntoView({block:'center'})"` : 'onclick="setup(0)"'}>${j === 1 ? icon("crown") : ""}${p ? avatar(p.avatar) : '<span class="vacant">' + icon("plus") + "</span>"}<strong>${p?.name || "Yerini al"}</strong><small>${p ? p.score + " puan" : "Henüz boş"}</small><b>#${p?.rank || i + 1}</b></button>`;
   })
   .join("")}</section>
 <section class="block"><div class="row"><h2>Oyuncular · ${rows.length}</h2><input placeholder="Oyuncu ara" aria-label="Oyuncu ara" oninput="searchRank(this.value)"></div><p>Seçilen dönemde kazanılan toplam puana göre.</p>${rows.map((p) => `<details class="player" data-name="${p.name}"><summary><b>#${p.rank}</b>${avatar(p.avatar)}<strong>${p.name}${p.name === profile.name ? " (sen)" : ""}</strong><span>${p.score} puan</span>${icon("chevron-down")}</summary><p>${p.games} oyun · En iyi tur ${p.best} · Ortalama ${(p.score / p.games).toFixed(1)} puan</p></details>`).join("")}<p id="none" ${rows.length ? "hidden" : ""}>Bu seçimde henüz oyuncu yok.</p></section>`;
  icons();
}
function searchRank(term) {
  let n = 0;
  for (const x of document.querySelectorAll(".player")) {
    x.hidden = !x.dataset.name
      .toLocaleLowerCase("tr")
      .includes(term.toLocaleLowerCase("tr"));
    if (!x.hidden) n++;
  }
  $("#none").hidden = !!n;
}
const percent = (a) =>
  a.length ? Math.round((a.filter((s) => s.ok).length * 100) / a.length) : 0;
function stats(days = statDays) {
  statDays = days;
  const h = inPeriod(profile.history, days),
    a = h.flatMap((g) => g.summary);
  let max = 0;
  for (const g of h) {
    let c = 0;
    for (const s of g.summary) {
      c = s.ok ? c + 1 : 0;
      max = Math.max(max, c);
    }
  }
  main.innerHTML = `<div class="row controls top"><h1>Gelişimim</h1>${range(days, "stats")}</div>
 <div class="metrics">${[
   ["gamepad-2", "Oyun", h.length],
   ["target", "Doğruluk", "%" + percent(a)],
   ["flame", "En uzun seri", max],
   ["trophy", "En iyi puan", Math.max(0, ...h.map((g) => g.score))],
 ]
   .map(
     ([ic, t, v]) =>
       `<div class="block">${icon(ic)}<span>${t}</span><b>${v}</b></div>`,
   )
   .join("")}</div>
 <div class="dash"><section class="block"><div class="row"><h2>Puan grafiği</h2><button onclick="setup(0)">${icon("plus")} Pratik yap</button></div><p id="hint"></p><div class="bars"></div><small>${days === 0 ? "Tamamlanan son 14 oyun" : "Günlük toplam puan"} · Ayrıntılar için sütun seç.</small></section>
 <section class="block"><h2>Beceri analizi</h2><p>Çalışmak istediğin beceriyi seç.</p>${skills
   .slice(1)
   .map((s, i) => {
     const b = a.filter((x) => x.mode === i + 1);
     return `<button class="ability" onclick="setup(0,-1,${i + 1})">${s}<span><i style="width:${percent(b)}%"></i></span><b>${b.length ? "%" + percent(b) : "—"}</b>${icon("chevron-right")}</button>`;
   })
   .join("")}</section></div>
 <section class="block"><div class="segment"><button onclick="statTab=0;stats()" class="${!statTab ? "on" : ""}">Oyun geçmişi</button><button onclick="statTab=1;stats()" class="${statTab ? "on" : ""}">Kelime defteri · ${profile.notes.length}</button></div>
 ${statTab ? profile.notes.map((n, i) => `<div class="score">${n}<button aria-label="Sil" onclick="profile.notes.splice(${i},1);save();stats()">${icon("trash-2")}</button></div>`).join("") || "<p>Bir sorunun ardından “Deftere ekle” düğmesine dokun.</p>" : h.map((g) => `<details><summary>${new Date(g.date).toLocaleString("tr")} · ${g.score} puan</summary>${g.summary.map((x) => `<p>${x.ok ? "✓" : "✗"} ${x.note}</p>`).join("")}</details>`).join("") || "<p>Seçili dönemde oyun yok. İlk turunu tamamlayınca cevaplarını burada inceleyebilirsin.</p>"}</section>`;
  const bars = [];
  for (let i = (days || Math.max(1, Math.min(14, h.length))) - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const games = days
      ? h.filter((x) => new Date(x.date).toDateString() === d.toDateString())
      : h.slice(i, i + 1);
    const date = days ? d : new Date(games[0]?.date || Date.now());
    bars.push({
      date: date.toLocaleDateString("tr", { day: "numeric", month: "short" }),
      games: games.length,
      value: games.reduce((s, x) => s + x.score, 0),
      label:
        days === 7
          ? date.toLocaleDateString("tr", { weekday: "short" })
          : date.getDate(),
    });
  }
  const peak = Math.max(10, ...bars.map((x) => x.value));
  function highlight(i) {
    const b = bars[i];
    $("#hint").textContent =
      b.date + " · " + b.games + " oyun · " + b.value + " puan";
    [...$(".bars").children].forEach((el, j) =>
      el.classList.toggle("lit", i === j),
    );
  }
  bars.forEach((b, i) => {
    let el = document.createElement("button");
    el.ariaLabel = b.date + " " + b.value + " puan";
    el.innerHTML = `<i style="height:${Math.max(2, (86 * b.value) / peak)}%"></i><small>${days === 30 && i % 5 ? "" : b.label}</small>`;
    el.onclick = el.onpointerenter = el.onfocus = () => highlight(i);
    $(".bars").append(el);
  });
  highlight(bars.length - 1);
  icons();
}
document.addEventListener("keydown", (e) => {
  if (ws && q && !modal.open && /^[1-4]$/.test(e.key)) answer(+e.key - 1);
});
document.body.classList.toggle("reduced", !!profile.motionOff);
const invite = new URLSearchParams(location.search).get("oda");
if (history.state?.clipArena === 1 && Number.isInteger(history.state.index)) navIndex = history.state.index;
writeRoute(readRoute(), true);
drawRoute(currentRoute);
if (/^CA-[0-9a-f]{6}$/i.test(invite)) join(invite);
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  closeModal();
});
function historyChanged() {
  if (restoringHistory) {
    if (history.state?.index === navIndex) {
      restoringHistory = false;
      currentURL = location.href;
    }
    return;
  }
  if (currentURL === location.href && history.state?.index === navIndex) return;
  const targetIndex = history.state?.clipArena === 1 && history.state.index !== navIndex
    ? history.state.index : navIndex + 1;
  if (ws) {
    if (!window.confirm("Oyundan ayrılmak istiyor musun? Devam eden oyuna geri dönemezsin.")) {
      restoringHistory = true;
      history.go(navIndex - targetIndex);
      return;
    }
    disconnect();
  }
  navIndex = targetIndex;
  writeRoute(readRoute(), true);
  drawRoute(currentRoute);
}
window.addEventListener("popstate", historyChanged);
window.addEventListener("hashchange", historyChanged);
window.addEventListener("beforeunload", (e) => {
  if (!ws) return;
  e.preventDefault();
  e.returnValue = "";
});
