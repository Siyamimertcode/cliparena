import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// Gerçek app.js, paket gerektirmeyen küçük bir tarayıcı ortamında çalıştırılır.
// Gerçek tarayıcıdaki ileri/geri/yenileme ayrıca elle doğrulanır.
export function testNavigation() {
  const source = fs.readFileSync("public/app.js", "utf8");
  function app(url = "http://localhost/", saved = null, storage = {}) {
    const location = new URL(url), listeners = {}, elements = new Map();
    const node = () => ({ innerHTML: "", value: "", children: [], style: {}, open: false,
      classList: { add() {}, toggle() {}, remove() {} }, setAttribute() {},
      append(el) { this.children.push(el); }, insertAdjacentHTML(_, html) { this.innerHTML += html; },
      showModal() { this.open = true; }, close() { this.open = false; },
      addEventListener(type, fn) { this[type] = fn; }, querySelector() { return node(); } });
    const select = (s) => { if (!elements.has(s)) elements.set(s, node()); return elements.get(s); };
    const entries = [{ url: location.href, state: saved }];
    let index = 0, answer = false;
    const update = (url) => { location.href = new URL(url, location.href).href; };
    const history = {
      get state() { return entries[index].state; }, get length() { return entries.length; },
      replaceState(state, _, url) { entries[index] = { state: structuredClone(state), url: new URL(url, location.href).href }; update(url); },
      pushState(state, _, url) { entries.splice(index + 1); entries.push({ state: structuredClone(state), url: new URL(url, location.href).href }); index++; update(url); },
      go(delta) {
        if (index + delta < 0 || index + delta >= entries.length) return;
        index += delta; update(entries[index].url);
        listeners.popstate?.(); listeners.hashchange?.();
      }, back() { this.go(-1); }, forward() { this.go(1); },
    };
    class Socket {
      constructor(url) { this.url = url; }
      closed = false;
      send() {}
      close() { this.closed = true; }
    }
    const context = vm.createContext({
      URLSearchParams, location, history, localStorage: storage, console,
      document: { querySelector: select, body: select("body"), addEventListener() {}, createElement: node },
      window: { addEventListener(type, fn) { listeners[type] = fn; }, scrollTo() {}, confirm: () => answer },
      Audio: class { constructor(url) { this.src = url; } pause() {} play() { return Promise.resolve(); } }, WebSocket: Socket,
      lucide: { createIcons() {} }, matchMedia: () => ({ matches: true }),
      scrollTo() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
      fetch: async () => ({ json: async () => [] }),
    });
    vm.runInContext(source, context);
    return { run: (code) => vm.runInContext(code, context), location, history, storage, select,
      confirm(value) { answer = value; },
      reload() { return app(location.href, structuredClone(history.state), storage); },
      unload() { const e = { prevented: false, preventDefault() { this.prevented = true; } }; listeners.beforeunload(e); return e.prevented; } };
  }
  let a = app();
  a.run("go(1);go(2);go(3)");
  a.history.back(); assert.equal(a.run("page"), 2);
  a.history.back(); assert.equal(a.run("page"), 1);
  a.history.forward(); assert.equal(a.run("page"), 2);
  a.history.forward(); assert.equal(a.run("page"), 3);
  a = a.reload(); assert.equal(a.run("page"), 3);
  const length = a.history.length; a.run("go(3)"); assert.equal(a.history.length, length);
  console.log("Gezinme 1 OK: dört ana ekran, ileri/geri, yenileme ve yinelenmeyen kayıt");

  a.run("go(1);setup(-1,18,3)");
  assert.equal(a.run("currentRoute.setup.source"), 18);
  a.history.back(); assert.equal(a.run("currentRoute.setup"), undefined);
  a.history.forward(); assert.equal(a.run("currentRoute.setup.skill"), 3);
  a = a.reload(); assert.equal(a.run("currentRoute.setup.source"), 18);
  assert.equal(a.select("dialog").open, true);
  console.log("Gezinme 2 OK: içerik ayrıntısına geri/ileri ve yenileme");

  a.run("go(1)"); a.select("#find").value = "Harry Potter"; a.run("catalog(1)");
  a = a.reload(); assert.equal(a.select("#find").value, "Harry Potter"); assert.equal(a.run("filter"), 1);
  const deep = app("http://localhost/#/kesfet?icerik=0&mod=2&beceri=5");
  assert.equal(deep.run("currentRoute.setup.kind"), 2);
  deep.run("closeModal()"); assert.equal(deep.run("currentRoute.setup"), undefined);
  assert.equal(app("http://localhost/#/bilinmeyen").run("page"), 0);
  console.log("Gezinme 3 OK: arama/filtre, doğrudan bağlantı ve geçersiz adres");

  a = app(); a.run("connect('solo',1)");
  const socket = a.run("ws"); a.run("q={id:'ayni-soru'};choice=2");
  a.history.back();
  assert.equal(a.run("ws"), socket); assert.equal(socket.closed, false);
  assert.equal(a.run("q.id"), "ayni-soru"); assert.equal(a.run("choice"), 2);
  assert.equal(a.location.hash, "#/oyun"); assert.equal(a.unload(), true);
  console.log("Gezinme 4 OK: geri gitmeyi iptal etmek bağlantı ve cevabı koruyor");

  a.confirm(true); a.history.back();
  assert.equal(socket.closed, true); assert.equal(a.run("ws"), null); assert.equal(a.run("page"), 0);
  a.history.forward(); assert.equal(a.run("ws"), null); assert.notEqual(a.location.hash, "#/oyun");
  console.log("Gezinme 5 OK: onaylı ayrılma ve eski oyuna ileri gidince yeniden bağlanmama");

  a = app(); a.run("connect('solo',1);go(2)");
  assert.equal(a.select("dialog").open, true);
  a.run("closeModal()"); assert.equal(a.run("ws.closed"), false);
  a = a.reload(); assert.equal(a.run("ws"), undefined); assert.equal(a.run("page"), 0);
  assert.equal(a.unload(), false);
  console.log("Gezinme 6 OK: uygulama içi iptal ve yenilemede eski oyun yerine güvenli ekran");

  a = app(); a.run("connect('solo',1);summary=[{ok:true}];winnings=5;render({type:'end',players:[]})");
  assert.equal(a.location.hash, "#/sonuc"); assert.equal(a.run("profile.history.length"), 1);
  assert.equal(a.run("profile.coins"), 5);
  a = a.reload(); assert.equal(a.run("profile.history.length"), 1); assert.equal(a.run("profile.coins"), 5);
  assert.ok(a.select("main").innerHTML.includes("Yarışma bitti!"));
  console.log("Gezinme 7 OK: sonuç yenilenince XP/jeton/geçmiş ikinci kez eklenmiyor");

  a = app("https://cliparena-ornek.up.railway.app/#/kesfet");
  a.run("connect('private');lobby({kind:'private',code:'CA-ABC123',players:[],source:0,skill:0})");
  assert.equal(a.run("ws.url"), "wss://cliparena-ornek.up.railway.app");
  assert.equal(a.run("inviteBase"), "https://cliparena-ornek.up.railway.app");
  assert.ok(a.select("main").innerHTML.includes(encodeURIComponent("https://cliparena-ornek.up.railway.app/?oda=CA-ABC123")));
  a.run("render({type:'question',id:'bulut',mode:1,n:1,audio:0,prompt:'Soru',options:['A','B','C','D'],players:[],deadline:Date.now()+20000,now:Date.now()})");
  assert.equal(a.run("sound.src"), "/audio/0.mp3");
  console.log("Gezinme 8 OK: HTTPS üzerinde WSS, aynı alan adından ses/davet/QR");
}
