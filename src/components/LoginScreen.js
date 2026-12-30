/* ---------- v87: the sign-in page — one sign-in for everyone ----------
   Who you are is found from your name (or a teacher's code, or the family's Parent ID) among the CRM's own sign-in
   names, the same names as before; then your password or PIN — and straight in (v91: the network, code and face
   steps that followed for team leads and teachers were never real checks). The page itself is a scene of its
   own (the academy's lapis, gold and jade, as on the dialer's sign-in), the same in Classic and Liquid glass. */
const LLQA_LGN_LAST = "llqa_signin_last_v1";
const LLQA_LGN_BISM = "\u0628\u0650\u0633\u0652\u0645\u0650 \u0671\u0644\u0644\u0651\u064E\u0670\u0647\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0650\u064A\u0645\u0650";
// a Parent ID as the academy makes them (P-XXXXX); typed with or without the dash
const llqaLgnPid = (s) => {
  const t = String(s || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^P-?[A-Z0-9]{5}$/.test(t)) return "";
  return t.charAt(1) === "-" ? t : "P-" + t.slice(1);
};
const llqaLgnParent = (pid) => ({ kind: "parent", key: llqaLoginKey("parent", pid), pid, name: pid, tag: "Parent" });
const llqaLgnOwner = () => ({ kind: "superadmin", key: "owner", name: "Super Admin", tag: "Owner" });
const llqaLgnPin = (w) => !!w && (w.kind === "teacher" || w.kind === "parent");
// everyone with a sign-in, from the sign-in directory (readable before signing in, as the lists were)
const llqaLgnPeople = (dir) => {
  const d = dir || {};
  const out = []; // v94: no admins here — they sign in with their email
  (d.teamLeads || []).forEach((a) => a && out.push({ kind: "teamlead", key: a.key, name: a.name, tag: "Team Lead" }));
  (d.teachers || []).forEach((a) => a && out.push({ kind: "teacher", key: a.key, name: a.name, id: a.id, code: a.code || "", loc: a.location || "IBA", tag: "Teacher" + (a.code ? " \u00B7 " + a.code : "") }));
  (d.staff || []).forEach((a) => a && out.push({ kind: "staff", key: a.key, name: a.name, role: a.role || "Staff", tag: a.role || "Staff" }));
  return out.filter((p) => p.key && p.name);
};
const llqaLgnNorm = (s) => String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim();
// the names that fit what was typed, best first: the whole name or code, its start, a word's start, anywhere, the role
const llqaLgnFind = (people, q) => {
  const t = llqaLgnNorm(q);
  if (!t) return people.slice();
  const score = (p) => {
    const n = llqaLgnNorm(p.name), c = llqaLgnNorm(p.code);
    if (n === t || (c && c === t)) return 0;
    if (n.indexOf(t) === 0 || (c && c.indexOf(t) === 0)) return 1;
    if (n.split(" ").some((w) => w.indexOf(t) === 0)) return 2;
    if (n.indexOf(t) >= 0 || (c && c.indexOf(t) >= 0)) return 3;
    if (llqaLgnNorm(p.tag).indexOf(t) >= 0) return 4;
    return 9;
  };
  return people
    .map((p) => [score(p), p])
    .filter((x) => x[0] < 9)
    .sort((a, b) => a[0] - b[0] || String(a[1].name).localeCompare(String(b[1].name)))
    .map((x) => x[1]);
};
// what was typed, without picking from the list: one whole name or code, or a Parent ID (when no name fits it)
const llqaLgnResolve = (people, q) => {
  const t = llqaLgnNorm(q);
  if (!t) return null;
  const exact = people.filter((p) => llqaLgnNorm(p.name) === t || (p.code && llqaLgnNorm(p.code) === t));
  if (exact.length === 1) return exact[0];
  const pid = llqaLgnPid(q);
  if (pid && (q.indexOf("-") >= 0 || !llqaLgnFind(people, q).length)) return llqaLgnParent(pid);
  // v94: an email, or an admin's login name (whose it is, is looked up at Sign in)
  if (llqaMailOk(q)) return llqaLgnMail(q, "");
  if (q.indexOf("@") < 0 && /^[a-z0-9][a-z0-9._ -]{2,39}$/i.test(String(q).trim())) return { kind: "login", key: "login", name: String(q).trim() };
  return null;
};
// v94: someone who signs in with an email: only the email is shown, no name and no role
const llqaLgnMail = (mail, key) => ({ kind: "mail", key: key || "mail", mail: llqaMailNorm(mail), name: llqaMailNorm(mail) });
// this computer remembers who signed in last (the name — an admin's email — never a password or PIN)
const llqaLgnLast = {
  get() {
    try {
      const o = JSON.parse(localStorage.getItem(LLQA_LGN_LAST) || "null");
      if (o && o.kind === "superadmin") return null; // v94: kept with the name before; llqaLgnOwnerMail brings the email
      return o && o.kind && o.key && o.name ? o : null;
    } catch (e) {
      return null;
    }
  },
  // v94: an admin remembered by name (until v93): their key
  old() {
    try {
      const o = JSON.parse(localStorage.getItem(LLQA_LGN_LAST) || "null");
      return o && o.kind === "superadmin" && o.key ? String(o.key) : "";
    } catch (e) {
      return "";
    }
  },
  hidden() {
    try {
      return localStorage.getItem(LLQA_NOMAIL_KEY) === "1";
    } catch (e) {
      return false;
    }
  },
  set(w) {
    try {
      if (w && w.kind === "mail") {
        // an admin can choose that nothing is kept (My Account)
        if (this.hidden()) return localStorage.removeItem(LLQA_LGN_LAST);
        return localStorage.setItem(LLQA_LGN_LAST, JSON.stringify({ kind: "mail", key: w.key, mail: w.mail, name: w.mail }));
      }
      if (w && (w.kind === "login" || w.kind === "superadmin")) return localStorage.removeItem(LLQA_LGN_LAST);
      if (w && w.key) localStorage.setItem(LLQA_LGN_LAST, JSON.stringify({ kind: w.kind, key: w.key, name: w.name, tag: w.tag, id: w.id, code: w.code, loc: w.loc, role: w.role, pid: w.pid }));
    } catch (e) {}
  },
};
const llqaLgnStart = () => {
  const pid = llqaLinkParent();
  if (pid) return llqaLgnParent(llqaLgnPid(pid) || pid);
  return llqaLgnLast.get();
};
const llqaLgnTone = (name) => {
  let h = 0;
  const s = String(name || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return "lgn-t" + (Math.abs(h) % 6);
};
const llqaLgnInitials = (name) =>
  String(name || "?")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "?";
// an 8-pointed star (two squares), as on the dialer's sign-in
const llqaLgnStar = (c, R) => {
  const r = (R * Math.cos(Math.PI / 4)) / Math.cos(Math.PI / 8);
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 8, rad = i % 2 ? r : R;
    pts.push((c + rad * Math.cos(a)).toFixed(2) + "," + (c + rad * Math.sin(a)).toFixed(2));
  }
  return pts.join(" ");
};
// the night sky's stars: the same every time (a seeded list), drawn as one element's shadows
const llqaLgnSky = (n, seed) => {
  let s = seed;
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const a = [];
  for (let i = 0; i < n; i++) a.push((r() * 100).toFixed(2) + "vw " + (r() * 100).toFixed(2) + "vh 0 " + (r() < 0.14 ? "1px" : "0") + " rgba(255,255,255," + (0.3 + r() * 0.6).toFixed(2) + ")");
  return a.join(",");
};
const LLQA_LGN_ICON = {
  "key-round": ["M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z", "M16.5 7.5h.01"], // v91
  "eye-off": ["M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49", "M14.084 14.158a3 3 0 0 1-4.242-4.242", "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143", "m2 2 20 20"],
  "arrow-right": ["M5 12h14", "m12 5 7 7-7 7"],
  "scan-face": ["M3 7V5a2 2 0 0 1 2-2h2", "M17 3h2a2 2 0 0 1 2 2v2", "M21 17v2a2 2 0 0 1-2 2h-2", "M7 21H5a2 2 0 0 1-2-2v-2", "M8 14s1.5 2 4 2 4-2 4-2", "M9 9h.01", "M15 9h.01"],
  "arrow-big-up": ["M9 18v-6H5l7-7 7 7h-4v6H9z"],
};
const LLQALgnIcon = ({ name, size }) =>
  LLQA_LGN_ICON[name]
    ? React.createElement(
        "svg",
        { width: size || 18, height: size || 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        LLQA_LGN_ICON[name].map((d, i) => React.createElement("path", { key: i, d })),
      )
    : React.createElement(llqaIcon(name), { size: size || 18, "aria-hidden": "true" });
const LLQA_LGN_CSS = `
#llqa-login{position:relative;min-height:100vh;min-height:100dvh;overflow:hidden;isolation:isolate;color:#EEF1FB;background:#070B1F;font-family:var(--font);-webkit-font-smoothing:antialiased}
#llqa-login *,#llqa-login *::before,#llqa-login *::after{box-sizing:border-box}
#llqa-login .lgn-bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(120% 90% at 12% 0%,#1C2566 0%,#0E1436 46%,#070B1F 100%)}
#llqa-login .lgn-aurora i{position:absolute;display:block;border-radius:50%;will-change:transform}
#llqa-login .lgn-a1{width:64vmax;height:64vmax;left:-20vmax;top:-24vmax;background:radial-gradient(circle,rgba(54,199,156,.40),rgba(54,199,156,0) 62%);animation:lgnDriftA 26s ease-in-out infinite alternate}
#llqa-login .lgn-a2{width:72vmax;height:72vmax;right:-28vmax;bottom:-36vmax;background:radial-gradient(circle,rgba(59,104,236,.55),rgba(59,104,236,0) 62%);animation:lgnDriftB 32s ease-in-out infinite alternate}
#llqa-login .lgn-a3{width:46vmax;height:46vmax;right:6vmax;top:-14vmax;background:radial-gradient(circle,rgba(131,82,236,.34),rgba(131,82,236,0) 64%);animation:lgnDriftC 28s ease-in-out infinite alternate}
#llqa-login .lgn-a4{width:32vmax;height:32vmax;left:28vmax;bottom:-12vmax;background:radial-gradient(circle,rgba(229,190,98,.22),rgba(229,190,98,0) 66%);animation:lgnDriftA 36s ease-in-out infinite alternate-reverse}
@keyframes lgnDriftA{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(8vmax,6vmax,0) scale(1.12)}}
@keyframes lgnDriftB{from{transform:translate3d(0,0,0) scale(1.05)}to{transform:translate3d(-10vmax,-6vmax,0) scale(.92)}}
@keyframes lgnDriftC{from{transform:translate3d(0,0,0) rotate(0deg)}to{transform:translate3d(-6vmax,8vmax,0) rotate(25deg)}}
#llqa-login .lgn-lattice{position:absolute;inset:0;width:100%;height:100%;opacity:.13;-webkit-mask-image:radial-gradient(85% 75% at 18% 32%,#000 0%,transparent 72%);mask-image:radial-gradient(85% 75% at 18% 32%,#000 0%,transparent 72%)}
#llqa-login .lgn-lattice polygon,#llqa-login .lgn-lattice path{fill:none;stroke:#E5BE62;stroke-width:.7}
#llqa-login .lgn-lattice circle{fill:#E5BE62}
#llqa-login .lgn-sky{position:absolute;left:0;top:0;width:1.5px;height:1.5px;border-radius:50%;animation:lgnTwinkle 5s ease-in-out infinite alternate}
#llqa-login .lgn-sky.lgn-s2{animation-duration:7s;animation-delay:-3s}
@keyframes lgnTwinkle{from{opacity:.25}to{opacity:.95}}
#llqa-login .lgn-grain{position:absolute;inset:0;opacity:.06;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
#llqa-login .lgn-wrap{position:relative;min-height:100vh;min-height:100dvh;max-width:1240px;margin:0 auto;display:grid;grid-template-columns:minmax(0,1fr);align-content:center;align-items:center;gap:22px;padding:30px 16px 22px}
@media (min-width:980px){#llqa-login .lgn-wrap{grid-template-columns:minmax(0,1.08fr) minmax(400px,452px);gap:64px;padding:48px 56px}}
#llqa-login .lgn-story{position:relative;min-width:0;animation:lgnIn .9s cubic-bezier(.2,.8,.2,1) both}
#llqa-login .lgn-side{position:relative;display:flex;flex-direction:column;align-items:center;gap:16px;min-width:0;animation:lgnIn .9s .12s cubic-bezier(.2,.8,.2,1) both}
@keyframes lgnIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
#llqa-login .lgn-bism{font-family:"Amiri Quran","Amiri","Scheherazade New","Noto Naskh Arabic","Traditional Arabic",serif;font-size:clamp(23px,2.5vw,31px);line-height:1.7;margin:0 0 16px;width:max-content;max-width:100%;background:linear-gradient(90deg,#D8A93C,#F1D592 30%,#FFF6DC 50%,#F1D592 70%,#D8A93C);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:lgnSheen 9s linear infinite}
@keyframes lgnSheen{from{background-position:200% 0}to{background-position:0 0}}
#llqa-login .lgn-brand{display:flex;align-items:center;gap:14px}
#llqa-login .lgn-mark{flex:none;width:58px;height:58px;border-radius:18px;display:grid;place-items:center;overflow:hidden;background:linear-gradient(150deg,rgba(255,255,255,.18),rgba(255,255,255,.04));border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 14px 30px -14px rgba(229,190,98,.65)}
#llqa-login .lgn-mark img{max-width:100%;max-height:100%;object-fit:contain}
#llqa-login .lgn-brand b{display:block;font-size:17px;font-weight:700;letter-spacing:.1px;color:#F5F7FF}
#llqa-login .lgn-brand small{display:block;margin-top:4px;color:#A9B3D6;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
#llqa-login .lgn-head{margin:36px 0 0;max-width:640px;color:#F5F7FF;font-size:clamp(36px,4.4vw,62px);line-height:1.04;font-weight:800;letter-spacing:-.035em}
#llqa-login .lgn-head em{display:inline-block;padding-bottom:.06em}
#llqa-login .lgn-head em{font-style:normal;background:linear-gradient(100deg,#F1D592 0%,#E5BE62 42%,#7FE3C4 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
#llqa-login .lgn-sub{margin:18px 0 0;max-width:500px;color:#B7C0E0;font-size:16px;line-height:1.6}
#llqa-login .lgn-points{list-style:none;display:flex;flex-wrap:wrap;gap:10px;margin:30px 0 0;padding:0}
#llqa-login .lgn-points li{display:flex;align-items:center;gap:9px;padding:8px 14px 8px 9px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#DDE3F7;font-size:13px;font-weight:500}
#llqa-login .lgn-points li span{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:rgba(54,199,156,.16);color:#7FE3C4}
#llqa-login .lgn-orbit{position:absolute;left:50%;top:46%;width:780px;height:780px;transform:translate(-50%,-50%);pointer-events:none;z-index:-1;opacity:.9;-webkit-mask-image:radial-gradient(circle at 50% 50%,transparent 0,transparent 30%,#000 44%);mask-image:radial-gradient(circle at 50% 50%,transparent 0,transparent 30%,#000 44%)}
#llqa-login .lgn-orbit polygon{fill:none;stroke-linejoin:round;transform-box:view-box;transform-origin:320px 320px}
#llqa-login .lgn-o1{stroke:rgba(229,190,98,.2);stroke-width:1;animation:lgnSpin 120s linear infinite}
#llqa-login .lgn-o2{stroke:rgba(54,199,156,.45);stroke-width:1.3;animation:lgnSpin 90s linear infinite reverse}
#llqa-login .lgn-o3{stroke:rgba(229,190,98,.75);stroke-width:1.5;animation:lgnSpin 150s linear infinite}
#llqa-login .lgn-o4{stroke:rgba(229,190,98,.32);stroke-width:1}
#llqa-login .lgn-orbit .lgn-ring{transform-box:view-box;transform-origin:320px 320px;animation:lgnSpin 26s linear infinite}
#llqa-login .lgn-orbit circle{fill:#E5BE62}
@keyframes lgnSpin{to{transform:rotate(360deg)}}
@media (max-width:979px){
 #llqa-login .lgn-story{text-align:center;display:flex;flex-direction:column;align-items:center}
 #llqa-login .lgn-bism{margin:0 auto 10px;font-size:22px}
 #llqa-login .lgn-head{margin-top:18px;font-size:clamp(25px,7vw,34px);max-width:420px}
 #llqa-login .lgn-sub,#llqa-login .lgn-points{display:none}
 #llqa-login .lgn-orbit{width:560px;height:560px;top:44%;opacity:.6}
}
@media (max-width:979px) and (max-height:760px){#llqa-login .lgn-head{display:none}}
#llqa-login .lgn-card{position:relative;width:100%;max-width:452px;padding:34px 32px 28px;border-radius:30px;background:radial-gradient(440px circle at var(--mx,50%) var(--my,-10%),rgba(255,255,255,.1),transparent 62%),linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,0) 42%),linear-gradient(160deg,rgba(34,43,102,.8),rgba(14,20,54,.86));border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.26),0 44px 90px -30px rgba(2,6,24,.9);-webkit-backdrop-filter:blur(26px) saturate(150%);backdrop-filter:blur(26px) saturate(150%)}
#llqa-login .lgn-card::before{content:"";position:absolute;inset:-1px;border-radius:inherit;padding:1px;background:linear-gradient(140deg,rgba(255,255,255,.55),rgba(255,255,255,.05) 34%,rgba(255,255,255,0) 60%,rgba(229,190,98,.55));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
#llqa-login .lgn-shake-0{animation:lgnShakeA .45s cubic-bezier(.36,.07,.19,.97) both}
#llqa-login .lgn-shake-1{animation:lgnShakeB .45s cubic-bezier(.36,.07,.19,.97) both}
@keyframes lgnShakeA{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-5px)}40%,60%{transform:translateX(5px)}}
@keyframes lgnShakeB{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-5px)}40%,60%{transform:translateX(5px)}}
@media (max-width:480px){#llqa-login .lgn-card{padding:26px 18px 22px;border-radius:26px}}
#llqa-login .lgn-badge{display:inline-flex;align-items:center;gap:8px;padding:6px 12px 6px 10px;border-radius:999px;background:rgba(54,199,156,.12);border:1px solid rgba(54,199,156,.32);color:#8CF0CF;font-size:12px;font-weight:600;letter-spacing:.2px}
#llqa-login .lgn-dot{width:7px;height:7px;border-radius:50%;background:#36C79C;animation:lgnPulse 2.2s ease-out infinite}
@keyframes lgnPulse{0%{box-shadow:0 0 0 0 rgba(54,199,156,.6)}80%,100%{box-shadow:0 0 0 8px rgba(54,199,156,0)}}
#llqa-login .lgn-title{margin:18px 0 6px;color:#F7F8FF;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-.02em;overflow-wrap:anywhere}
#llqa-login .lgn-lead{margin:0 0 22px;color:#B7C0E0;font-size:14.5px;line-height:1.55}
#llqa-login .lgn-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin:0}
#llqa-login .lgn-who{position:relative}
#llqa-login .lgn-field{position:relative;display:flex;align-items:center;gap:10px;height:58px;padding:0 12px 0 14px;border-radius:16px;background:rgba(6,10,34,.5);border:1px solid rgba(255,255,255,.15);transition:border-color .2s,box-shadow .25s,background-color .2s;cursor:text}
#llqa-login .lgn-field:hover{border-color:rgba(255,255,255,.26)}
#llqa-login .lgn-field:focus-within{border-color:rgba(229,190,98,.8);background:rgba(6,10,34,.64);box-shadow:0 0 0 4px rgba(229,190,98,.15),0 12px 30px -16px rgba(229,190,98,.6)}
#llqa-login .lgn-field.is-bad{border-color:rgba(248,113,113,.7)}
#llqa-login .lgn-ic{flex:none;display:grid;place-items:center;width:22px;color:#8D97BE;transition:color .2s}
#llqa-login .lgn-field:focus-within .lgn-ic{color:#E5BE62}
#llqa-login .lgn-field input{flex:1 1 0;width:0 !important;min-width:0;height:100% !important;margin:0 !important;padding:21px 0 5px !important;border:0 !important;border-radius:0 !important;outline:0 !important;background:transparent !important;background-color:transparent !important;box-shadow:none !important;color:#F4F6FF !important;-webkit-text-fill-color:#F4F6FF;caret-color:#E5BE62;font:500 15.5px/1.2 var(--font) !important;letter-spacing:.1px;text-overflow:ellipsis;transition:none !important}
#llqa-login .lgn-field input:-webkit-autofill{-webkit-box-shadow:0 0 0 40px #0B1030 inset !important;-webkit-text-fill-color:#F4F6FF}
#llqa-login .lgn-field label{position:absolute;left:46px;top:50%;transform:translateY(-50%);color:#A3ACCE;font-size:15px;font-weight:500;pointer-events:none;white-space:nowrap;transition:top .18s ease,font-size .18s ease,color .18s ease,letter-spacing .18s ease}
#llqa-login .lgn-field.is-up label,#llqa-login .lgn-field:focus-within label{top:15px;font-size:11.5px;letter-spacing:.3px;color:#C9B27A}
#llqa-login .lgn-field:focus-within label{color:#F1D592}
#llqa-login .lgn-ava{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;color:#0B1030;font-size:12px;font-weight:800;letter-spacing:.3px}
#llqa-login .lgn-t0{background:#7FE3C4}#llqa-login .lgn-t1{background:#A9C1FF}#llqa-login .lgn-t2{background:#F1D592}#llqa-login .lgn-t3{background:#CDB3FF}#llqa-login .lgn-t4{background:#FFB9AE}#llqa-login .lgn-t5{background:#A8E9F5}
#llqa-login .lgn-tag{flex:none;max-width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 10px;border-radius:999px;background:rgba(229,190,98,.14);border:1px solid rgba(229,190,98,.34);color:#F1D592;font-size:11.5px;font-weight:600}
@media (max-width:430px){#llqa-login .lgn-tag{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}}
#llqa-login .lgn-x,#llqa-login .lgn-eye{flex:none;display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:#AEB7D9;cursor:pointer;transition:background-color .2s,color .2s}
#llqa-login .lgn-x:hover,#llqa-login .lgn-eye:hover{background:rgba(255,255,255,.08);color:#FFFFFF}
#llqa-login .lgn-x:focus-visible,#llqa-login .lgn-eye:focus-visible,#llqa-login .lgn-link:focus-visible,#llqa-login .lgn-opt:focus-visible{outline:2px solid #F1D592;outline-offset:2px}
#llqa-login .lgn-list{position:absolute;z-index:6;left:0;right:0;top:calc(100% + 8px);max-height:300px;overflow:auto;margin:0;padding:6px;list-style:none;border-radius:18px;background:linear-gradient(160deg,rgba(30,38,92,.97),rgba(14,20,54,.98));border:1px solid rgba(255,255,255,.14);box-shadow:0 30px 60px -20px rgba(0,0,0,.75);scrollbar-width:thin;animation:lgnDrop .18s ease both}
@keyframes lgnDrop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
#llqa-login .lgn-opt{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:12px;color:#E9EDFB;cursor:pointer}
#llqa-login .lgn-opt[aria-selected="true"]{background:rgba(255,255,255,.1)}
#llqa-login .lgn-opt b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#llqa-login .lgn-opt small{display:block;margin-top:2px;color:#A3ACCE;font-size:12px}
#llqa-login .lgn-opt > div{min-width:0}
#llqa-login .lgn-empty{padding:12px 12px;color:#B7C0E0;font-size:13px;line-height:1.45}
#llqa-login .lgn-pin-top{display:flex;align-items:center;justify-content:space-between;margin:0 2px 8px;color:#C5CDEA;font-size:12.5px;font-weight:600;letter-spacing:.3px}
#llqa-login .lgn-pin-top .lgn-eye{width:30px;height:30px}
#llqa-login .lgn-pin{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
#llqa-login .lgn-pin-box{height:58px;border-radius:14px;display:grid;place-items:center;background:rgba(6,10,34,.5);border:1px solid rgba(255,255,255,.15);color:#F4F6FF;font:700 22px/1 var(--font);transition:border-color .2s,box-shadow .2s}
#llqa-login .lgn-pin-box.is-on{border-color:rgba(229,190,98,.5)}
#llqa-login .lgn-pin-box.is-on span{animation:lgnPop .22s ease both}
@keyframes lgnPop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
#llqa-login .lgn-pin.is-focus .lgn-pin-box.is-cur{border-color:rgba(229,190,98,.9);box-shadow:0 0 0 4px rgba(229,190,98,.15)}
#llqa-login .lgn-pin.is-focus .lgn-pin-box.is-cur::after{content:"";width:2px;height:24px;background:#E5BE62;animation:lgnBlink 1s steps(1) infinite}
@keyframes lgnBlink{50%{opacity:0}}
#llqa-login .lgn-pin input{position:absolute;inset:0;width:100% !important;height:100% !important;margin:0 !important;padding:0 !important;opacity:0 !important;border:0 !important;background:transparent !important;box-shadow:none !important;color:transparent !important;caret-color:transparent;font-size:16px !important;cursor:text}
@media (max-width:400px){#llqa-login .lgn-pin{gap:7px}#llqa-login .lgn-pin-box{height:52px}}
#llqa-login .lgn-caps{display:flex;align-items:center;gap:6px;margin:-6px 2px 0;color:#F1D592;font-size:12.5px;font-weight:600}
#llqa-login .lgn-err{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:14px;background:rgba(239,68,68,.13);border:1px solid rgba(248,113,113,.38);color:#FFD2D2;font-size:13.5px;line-height:1.45;animation:lgnDrop .25s ease both}
#llqa-login .lgn-err span:first-child{flex:none;margin-top:1px;color:#FCA5A5}
#llqa-login .lgn-ok{padding:11px 13px;border-radius:14px;background:rgba(54,199,156,.13);border:1px solid rgba(54,199,156,.38);color:#BFF5E2;font-size:13.5px;line-height:1.45}
#llqa-login .lgn-go{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:56px;margin:4px 0 0;padding:0 18px;border:0;border-radius:16px;cursor:pointer;color:#1A1405;font:700 16px/1 var(--font);letter-spacing:.2px;background:linear-gradient(180deg,#F5DFA3 0%,#E8C46D 46%,#D6A73A 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -2px 6px rgba(120,80,0,.25),0 14px 34px -14px rgba(229,190,98,.8);transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .25s,filter .2s}
#llqa-login .lgn-go::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.6) 50%,transparent 65%);transform:translateX(-120%);transition:transform .85s cubic-bezier(.2,.8,.2,1);pointer-events:none}
#llqa-login .lgn-go:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 -2px 6px rgba(120,80,0,.25),0 20px 40px -14px rgba(229,190,98,.9)}
#llqa-login .lgn-go:hover:not(:disabled)::after{transform:translateX(120%)}
#llqa-login .lgn-go:active:not(:disabled){transform:scale(.985)}
#llqa-login .lgn-go:disabled{cursor:progress;filter:saturate(.75) brightness(.95)}
#llqa-login .lgn-go:focus-visible{outline:2px solid #FFFFFF;outline-offset:3px}
#llqa-login .lgn-go svg{transition:transform .25s}
#llqa-login .lgn-go:hover:not(:disabled) svg{transform:translateX(3px)}
#llqa-login .lgn-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(26,20,5,.25);border-top-color:#1A1405;animation:lgnSpin .8s linear infinite}
#llqa-login .lgn-next{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:16px 0 0;color:#B7C0E0;font-size:12.5px}
#llqa-login .lgn-step{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;font-size:12px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.11);color:#DDE3F7}
#llqa-login .lgn-step svg{color:#7FE3C4}
#llqa-login .lgn-sep{color:#B7C0E0}
#llqa-login .lgn-help{margin:16px 0 0;color:#AEB7D9;font-size:13px;line-height:1.5}
#llqa-login .lgn-link{padding:0;border:0;background:none;color:#F1D592;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
#llqa-login .lgn-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 10px;margin:0;color:#A3ACCE;font-size:12px;text-align:center}
#llqa-login .lgn-foot span{display:inline-flex;align-items:center;gap:6px}
#llqa-login .lgn-foot svg{color:#7FE3C4}
#llqa-login .lgn-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (prefers-reduced-motion:reduce){#llqa-login *,#llqa-login *::before,#llqa-login *::after{animation:none !important;transition:none !important}}
`;
// the night behind the page: aurora, the academy's star lattice, the stars and a little grain
const LLQA_LGN_SKY1 = llqaLgnSky(70, 7);
const LLQA_LGN_SKY2 = llqaLgnSky(40, 101);
const LLQALgnBackdrop = React.memo(() =>
  React.createElement(
    "div",
    { className: "lgn-bg", "aria-hidden": "true" },
    React.createElement("div", { className: "lgn-aurora" }, ["lgn-a1", "lgn-a2", "lgn-a3", "lgn-a4"].map((k) => React.createElement("i", { key: k, className: k }))),
    React.createElement(
      "svg",
      { className: "lgn-lattice" },
      React.createElement(
        "defs",
        null,
        React.createElement(
          "pattern",
          { id: "lgn-pat", width: 96, height: 96, patternUnits: "userSpaceOnUse" },
          React.createElement("polygon", { points: llqaLgnStar(48, 26) }),
          React.createElement("path", { d: "M48 0V22M48 74V96M0 48H22M74 48H96" }),
          React.createElement("circle", { cx: 0, cy: 0, r: 1.6 }),
          React.createElement("circle", { cx: 96, cy: 0, r: 1.6 }),
          React.createElement("circle", { cx: 0, cy: 96, r: 1.6 }),
          React.createElement("circle", { cx: 96, cy: 96, r: 1.6 }),
        ),
      ),
      React.createElement("rect", { width: "100%", height: "100%", fill: "url(#lgn-pat)" }),
    ),
    React.createElement("div", { className: "lgn-sky", style: { boxShadow: LLQA_LGN_SKY1 } }),
    React.createElement("div", { className: "lgn-sky lgn-s2", style: { boxShadow: LLQA_LGN_SKY2 } }),
    React.createElement("div", { className: "lgn-grain" }),
  ),
);
// the academy's mark: its own logo (from the sign-in directory), or the gold eight-pointed star
const LLQALgnMark = ({ brand }) =>
  React.createElement(
    "div",
    { className: "lgn-mark" },
    brand && brand.logoDataUrl
      ? React.createElement("img", { src: brand.logoDataUrl, alt: "", style: { width: brand.logoFit === "stretch" ? "100%" : "auto", height: brand.logoFit === "stretch" ? "100%" : "auto", objectFit: brand.logoFit === "cover" ? "cover" : brand.logoFit === "stretch" ? "fill" : "contain", background: brand.logoBg || "transparent" } })
      : React.createElement(
          "svg",
          { width: 40, height: 40, viewBox: "0 0 40 40", "aria-hidden": "true" },
          React.createElement(
            "defs",
            null,
            React.createElement("linearGradient", { id: "lgn-gold", x1: 0, y1: 0, x2: 1, y2: 1 }, React.createElement("stop", { offset: "0", stopColor: "#F5DFA3" }), React.createElement("stop", { offset: "1", stopColor: "#C9952B" })),
          ),
          React.createElement("polygon", { points: llqaLgnStar(20, 18), fill: "url(#lgn-gold)" }),
          React.createElement("polygon", { points: llqaLgnStar(20, 11.5), fill: "none", stroke: "#0E1436", strokeWidth: 1.4, strokeLinejoin: "round" }),
          React.createElement("circle", { cx: 20, cy: 20, r: 3.2, fill: "#0E1436" }),
        ),
  );
// the story beside the sign-in: the Bismillah, the academy, what the CRM holds and how it is kept safe
const LLQALgnStory = React.memo(({ brand }) =>
  React.createElement(
    "section",
    { className: "lgn-story", "aria-label": "Let's Learn Quran Academy" },
    React.createElement("div", { className: "lgn-bism", lang: "ar", dir: "rtl" }, LLQA_LGN_BISM),
    React.createElement(
      "div",
      { className: "lgn-brand" },
      React.createElement(LLQALgnMark, { brand }),
      React.createElement("div", { style: { textAlign: "left" } }, React.createElement("b", null, "Let's Learn Quran Academy"), React.createElement("small", null, "Academy CRM")),
    ),
    React.createElement("h2", { className: "lgn-head" }, "Your academy,", React.createElement("br", null), React.createElement("em", null, "in perfect order.")),
    React.createElement("p", { className: "lgn-sub" }, "Students, classes, attendance, fees, payroll and the parents' portal \u2014 together in one secure place."),
    React.createElement(
      "ul",
      { className: "lgn-points" },
      [
        ["key-round", "Your own PIN or password"],
        ["clock", "Sign-in time kept for attendance"],
        ["shield-check", "Every sign-in recorded"],
      ].map(([ic, t]) => React.createElement("li", { key: t }, React.createElement("span", null, React.createElement(LLQALgnIcon, { name: ic, size: 15 })), t)),
    ),
  ),
);
// the academy's star, turning slowly behind the sign-in card (seen through its frosted glass)
const LLQALgnOrbit = React.memo(() =>
  React.createElement(
    "svg",
    { className: "lgn-orbit", viewBox: "0 0 640 640", "aria-hidden": "true" },
    React.createElement("polygon", { className: "lgn-o1", points: llqaLgnStar(320, 300) }),
    React.createElement("polygon", { className: "lgn-o2", points: llqaLgnStar(320, 232) }),
    React.createElement("polygon", { className: "lgn-o3", points: llqaLgnStar(320, 164) }),
    React.createElement("polygon", { className: "lgn-o4", points: llqaLgnStar(320, 98) }),
    React.createElement("g", { className: "lgn-ring" }, React.createElement("circle", { cx: 320, cy: 88, r: 4 })),
    React.createElement("circle", { cx: 320, cy: 320, r: 5 }),
  ),
);
// who is signing in: a name from the list (or a teacher's code), or a family's Parent ID
const LLQALgnWho = ({ people, text, who, loading, onText, onPick, onClear, inputRef, bad }) => {
  const [open, setOpen] = React.useState(false);
  const [hi, setHi] = React.useState(0);
  const blurT = React.useRef(0);
  const list = React.useMemo(() => (who ? [] : llqaLgnFind(people, text).slice(0, 50)), [people, text, who]);
  const pid = !who ? llqaLgnPid(text) : "";
  const shown = open && !who && String(text || "").indexOf("@") < 0 && (list.length > 0 || pid || loading || String(text || "").trim()); // v94: an email needs no list
  React.useEffect(() => setHi(0), [text]);
  const pick = (p) => {
    onPick(p);
    setOpen(false);
  };
  const keyDown = (e) => {
    if (who) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHi((i) => Math.min(i + 1, Math.max(0, list.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && open && list[hi]) {
      e.preventDefault();
      pick(list[hi]);
    } else if (e.key === "Escape") setOpen(false);
  };
  const up = !!who || !!String(text || "").length;
  return React.createElement(
    "div",
    { className: "lgn-who" },
    React.createElement(
      "div",
      { className: "lgn-field" + (up ? " is-up" : "") + (bad ? " is-bad" : ""), onClick: () => inputRef.current && inputRef.current.focus() },
      who ? React.createElement("span", { className: "lgn-ava " + llqaLgnTone(who.name), "aria-hidden": "true" }, who.kind === "parent" ? React.createElement(LLQALgnIcon, { name: "users", size: 15 }) : who.kind === "mail" ? React.createElement(LLQALgnIcon, { name: "mail", size: 15 }) : llqaLgnInitials(who.name)) : React.createElement("span", { className: "lgn-ic" }, React.createElement(LLQALgnIcon, { name: "user-round" })),
      React.createElement("input", {
        id: "lgn-who",
        ref: inputRef,
        type: "text",
        value: who ? who.name : text,
        autoComplete: "username",
        autoCapitalize: "none",
        title: who && who.kind === "mail" ? who.name : undefined,
        spellCheck: false,
        role: "combobox",
        "aria-expanded": shown ? "true" : "false",
        "aria-controls": "lgn-who-list",
        "aria-autocomplete": "list",
        "aria-activedescendant": shown && list[hi] ? "lgn-opt-" + hi : undefined,
        "aria-describedby": who && who.tag ? "lgn-who-tag" : undefined,
        onChange: (e) => {
          onText(e.target.value);
          setOpen(true);
        },
        onFocus: () => {
          clearTimeout(blurT.current);
          setOpen(true);
        },
        onBlur: () => {
          blurT.current = setTimeout(() => setOpen(false), 120); // a click on the list lands first
        },
        onKeyDown: keyDown,
      }),
      React.createElement("label", { htmlFor: "lgn-who" }, who && who.kind === "mail" ? "Email" : "Email, name or Parent ID"),
      who && who.tag ? React.createElement("span", { className: "lgn-tag", id: "lgn-who-tag" }, who.tag) : null,
      who
        ? React.createElement(
            "button",
            { type: "button", className: "lgn-x", "data-llqa-plain": "", "aria-label": "Not " + who.name + "? Choose someone else", title: "Not you?", onClick: (e) => { e.stopPropagation(); onClear(); } },
            React.createElement(LLQALgnIcon, { name: "x", size: 16 }),
          )
        : null,
    ),
    shown
      ? React.createElement(
          "ul",
          { className: "lgn-list", id: "lgn-who-list", role: "listbox", "aria-label": "People with a sign-in" },
          list.map((p, i) =>
            React.createElement(
              "li",
              { key: p.key, id: "lgn-opt-" + i, role: "option", "aria-selected": i === hi ? "true" : "false", className: "lgn-opt", onMouseDown: (e) => { e.preventDefault(); pick(p); }, onMouseEnter: () => setHi(i) },
              React.createElement("span", { className: "lgn-ava " + llqaLgnTone(p.name), "aria-hidden": "true" }, llqaLgnInitials(p.name)),
              React.createElement("div", null, React.createElement("b", null, p.name), React.createElement("small", null, p.tag + (p.kind === "teacher" ? (p.loc === "WFH" ? " \u00B7 works from home" : " \u00B7 on-site") : ""))),
            ),
          ),
          !list.length && pid
            ? React.createElement(
                "li",
                { key: "pid", id: "lgn-opt-0", role: "option", "aria-selected": "true", className: "lgn-opt", onMouseDown: (e) => { e.preventDefault(); pick(llqaLgnParent(pid)); } },
                React.createElement("span", { className: "lgn-ava lgn-t5", "aria-hidden": "true" }, React.createElement(LLQALgnIcon, { name: "users", size: 15 })),
                React.createElement("div", null, React.createElement("b", null, pid), React.createElement("small", null, "Parent ID \u00B7 the parents' portal")),
              )
            : null,
          !list.length && !pid ? React.createElement("li", { key: "none", className: "lgn-empty", role: "presentation" }, loading ? "Loading names\u2026" : "Not on the list? Admins sign in with their email, families with the Parent ID the academy sent (P-\u2026).") : null,
        )
      : null,
  );
};
// a password, with show / hide and a word about Caps Lock
const LLQALgnPass = ({ id, label, value, onChange, autoComplete, inputRef, bad }) => {
  const [see, setSee] = React.useState(false);
  const [caps, setCaps] = React.useState(false);
  const key = (e) => {
    try {
      setCaps(!!(e.getModifierState && e.getModifierState("CapsLock")));
    } catch (x) {}
  };
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      { className: "lgn-field" + (value ? " is-up" : "") + (bad ? " is-bad" : "") },
      React.createElement("span", { className: "lgn-ic" }, React.createElement(LLQALgnIcon, { name: "lock" })),
      React.createElement("input", { id, ref: inputRef, type: see ? "text" : "password", value, autoComplete: autoComplete || "current-password", spellCheck: false, onChange: (e) => onChange(e.target.value), onKeyDown: key, onKeyUp: key, onBlur: () => setCaps(false) }),
      React.createElement("label", { htmlFor: id }, label),
      React.createElement(
        "button",
        { type: "button", className: "lgn-eye", "data-llqa-plain": "", "aria-label": see ? "Hide " + label.toLowerCase() : "Show " + label.toLowerCase(), "aria-pressed": see ? "true" : "false", onClick: () => setSee((s) => !s) },
        React.createElement(LLQALgnIcon, { name: see ? "eye-off" : "eye", size: 18 }),
      ),
    ),
    caps ? React.createElement("div", { className: "lgn-caps", role: "status" }, React.createElement(LLQALgnIcon, { name: "arrow-big-up", size: 15 }), "Caps Lock is on") : null,
  );
};
// a 6-digit PIN: six boxes over one real field (numbers only)
const LLQALgnPinField = ({ value, onChange, inputRef, code }) => {
  const [see, setSee] = React.useState(!!code); // v94: code — the 6-digit code from the mail (shown; the browser offers it)
  const [focus, setFocus] = React.useState(false);
  const v = String(value || "").replace(/\D/g, "").slice(0, 6);
  return React.createElement(
    "div",
    null,
    React.createElement(
      "div",
      { className: "lgn-pin-top" },
      React.createElement("label", { htmlFor: "lgn-pin" }, code ? "6-digit code" : "6-digit PIN"),
      code ? null : React.createElement(
        "button",
        { type: "button", className: "lgn-eye", "data-llqa-plain": "", "aria-label": see ? "Hide the PIN" : "Show the PIN", "aria-pressed": see ? "true" : "false", onClick: () => setSee((s) => !s) },
        React.createElement(LLQALgnIcon, { name: see ? "eye-off" : "eye", size: 17 }),
      ),
    ),
    React.createElement(
      "div",
      { className: "lgn-pin" + (focus ? " is-focus" : "") },
      [0, 1, 2, 3, 4, 5].map((i) =>
        React.createElement(
          "div",
          { key: i, className: "lgn-pin-box" + (i < v.length ? " is-on" : "") + (i === Math.min(v.length, 5) ? " is-cur" : ""), "aria-hidden": "true" },
          i < v.length ? React.createElement("span", null, see ? v.charAt(i) : "\u2022") : null,
        ),
      ),
      React.createElement("input", {
        id: "lgn-pin",
        ref: inputRef,
        type: see ? "text" : "password",
        inputMode: "numeric",
        pattern: "[0-9]*",
        maxLength: code ? 12 : 6, // a pasted "123 456" too
        autoComplete: code ? "one-time-code" : "current-password",
        value: v,
        onChange: (e) => onChange(String(e.target.value || "").replace(/\D/g, "").slice(0, 6)),
        onFocus: () => setFocus(true),
        onBlur: () => setFocus(false),
      }),
    ),
  );
};
// v94: the second step's own parts, in every design (their colours are the design's own)
const LLQA_LGN_STEP_CSS = `
#llqa-login .lgn-trust{display:flex;align-items:center;gap:10px;margin:2px 0 0;cursor:pointer}
#llqa-login .lgn-trust input{appearance:auto;-webkit-appearance:auto;flex:none;width:18px !important;height:18px !important;min-width:0;margin:0 !important;padding:0 !important;accent-color:currentColor;cursor:pointer}
#llqa-login .lgn-links{display:flex;flex-wrap:wrap;gap:10px 22px}
#llqa-login .lgn-links .lgn-link:disabled{opacity:.75;cursor:default;text-decoration:none;font-variant-numeric:tabular-nums}
`;
// what comes after the sign-in for this person
const LLQALgnNext = ({ who }) => {
  if (!who) return null;
  let steps = null, lead = "Next:";
  // v91: what really follows (the network, code and face steps were never real checks and are gone)
  if (who.kind === "teamlead") steps = [["clock", "Sign-in time kept"], ["users", "Your team"], ["calendar", "Today's classes"]];
  else if (who.kind === "teacher") steps = [["clock", "Sign-in time kept"], ["calendar", "Your timetable"], ["book-open", "Your students"]];
  else if (who.kind === "parent") {
    lead = "You'll see:";
    steps = [["book-open", "Progress"], ["calendar", "Attendance"], ["receipt", "Invoices"]];
  }
  if (!steps) return null;
  return React.createElement(
    "div",
    { className: "lgn-next" },
    React.createElement("span", null, lead),
    steps.map(([ic, t], i) => [
      i ? React.createElement("span", { key: "s" + i, className: "lgn-sep", "aria-hidden": "true" }, "\u2192") : null,
      React.createElement("span", { key: t, className: "lgn-step" }, React.createElement(LLQALgnIcon, { name: ic, size: 14 }), t),
    ]),
  );
};

/* ---------- v88: a second sign-in page, Dawn — and the academy's choice between them ----------
   Night (v87) stays as it is. Dawn is its opposite: light and calm, one centred column — the academy's name in a
   serif, one clean card on a soft morning sky with the sun rising behind it. The academy chooses in Settings →
   Appearance → Sign-in page: Night, Dawn, or a new one each time the page opens; the choice reaches every computer
   through the sign-in directory (readable before a sign-in), and each computer remembers it so the page opens
   straight in the chosen design. */
const LLQA_LGN_LOOKS = ["night", "dawn", "pearl", "meridian"]; // v89: and Pearl; v90: and Meridian
const LLQA_LGN_LOOK_KEY = "llqa_signin_look_v1";
// the designs a computer takes in turn: all four (a new one each time), or the academy's own pick (custom), always in
// the usual order
const llqaLgnLookSet = (set) => {
  const s = LLQA_LGN_LOOKS.filter((k) => Array.isArray(set) && set.indexOf(k) >= 0);
  return s.length ? s : LLQA_LGN_LOOKS.slice();
};
// "custom:dawn,meridian" (v90): the designs ticked in Settings
const llqaLgnLookPick = (v) => {
  const m = /^custom:(.*)$/.exec(String(v || ""));
  return m ? llqaLgnLookSet(m[1].split(",")) : null;
};
const llqaLgnLookGet = () => {
  try {
    const o = JSON.parse(localStorage.getItem(LLQA_LGN_LOOK_KEY) || "{}") || {};
    return { mode: o.mode === "rotate" || LLQA_LGN_LOOKS.indexOf(o.mode) >= 0 ? o.mode : "night", last: LLQA_LGN_LOOKS.indexOf(o.last) >= 0 ? o.last : "", set: llqaLgnLookSet(o.set) };
  } catch (e) {
    return { mode: "night", last: "", set: LLQA_LGN_LOOKS.slice() };
  }
};
const llqaLgnLookPut = (mode, last, set) => {
  try {
    localStorage.setItem(LLQA_LGN_LOOK_KEY, JSON.stringify(set ? { mode, last, set } : { mode, last }));
  } catch (e) {}
};
const llqaLgnLookNext = (last, set) => set[(set.indexOf(last) + 1) % set.length];
// the design this page opens in: the chosen one, or (taking turns) the one after the last shown here
const llqaLgnLookStart = () => {
  const o = llqaLgnLookGet();
  if (o.mode !== "rotate") return o.mode;
  // signing out: the page is about to start again, and that opening is the one that gets the next design
  if (window.__llqaLeaving) return o.set.indexOf(o.last) >= 0 ? o.last : o.set[0];
  const next = llqaLgnLookNext(o.last, o.set);
  llqaLgnLookPut("rotate", next, o.set);
  return next;
};
// the academy's choice, as the sign-in directory says (or as Settings just saved it): remembered on this computer. The
// page shown now changes to a chosen design, and when it isn't one of the ticked ones it gives way to the next that is;
// otherwise taking turns starts from the next opening
const llqaLgnLookLearn = (mode, shown) => {
  const pick = llqaLgnLookPick(mode);
  const turn = mode === "rotate" || !!pick;
  if (!turn && LLQA_LGN_LOOKS.indexOf(mode) < 0) return shown;
  const o = llqaLgnLookGet();
  if (turn) {
    const set = pick || LLQA_LGN_LOOKS.slice();
    const now = set.indexOf(shown) >= 0 ? shown : llqaLgnLookNext(shown, set);
    if (o.mode !== "rotate" || o.set.join() !== set.join() || now !== shown) llqaLgnLookPut("rotate", now, set);
    return now;
  }
  if (o.mode !== mode || o.last !== mode) llqaLgnLookPut(mode, mode);
  return mode;
};
const LLQA_LGN_DAWN_CSS = `
#llqa-login.lgn-dawn{position:relative;min-height:100vh;min-height:100dvh;overflow:hidden;isolation:isolate;color:#0F1A2E;background:#F4F1EA;font-family:var(--font);-webkit-font-smoothing:antialiased}
#llqa-login.lgn-dawn *,#llqa-login.lgn-dawn *::before,#llqa-login.lgn-dawn *::after{box-sizing:border-box}
#llqa-login .lgn-dbg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:linear-gradient(180deg,#F9F5EE 0%,#EFF4F1 50%,#E5ECF8 100%)}
#llqa-login .lgn-dbg i{position:absolute;display:block;border-radius:50%}
#llqa-login .lgn-d1{width:70vmax;height:70vmax;right:-24vmax;top:-30vmax;background:radial-gradient(circle,rgba(250,200,140,.55),rgba(250,200,140,0) 62%);animation:lgnDawnA 30s ease-in-out infinite alternate}
#llqa-login .lgn-d2{width:64vmax;height:64vmax;left:-26vmax;top:8vmax;background:radial-gradient(circle,rgba(110,214,184,.42),rgba(110,214,184,0) 62%);animation:lgnDawnB 34s ease-in-out infinite alternate}
#llqa-login .lgn-d3{width:72vmax;height:72vmax;right:-20vmax;bottom:-40vmax;background:radial-gradient(circle,rgba(132,172,245,.42),rgba(132,172,245,0) 62%);animation:lgnDawnA 38s ease-in-out infinite alternate-reverse}
#llqa-login .lgn-d4{width:36vmax;height:36vmax;left:22vmax;bottom:-16vmax;background:radial-gradient(circle,rgba(200,180,245,.34),rgba(200,180,245,0) 64%);animation:lgnDawnB 28s ease-in-out infinite alternate-reverse}
@keyframes lgnDawnA{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(-7vmax,5vmax,0) scale(1.1)}}
@keyframes lgnDawnB{from{transform:translate3d(0,0,0) scale(1.06)}to{transform:translate3d(6vmax,-5vmax,0) scale(.94)}}
#llqa-login .lgn-dwrap{position:relative;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:36px 16px 24px}
#llqa-login .lgn-dsunw{position:absolute;left:50%;top:37px;width:0;height:0;pointer-events:none;z-index:-1;animation:lgnSunrise 2.2s cubic-bezier(.2,.8,.2,1) both}
#llqa-login .lgn-dsun{position:absolute;left:-310px;top:-310px;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle at 50% 50%,rgba(255,226,170,.95) 0%,rgba(255,206,150,.55) 26%,rgba(255,196,150,.18) 48%,rgba(255,196,150,0) 66%);animation:lgnSunFloat 12s ease-in-out infinite alternate}
@keyframes lgnSunrise{from{transform:translateY(140px) scale(.85);opacity:0}to{transform:none;opacity:1}}
@keyframes lgnSunFloat{from{transform:translateY(0)}to{transform:translateY(-14px)}}
#llqa-login .lgn-drings{position:absolute;left:50%;top:37px;width:0;height:0;pointer-events:none;z-index:-1}
#llqa-login .lgn-drings b{position:absolute;left:-320px;top:-320px;width:640px;height:640px;border-radius:50%;border:1px solid rgba(201,149,43,.32);opacity:0;animation:lgnRipple 9s cubic-bezier(.2,.6,.3,1) infinite}
#llqa-login .lgn-drings b:nth-child(2){animation-delay:3s}
#llqa-login .lgn-drings b:nth-child(3){animation-delay:6s}
@keyframes lgnRipple{0%{transform:scale(.55);opacity:0}18%{opacity:.9}100%{transform:scale(1.55);opacity:0}}
#llqa-login .lgn-dbism{position:relative;z-index:1;font-family:"Amiri Quran","Amiri","Scheherazade New","Noto Naskh Arabic","Traditional Arabic",serif;font-size:21px;line-height:1.6;color:#7A5518;animation:lgnDUp .9s cubic-bezier(.2,.8,.2,1) both}
#llqa-login .lgn-dbrand{position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;animation:lgnDUp .9s .06s cubic-bezier(.2,.8,.2,1) both}
#llqa-login .lgn-dmark{position:relative;width:74px;height:74px;border-radius:50%;display:grid;place-items:center}
#llqa-login .lgn-dmark::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,#0E7C66,#E5BE62,#7FD8BE,#8EB8F5,#0E7C66);animation:lgnSpinD 8s linear infinite}
#llqa-login .lgn-dmark::after{content:"";position:absolute;inset:3px;border-radius:50%;background:#FFFFFF;box-shadow:0 10px 24px -10px rgba(31,52,89,.45)}
#llqa-login .lgn-dmark > *{position:relative;z-index:1;max-width:46px;max-height:46px}
#llqa-login .lgn-dmark img{border-radius:10px}
@keyframes lgnSpinD{to{transform:rotate(360deg)}}
#llqa-login .lgn-dname{font-family:"Fraunces",Georgia,"Times New Roman",serif;font-size:23px;font-weight:600;letter-spacing:-.01em;color:#0F1A2E;line-height:1.15}
#llqa-login .lgn-dsmall{margin-top:4px;color:#4A5873;font-size:11.5px;font-weight:600;letter-spacing:.2em;text-transform:uppercase}
#llqa-login .lgn-dside{width:100%;display:flex;flex-direction:column;align-items:center;gap:16px;animation:lgnDUp 1s .14s cubic-bezier(.16,1,.3,1) both}
@keyframes lgnDUp{from{opacity:0;transform:translateY(22px) scale(.985)}to{opacity:1;transform:none}}
#llqa-login.lgn-dawn .lgn-card{position:relative;width:100%;max-width:440px;padding:36px 34px 30px;border-radius:28px;background:rgba(255,255,255,.78);border:1px solid rgba(255,255,255,.95);box-shadow:inset 0 1px 0 #FFFFFF,0 34px 70px -34px rgba(31,52,89,.42),0 10px 26px -14px rgba(31,52,89,.16);-webkit-backdrop-filter:blur(22px) saturate(160%);backdrop-filter:blur(22px) saturate(160%)}
#llqa-login.lgn-dawn .lgn-card::before{content:"";position:absolute;left:34px;right:34px;top:0;height:2px;border-radius:0 0 2px 2px;background:linear-gradient(90deg,transparent,#E5BE62 25%,#0E7C66 75%,transparent);opacity:.75}
#llqa-login.lgn-dawn .lgn-card > .lgn-title,#llqa-login.lgn-dawn .lgn-card > .lgn-lead,#llqa-login.lgn-dawn .lgn-card > .lgn-form{animation:lgnDUp .8s .26s cubic-bezier(.16,1,.3,1) both}
#llqa-login.lgn-dawn .lgn-card > .lgn-lead{animation-delay:.34s}
#llqa-login.lgn-dawn .lgn-card > .lgn-form{animation-delay:.42s}
#llqa-login.lgn-dawn .lgn-shake-0{animation:lgnShakeA .45s cubic-bezier(.36,.07,.19,.97) both}
#llqa-login.lgn-dawn .lgn-shake-1{animation:lgnShakeB .45s cubic-bezier(.36,.07,.19,.97) both}
@keyframes lgnShakeA{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-5px)}40%,60%{transform:translateX(5px)}}
@keyframes lgnShakeB{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-5px)}40%,60%{transform:translateX(5px)}}
#llqa-login.lgn-dawn .lgn-title{margin:0 0 6px;font-family:"Fraunces",Georgia,"Times New Roman",serif;font-size:34px;line-height:1.12;font-weight:600;letter-spacing:-.015em;color:#0F1A2E;overflow-wrap:anywhere}
#llqa-login.lgn-dawn .lgn-lead{margin:0 0 24px;color:#4A5873;font-size:15px;line-height:1.55}
#llqa-login.lgn-dawn .lgn-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin:0}
#llqa-login.lgn-dawn .lgn-who{position:relative}
#llqa-login.lgn-dawn .lgn-field{position:relative;display:flex;align-items:center;gap:10px;height:58px;padding:0 12px 0 14px;border-radius:16px;background:#FFFFFF;border:1px solid #D6DEE8;box-shadow:0 1px 2px rgba(31,52,89,.05);transition:border-color .2s,box-shadow .25s;cursor:text}
#llqa-login.lgn-dawn .lgn-field:hover{border-color:#B9C6D6}
#llqa-login.lgn-dawn .lgn-field:focus-within{border-color:#0E7C66;box-shadow:0 0 0 4px rgba(14,124,102,.14),0 8px 22px -14px rgba(14,124,102,.55)}
#llqa-login.lgn-dawn .lgn-field.is-bad{border-color:#E11D48}
#llqa-login.lgn-dawn .lgn-ic{flex:none;display:grid;place-items:center;width:22px;color:#7A869C;transition:color .2s}
#llqa-login.lgn-dawn .lgn-field:focus-within .lgn-ic{color:#0E7C66}
#llqa-login.lgn-dawn .lgn-field input{flex:1 1 0;width:0 !important;min-width:0;height:100% !important;margin:0 !important;padding:21px 0 5px !important;border:0 !important;border-radius:0 !important;outline:0 !important;background:transparent !important;background-color:transparent !important;box-shadow:none !important;color:#0F1A2E !important;-webkit-text-fill-color:#0F1A2E;caret-color:#0E7C66;font:500 15.5px/1.2 var(--font) !important;text-overflow:ellipsis;transition:none !important}
#llqa-login.lgn-dawn .lgn-field input:-webkit-autofill{-webkit-box-shadow:0 0 0 40px #FFFFFF inset !important;-webkit-text-fill-color:#0F1A2E}
#llqa-login.lgn-dawn .lgn-field label{position:absolute;left:46px;top:50%;transform:translateY(-50%);color:#5B6880;font-size:15px;font-weight:500;pointer-events:none;white-space:nowrap;transition:top .18s ease,font-size .18s ease,color .18s ease}
#llqa-login.lgn-dawn .lgn-field.is-up label,#llqa-login.lgn-dawn .lgn-field:focus-within label{top:15px;font-size:11.5px;letter-spacing:.3px;color:#5B6880}
#llqa-login.lgn-dawn .lgn-field:focus-within label{color:#0B6A57}
#llqa-login.lgn-dawn .lgn-ava{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;color:#0F1A2E;font-size:12px;font-weight:800}
#llqa-login.lgn-dawn .lgn-t0{background:#BFEBDD}#llqa-login.lgn-dawn .lgn-t1{background:#CFDCFB}#llqa-login.lgn-dawn .lgn-t2{background:#F6E2B4}#llqa-login.lgn-dawn .lgn-t3{background:#E2D6FA}#llqa-login.lgn-dawn .lgn-t4{background:#FBD5CF}#llqa-login.lgn-dawn .lgn-t5{background:#CDEFF6}
#llqa-login.lgn-dawn .lgn-tag{flex:none;max-width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 10px;border-radius:999px;background:rgba(14,124,102,.09);border:1px solid rgba(14,124,102,.26);color:#0B5F4F;font-size:11.5px;font-weight:600}
@media (max-width:430px){#llqa-login.lgn-dawn .lgn-tag{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}}
#llqa-login.lgn-dawn .lgn-x,#llqa-login.lgn-dawn .lgn-eye{flex:none;display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:#5B6880;cursor:pointer;transition:background-color .2s,color .2s}
#llqa-login.lgn-dawn .lgn-x:hover,#llqa-login.lgn-dawn .lgn-eye:hover{background:#EEF2F7;color:#0F1A2E}
#llqa-login.lgn-dawn .lgn-x:focus-visible,#llqa-login.lgn-dawn .lgn-eye:focus-visible,#llqa-login.lgn-dawn .lgn-link:focus-visible{outline:2px solid #0E7C66;outline-offset:2px}
#llqa-login.lgn-dawn .lgn-list{position:absolute;z-index:6;left:0;right:0;top:calc(100% + 8px);max-height:300px;overflow:auto;margin:0;padding:6px;list-style:none;border-radius:18px;background:#FFFFFF;border:1px solid #E1E7EF;box-shadow:0 26px 50px -22px rgba(31,52,89,.42);scrollbar-width:thin;animation:lgnDDrop .18s ease both}
@keyframes lgnDDrop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
#llqa-login.lgn-dawn .lgn-opt{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:12px;color:#0F1A2E;cursor:pointer}
#llqa-login.lgn-dawn .lgn-opt[aria-selected="true"]{background:#F0F4F8}
#llqa-login.lgn-dawn .lgn-opt b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#llqa-login.lgn-dawn .lgn-opt small{display:block;margin-top:2px;color:#5B6880;font-size:12px}
#llqa-login.lgn-dawn .lgn-opt > div{min-width:0}
#llqa-login.lgn-dawn .lgn-empty{padding:12px;color:#4A5873;font-size:13px;line-height:1.45}
#llqa-login.lgn-dawn .lgn-pin-top{display:flex;align-items:center;justify-content:space-between;margin:0 2px 8px;color:#334155;font-size:12.5px;font-weight:600;letter-spacing:.3px}
#llqa-login.lgn-dawn .lgn-pin-top .lgn-eye{width:30px;height:30px}
#llqa-login.lgn-dawn .lgn-pin{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
#llqa-login.lgn-dawn .lgn-pin-box{height:58px;border-radius:14px;display:grid;place-items:center;background:#FFFFFF;border:1px solid #D6DEE8;color:#0F1A2E;font:700 22px/1 var(--font);transition:border-color .2s,box-shadow .2s,transform .2s}
#llqa-login.lgn-dawn .lgn-pin-box.is-on{border-color:rgba(14,124,102,.55);transform:translateY(-1px)}
#llqa-login.lgn-dawn .lgn-pin-box.is-on span{animation:lgnDPop .22s ease both}
@keyframes lgnDPop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
#llqa-login.lgn-dawn .lgn-pin.is-focus .lgn-pin-box.is-cur{border-color:#0E7C66;box-shadow:0 0 0 4px rgba(14,124,102,.14)}
#llqa-login.lgn-dawn .lgn-pin.is-focus .lgn-pin-box.is-cur::after{content:"";width:2px;height:24px;background:#0E7C66;animation:lgnDBlink 1s steps(1) infinite}
@keyframes lgnDBlink{50%{opacity:0}}
#llqa-login.lgn-dawn .lgn-pin input{position:absolute;inset:0;width:100% !important;height:100% !important;margin:0 !important;padding:0 !important;opacity:0 !important;border:0 !important;background:transparent !important;box-shadow:none !important;color:transparent !important;caret-color:transparent;font-size:16px !important;cursor:text}
@media (max-width:400px){#llqa-login.lgn-dawn .lgn-pin{gap:7px}#llqa-login.lgn-dawn .lgn-pin-box{height:52px}}
#llqa-login.lgn-dawn .lgn-caps{display:flex;align-items:center;gap:6px;margin:-6px 2px 0;color:#8A6420;font-size:12.5px;font-weight:600}
#llqa-login.lgn-dawn .lgn-err{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:14px;background:#FEF2F2;border:1px solid #FECACA;color:#9F1239;font-size:13.5px;line-height:1.45;animation:lgnDDrop .25s ease both}
#llqa-login.lgn-dawn .lgn-err span:first-child{flex:none;margin-top:1px;color:#E11D48}
#llqa-login.lgn-dawn .lgn-ok{padding:11px 13px;border-radius:14px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:13.5px;line-height:1.45}
#llqa-login.lgn-dawn .lgn-go{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:56px;margin:4px 0 0;padding:0 18px;border:0;border-radius:16px;cursor:pointer;color:#FFFFFF;font:700 16px/1 var(--font);letter-spacing:.2px;background:linear-gradient(180deg,#118A71 0%,#0D6E5B 55%,#0A5C4C 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 14px 30px -14px rgba(13,110,91,.8);transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .25s,filter .2s}
#llqa-login.lgn-dawn .lgn-go::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.32) 50%,transparent 65%);transform:translateX(-120%);transition:transform .85s cubic-bezier(.2,.8,.2,1);pointer-events:none}
#llqa-login.lgn-dawn .lgn-go:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 20px 36px -14px rgba(13,110,91,.85)}
#llqa-login.lgn-dawn .lgn-go:hover:not(:disabled)::after{transform:translateX(120%)}
#llqa-login.lgn-dawn .lgn-go:active:not(:disabled){transform:scale(.985)}
#llqa-login.lgn-dawn .lgn-go:disabled{cursor:progress;filter:saturate(.75)}
#llqa-login.lgn-dawn .lgn-go:focus-visible{outline:2px solid #0F1A2E;outline-offset:3px}
#llqa-login.lgn-dawn .lgn-go svg{transition:transform .25s}
#llqa-login.lgn-dawn .lgn-go:hover:not(:disabled) svg{transform:translateX(3px)}
#llqa-login.lgn-dawn .lgn-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#FFFFFF;animation:lgnSpinD .8s linear infinite}
#llqa-login.lgn-dawn .lgn-next{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:16px 0 0;color:#4A5873;font-size:12.5px}
#llqa-login.lgn-dawn .lgn-step{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:999px;background:#F1F5F9;border:1px solid #E2E8F0;color:#334155;font-size:12px}
#llqa-login.lgn-dawn .lgn-step svg{color:#0E7C66}
#llqa-login.lgn-dawn .lgn-sep{color:#475569}
#llqa-login.lgn-dawn .lgn-help{margin:16px 0 0;color:#4A5873;font-size:13px;line-height:1.5}
#llqa-login.lgn-dawn .lgn-link{padding:0;border:0;background:none;color:#0B6A57;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
#llqa-login.lgn-dawn .lgn-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 12px;margin:0;color:#334155;font-size:12px;text-align:center}
#llqa-login.lgn-dawn .lgn-foot span{display:inline-flex;align-items:center;gap:6px}
#llqa-login.lgn-dawn .lgn-foot svg{color:#0E7C66}
@media (max-width:480px){#llqa-login.lgn-dawn .lgn-card{padding:28px 20px 22px;border-radius:24px}#llqa-login.lgn-dawn .lgn-title{font-size:30px}#llqa-login .lgn-dname{font-size:21px}#llqa-login .lgn-dsun{left:-230px;top:-230px;width:460px;height:460px}#llqa-login .lgn-drings b{left:-240px;top:-240px;width:480px;height:480px}}
@media (max-height:780px){#llqa-login .lgn-dwrap{gap:14px;padding:22px 16px 18px}#llqa-login .lgn-dsunw,#llqa-login .lgn-drings{top:50%}#llqa-login .lgn-dbrand{flex-direction:row;gap:12px;text-align:left}#llqa-login .lgn-dmark{width:52px;height:52px}#llqa-login .lgn-dmark > *{max-width:32px;max-height:32px}#llqa-login .lgn-dname{font-size:20px}#llqa-login .lgn-dbism{font-size:19px;line-height:1.4}#llqa-login.lgn-dawn .lgn-card{padding-top:28px;padding-bottom:24px}#llqa-login.lgn-dawn .lgn-lead{margin-bottom:18px}}
@media (prefers-reduced-motion:reduce){#llqa-login.lgn-dawn *,#llqa-login.lgn-dawn *::before,#llqa-login.lgn-dawn *::after{animation:none !important;transition:none !important}}
`;
// Dawn's sky: four soft lights drifting (the sun rises behind the academy's mark, its light spreading in rings)
const LLQALgnDawnSky = React.memo(() =>
  React.createElement(
    "div",
    { className: "lgn-dbg", "aria-hidden": "true" },
    ["lgn-d1", "lgn-d2", "lgn-d3", "lgn-d4"].map((k) => React.createElement("i", { key: k, className: k })),
  ),
);
// Dawn's mark: the academy's logo (or the gold star) in a white disc, a ring of the academy's colors turning around it
const LLQALgnDawnMark = ({ brand }) =>
  React.createElement(
    "div",
    { className: "lgn-dmark" },
    brand && brand.logoDataUrl
      ? React.createElement("img", { src: brand.logoDataUrl, alt: "", style: { objectFit: brand.logoFit === "cover" ? "cover" : "contain", background: brand.logoBg || "transparent" } })
      : React.createElement(
          "svg",
          { width: 40, height: 40, viewBox: "0 0 40 40", "aria-hidden": "true" },
          React.createElement("defs", null, React.createElement("linearGradient", { id: "lgn-dgold", x1: 0, y1: 0, x2: 1, y2: 1 }, React.createElement("stop", { offset: "0", stopColor: "#E8C46D" }), React.createElement("stop", { offset: "1", stopColor: "#A97A1F" }))),
          React.createElement("polygon", { points: llqaLgnStar(20, 18), fill: "url(#lgn-dgold)" }),
          React.createElement("polygon", { points: llqaLgnStar(20, 11.5), fill: "none", stroke: "#FFFFFF", strokeWidth: 1.4, strokeLinejoin: "round" }),
          React.createElement("circle", { cx: 20, cy: 20, r: 3.2, fill: "#0E7C66" }),
        ),
  );

/* ---------- v89: a third sign-in page, Pearl ----------
   Ebony inlaid with mother-of-pearl, as on the academy's Quran stands and boxes. The page is ebony; a mother-of-pearl
   arch stands on its lower edge, alive — drawn by the graphics card, its colours shift as the pointer moves, the way
   real nacre does when it is tilted — and the Bismillah, in Kufic, writes itself into it from right to left. The
   sign-in sits on the ebony itself: no card, a line for each field, a button of pearl. */
const LLQA_LGN_ARCH = "M0 160V68A70 70 0 0 1 50 .92 70 70 0 0 1 100 68V160Z";
const LLQA_LGN_ARCH_MASK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160' preserveAspectRatio='none'%3E%3Cpath d='" + LLQA_LGN_ARCH + "'/%3E%3C/svg%3E\") center/100% 100% no-repeat";
const LLQA_LGN_PEARL_CSS = `
#llqa-login.lgn-pearl{position:relative;min-height:100vh;min-height:100dvh;overflow:hidden;isolation:isolate;color:#EDE6DA;background:#1C1611;font-family:var(--font);-webkit-font-smoothing:antialiased}
#llqa-login.lgn-pearl *,#llqa-login.lgn-pearl *::before,#llqa-login.lgn-pearl *::after{box-sizing:border-box}
#llqa-login.lgn-pearl::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(64vmax 58vmax at 80% 108%,rgba(226,222,240,.12),rgba(226,222,240,0) 62%),linear-gradient(180deg,#221B15 0%,#1C1611 55%,#17120E 100%)}
#llqa-login .lgn-pwrap{--ph:min(91vh,880px);display:grid;grid-template-columns:minmax(0,1fr) auto;min-height:100vh;min-height:100dvh}
#llqa-login .lgn-pcol{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:36px;min-width:0;padding:34px clamp(24px,6.5vw,104px) 30px;animation:lgnPFade 1s .3s ease both}
@keyframes lgnPFade{from{opacity:0}to{opacity:1}}
#llqa-login .lgn-pbrand{display:flex;align-items:center;gap:12px;width:100%;max-width:404px;margin:0;color:#EDE6DA;font-size:14.5px;font-weight:600;letter-spacing:.01em}
#llqa-login .lgn-pmark{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;overflow:hidden;background:linear-gradient(135deg,#F4F1F7 0%,#D9EAE8 38%,#EBDCEF 70%,#F2ECE0 100%)}
#llqa-login .lgn-pmark img{max-width:100%;max-height:100%}
#llqa-login .lgn-pmain{width:100%;max-width:404px}
#llqa-login .lgn-pfoot{width:100%;margin:0;max-width:404px;color:#9A9186;font-size:12.5px;line-height:1.6}
#llqa-login .lgn-parch{position:relative;align-self:end;width:calc(var(--ph)*.625);height:var(--ph);margin:0 clamp(24px,6vw,96px) 0 0;background:linear-gradient(160deg,#ECE8F3 0%,#D7EAE6 30%,#EBDDEC 56%,#DDE3F3 80%,#ECE6DA 100%);-webkit-mask:${LLQA_LGN_ARCH_MASK};mask:${LLQA_LGN_ARCH_MASK};animation:lgnPRise 1.4s cubic-bezier(.2,.8,.2,1) both}
@keyframes lgnPRise{from{opacity:0;transform:translateY(32px)}to{opacity:1;transform:none}}
#llqa-login .lgn-pcanvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .9s ease}
#llqa-login .lgn-pcanvas.is-on{opacity:1}
#llqa-login .lgn-parch.lgn-pnogl .lgn-pcanvas{display:none}
#llqa-login .lgn-pline{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
#llqa-login .lgn-pline path{fill:none;stroke:rgba(28,22,17,.34);stroke-width:.22;stroke-dasharray:1;stroke-dashoffset:1;animation:lgnPDraw 2s .55s cubic-bezier(.65,0,.35,1) forwards}
@keyframes lgnPDraw{to{stroke-dashoffset:0}}
#llqa-login .lgn-pbism{position:absolute;left:7%;right:7%;top:39%;margin:0;text-align:center;font-family:"Reem Kufi","Noto Kufi Arabic","Amiri",serif;font-size:calc(var(--ph)*.054);font-weight:500;line-height:1.7;color:#1C1611;-webkit-mask-image:linear-gradient(270deg,#000 0 40%,transparent 60% 100%);mask-image:linear-gradient(270deg,#000 0 40%,transparent 60% 100%);-webkit-mask-size:300% 100%;mask-size:300% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:0 0;mask-position:0 0;animation:lgnPWrite 2.2s 1s cubic-bezier(.45,0,.25,1) forwards}
@keyframes lgnPWrite{to{-webkit-mask-position:100% 0;mask-position:100% 0}}
#llqa-login.lgn-pearl .lgn-card{position:relative;margin:0;padding:0;background:none;border:0;box-shadow:none}
#llqa-login.lgn-pearl .lgn-title{margin:0 0 12px;font-family:"Reem Kufi",var(--font);font-size:clamp(36px,3.4vw,50px);line-height:1.12;font-weight:600;letter-spacing:-.005em;color:#F3EEE6;overflow-wrap:anywhere}
#llqa-login.lgn-pearl .lgn-title > span{display:inline-block;animation:lgnPWord .75s cubic-bezier(.2,.8,.2,1) both}
@keyframes lgnPWord{from{opacity:0;transform:translateY(.35em);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
#llqa-login.lgn-pearl .lgn-lead{margin:0 0 30px;max-width:38ch;color:#A79E92;font-size:15px;line-height:1.6}
#llqa-login.lgn-pearl .lgn-form{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;margin:0}
#llqa-login.lgn-pearl .lgn-who{position:relative}
#llqa-login.lgn-pearl .lgn-field{position:relative;display:flex;align-items:center;gap:12px;height:68px;padding:26px 0 0;background:transparent;border:0;border-radius:0;box-shadow:inset 0 -1px 0 #4A4037;cursor:text;transition:box-shadow .2s}
#llqa-login.lgn-pearl .lgn-field::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;border-radius:2px;background:linear-gradient(90deg,#F0C9DA,#C8E7EE 35%,#D6CCF4 68%,#F0DDAA);transform:scaleX(0);transform-origin:0 50%;transition:transform .5s cubic-bezier(.2,.8,.2,1)}
#llqa-login.lgn-pearl .lgn-field:focus-within::after{transform:scaleX(1)}
#llqa-login.lgn-pearl .lgn-field:hover{box-shadow:inset 0 -1px 0 #6B5F54}
#llqa-login.lgn-pearl .lgn-field.is-bad{box-shadow:inset 0 -1px 0 #F28B82}
#llqa-login.lgn-pearl .lgn-field.is-bad label{color:#F6B8B1}
#llqa-login.lgn-pearl .lgn-ic{display:none}
#llqa-login.lgn-pearl .lgn-field input{flex:1 1 0;width:0 !important;min-width:0;height:42px !important;margin:0 !important;padding:0 !important;border:0 !important;border-radius:0 !important;outline:0 !important;background:transparent !important;background-color:transparent !important;box-shadow:none !important;color:#F3EEE6 !important;-webkit-text-fill-color:#F3EEE6;caret-color:#E6D3F0;font:500 17px/1.2 var(--font) !important;text-overflow:ellipsis;transition:none !important}
#llqa-login.lgn-pearl .lgn-field input:-webkit-autofill{-webkit-box-shadow:0 0 0 40px #1C1611 inset !important;-webkit-text-fill-color:#F3EEE6}
#llqa-login.lgn-pearl .lgn-field label{position:absolute;left:0;top:2px;color:#A79E92;font-size:13px;font-weight:500;letter-spacing:.01em;pointer-events:none;white-space:nowrap;transition:color .2s}
#llqa-login.lgn-pearl .lgn-field:focus-within label{color:#EDE6DA}
#llqa-login.lgn-pearl .lgn-ava{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#2E2620;border:1px solid #4A4037;color:#EDE6DA;font-size:11px;font-weight:700}
#llqa-login.lgn-pearl .lgn-tag{flex:none;max-width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 10px;border-radius:999px;border:1px solid #4A4037;color:#CFC6BA;font-size:12px;font-weight:500}
#llqa-login.lgn-pearl .lgn-x,#llqa-login.lgn-pearl .lgn-eye{flex:none;display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:#A79E92;cursor:pointer;transition:color .2s,background-color .2s}
#llqa-login.lgn-pearl .lgn-x:hover,#llqa-login.lgn-pearl .lgn-eye:hover{color:#F3EEE6;background:#2A221C}
#llqa-login.lgn-pearl .lgn-x:focus-visible,#llqa-login.lgn-pearl .lgn-eye:focus-visible,#llqa-login.lgn-pearl .lgn-link:focus-visible,#llqa-login.lgn-pearl .lgn-opt:focus-visible{outline:2px solid #EDE6DA;outline-offset:2px}
#llqa-login.lgn-pearl .lgn-list{position:absolute;z-index:6;left:0;right:0;top:calc(100% + 8px);max-height:300px;overflow:auto;margin:0;padding:6px;list-style:none;border-radius:16px;background:#27201A;border:1px solid #3B322A;box-shadow:0 28px 60px -24px rgba(0,0,0,.8);scrollbar-width:thin;animation:lgnPDrop .18s ease both}
@keyframes lgnPDrop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
#llqa-login.lgn-pearl .lgn-opt{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:11px;color:#EDE6DA;cursor:pointer}
#llqa-login.lgn-pearl .lgn-opt[aria-selected="true"]{background:#352B23}
#llqa-login.lgn-pearl .lgn-opt b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#llqa-login.lgn-pearl .lgn-opt small{display:block;margin-top:2px;color:#A79E92;font-size:12px}
#llqa-login.lgn-pearl .lgn-opt > div{min-width:0}
#llqa-login.lgn-pearl .lgn-empty{padding:12px;color:#B9B0A4;font-size:13px;line-height:1.45}
#llqa-login.lgn-pearl .lgn-pin-top{display:flex;align-items:center;justify-content:space-between;margin:0 0 4px;color:#A79E92;font-size:13px;font-weight:500}
#llqa-login.lgn-pearl .lgn-pin-top .lgn-eye{width:30px;height:30px}
#llqa-login.lgn-pearl .lgn-pin{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
#llqa-login.lgn-pearl .lgn-pin-box{position:relative;height:56px;display:grid;place-items:center;background:transparent;border:0;border-radius:0;box-shadow:inset 0 -1px 0 #4A4037;color:#F3EEE6;font:600 24px/1 var(--font);transition:box-shadow .2s}
#llqa-login.lgn-pearl .lgn-pin-box.is-on{box-shadow:inset 0 -2px 0 #CFC6BA}
#llqa-login.lgn-pearl .lgn-pin-box.is-on span{animation:lgnPPop .22s ease both}
@keyframes lgnPPop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
#llqa-login.lgn-pearl .lgn-pin.is-focus .lgn-pin-box.is-cur{box-shadow:inset 0 -2px 0 #E2CFEE}
#llqa-login.lgn-pearl .lgn-pin.is-focus .lgn-pin-box.is-cur::after{content:"";width:2px;height:24px;background:#E6D3F0;animation:lgnPBlink 1s steps(1) infinite}
@keyframes lgnPBlink{50%{opacity:0}}
#llqa-login.lgn-pearl .lgn-pin input{position:absolute;inset:0;width:100% !important;height:100% !important;margin:0 !important;padding:0 !important;opacity:0 !important;border:0 !important;background:transparent !important;box-shadow:none !important;color:transparent !important;caret-color:transparent;font-size:16px !important;cursor:text}
#llqa-login.lgn-pearl .lgn-caps{display:flex;align-items:center;gap:6px;margin:-8px 0 0;color:#F0DDAA;font-size:12.5px;font-weight:500}
#llqa-login.lgn-pearl .lgn-err{display:flex;align-items:flex-start;gap:10px;margin:0;padding:2px 0 2px 12px;border-left:2px solid #F28B82;color:#F6B8B1;font-size:13.5px;line-height:1.5;animation:lgnPDrop .25s ease both}
#llqa-login.lgn-pearl .lgn-err span:first-child{display:none}
#llqa-login.lgn-pearl .lgn-ok{padding:2px 0 2px 12px;border-left:2px solid #9ED9C3;color:#BFE8D8;font-size:13.5px;line-height:1.5}
#llqa-login.lgn-pearl .lgn-go{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:58px;margin:8px 0 0;padding:0 22px;border:0;border-radius:999px;cursor:pointer;color:#1C1611;font:600 16px/1 var(--font);letter-spacing:.01em;background:linear-gradient(115deg,#F1ECF6 0%,#D8ECEA 26%,#F2E2EE 50%,#DFE5F7 74%,#F2ECDD 100%);box-shadow:0 16px 36px -18px rgba(214,204,236,.55);transition:transform .25s cubic-bezier(.2,.8,.2,1),box-shadow .3s}
#llqa-login.lgn-pearl .lgn-go::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.8) 50%,transparent 70%);transform:translateX(-110%);pointer-events:none}
#llqa-login.lgn-pearl .lgn-go:hover:not(:disabled)::after{transition:transform .9s cubic-bezier(.2,.8,.2,1);transform:translateX(110%)}
#llqa-login.lgn-pearl .lgn-go:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 20px 40px -16px rgba(214,204,236,.7)}
#llqa-login.lgn-pearl .lgn-go:active:not(:disabled){transform:scale(.985)}
#llqa-login.lgn-pearl .lgn-go:disabled{cursor:progress}
#llqa-login.lgn-pearl .lgn-go:disabled::after{animation:lgnPSheen 1.3s linear infinite}
@keyframes lgnPSheen{from{transform:translateX(-110%)}to{transform:translateX(110%)}}
#llqa-login.lgn-pearl .lgn-go:focus-visible{outline:2px solid #EDE6DA;outline-offset:3px}
#llqa-login.lgn-pearl .lgn-go svg{display:none}
#llqa-login.lgn-pearl .lgn-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(28,22,17,.25);border-top-color:#1C1611;animation:lgnPSpin .8s linear infinite}
@keyframes lgnPSpin{to{transform:rotate(360deg)}}
#llqa-login.lgn-pearl .lgn-next{counter-reset:lgnp;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin:24px 0 0;color:#A79E92;font-size:13px}
#llqa-login.lgn-pearl .lgn-sep{display:none}
#llqa-login.lgn-pearl .lgn-step{counter-increment:lgnp;display:inline-flex;align-items:center;gap:8px;color:#D9D1C5;font-size:13px}
#llqa-login.lgn-pearl .lgn-step > *{display:none !important}
#llqa-login.lgn-pearl .lgn-step::before{content:counter(lgnp);display:grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid #5A4E44;color:#CFC6BA;font-size:11px;font-weight:600}
#llqa-login.lgn-pearl .lgn-help{margin:18px 0 0;color:#A79E92;font-size:13.5px;line-height:1.55}
#llqa-login.lgn-pearl .lgn-link{padding:0;border:0;background:none;color:#EDE6DA;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline;text-decoration-color:#6B5F54;text-underline-offset:4px}
#llqa-login.lgn-pearl .lgn-link:hover{text-decoration-color:#EDE6DA}
#llqa-login.lgn-pearl .lgn-shake-0{animation:lgnPShakeA .45s cubic-bezier(.36,.07,.19,.97) both}
#llqa-login.lgn-pearl .lgn-shake-1{animation:lgnPShakeB .45s cubic-bezier(.36,.07,.19,.97) both}
@keyframes lgnPShakeA{20%,80%{transform:translateX(-2px)}40%,60%{transform:translateX(4px)}50%{transform:translateX(-4px)}}
@keyframes lgnPShakeB{20%,80%{transform:translateX(-2px)}40%,60%{transform:translateX(4px)}50%{transform:translateX(-4px)}}
@media (max-width:430px){#llqa-login.lgn-pearl .lgn-tag{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}}
@media (max-width:420px){#llqa-login.lgn-pearl .lgn-pin{gap:8px}}
@media (max-width:900px){
 #llqa-login .lgn-pwrap{--ph:min(34vh,300px);grid-template-columns:minmax(0,1fr);align-content:start}
 #llqa-login .lgn-pcol{display:contents}
 #llqa-login .lgn-pbrand{order:1;padding:20px 20px 0}
 #llqa-login .lgn-parch{order:2;justify-self:center;align-self:start;margin:20px 0 0}
 #llqa-login .lgn-pbism{font-size:calc(var(--ph)*.064)}
 #llqa-login .lgn-pline path{stroke-width:.5}
 #llqa-login .lgn-pmain{order:3;max-width:none;padding:28px 20px 0}
 #llqa-login .lgn-pfoot{order:4;max-width:none;padding:28px 20px 26px}
 #llqa-login.lgn-pearl .lgn-title{font-size:32px}
}
@media (max-width:900px) and (max-height:700px){#llqa-login .lgn-pwrap{--ph:26vh}}
@media (prefers-reduced-motion:reduce){#llqa-login.lgn-pearl *,#llqa-login.lgn-pearl *::before,#llqa-login.lgn-pearl *::after{animation:none !important;transition:none !important}#llqa-login .lgn-pline path{stroke-dashoffset:0}#llqa-login .lgn-pbism{-webkit-mask-image:none;mask-image:none}#llqa-login .lgn-pcanvas{opacity:1}}
`;
// the mother-of-pearl: silvery layers, their growth lines, and the thin-film colours that move with the light
const LLQA_LGN_NACRE_FS = `
precision mediump float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uTilt; uniform float uIntro;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<4;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
float fbm3(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<3;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - .5*uRes) / uRes.y;
  float t = uTime*.045;
  vec2 w = vec2(fbm(p*1.2 + vec2(0., t)), fbm(p*1.2 + vec2(4.7, -t)));
  float layers = p.y*2.8 + p.x*.9 + 2.1*fbm(p*.8 + 1.6*w + t*.5);
  float growth = sin(layers*24. + fbm3(p*3.5 + w*2.)*7.);
  float fine = fbm3(p*vec2(8.,3.) + w*2.5);
  float phase = layers*.4 + growth*.04 + fine*.16 + dot(uTilt, vec2(.42,.26)) + t*.25;
  vec3 film = .5 + .5*cos(6.28318*(phase + vec3(0., .33, .67)));
  float depth = smoothstep(.18, .92, fbm(p*1.05 + w*1.3 + t*.2));
  vec3 base = mix(vec3(.66,.69,.75), vec3(.975,.97,.965), depth);
  float irid = .22 + .24*smoothstep(.3, .95, depth);
  vec3 col = mix(base, base*.55 + film*.55, irid);
  col *= 1. + growth*.022;
  vec2 lp = vec2(.5 + uTilt.x*.28, .6 + uTilt.y*.22);
  float sheen = exp(-4.*dot(uv-lp, uv-lp));
  col = mix(col, col*1.1 + film*.12, sheen*.85);
  col += sheen*.08;
  float edge = uv.x + uv.y*.45 - (uIntro*2.4 - .6);
  col += exp(-60.*edge*edge)*.28;
  col *= .93 + .07*smoothstep(1.2, .2, length(p));
  gl_FragColor = vec4(col, 1.);
}`;
// the arch's living surface: drawn at 40% of the screen's sharpness (the nacre is soft; fewer still on a computer that
// draws slowly), every frame while the pointer moves or the page opens, every fourth frame otherwise, resting after
// half a minute without the pointer, never while the page is hidden; one still frame for those who ask for less motion; the
// plain pearl gradient behind it where WebGL can't draw
const LLQALgnNacre = React.memo(() => {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const cv = ref.current;
    const box = cv && cv.parentNode;
    if (!cv || !box) return;
    const off = () => box.classList.add("lgn-pnogl");
    let gl = null;
    try {
      gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: "low-power" });
    } catch (e) {}
    if (!gl) return off();
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = make(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}");
    const fs = make(gl.FRAGMENT_SHADER, LLQA_LGN_NACRE_FS);
    if (!vs || !fs) return off();
    const pr = gl.createProgram();
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return off();
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const uRes = U("uRes"), uTime = U("uTime"), uTilt = U("uTilt"), uIntro = U("uIntro");
    let still = false;
    try {
      still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {}
    let raf = 0, live = true, w = 0, h = 0, frame = 0, scale = 0.4, cost = 0, costN = 0;
    const t0 = performance.now();
    let moved = t0;
    const tilt = [0, 0], aim = [0, 0];
    const size = () => {
      const r = cv.getBoundingClientRect();
      const s = Math.min(window.devicePixelRatio || 1, 2) * scale;
      const W = Math.max(2, Math.round(r.width * s)), H = Math.max(2, Math.round(r.height * s));
      if (W !== w || H !== h) {
        w = cv.width = W;
        h = cv.height = H;
        gl.viewport(0, 0, W, H);
      }
    };
    const draw = (now) => {
      const a = performance.now();
      const sec = (now - t0) / 1000;
      tilt[0] += (aim[0] - tilt[0]) * 0.06;
      tilt[1] += (aim[1] - tilt[1]) * 0.06;
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, still ? 8 : 8 + sec);
      gl.uniform2f(uTilt, tilt[0], tilt[1]);
      gl.uniform1f(uIntro, still ? 1 : Math.min(1, sec / 2.6));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!frame++) cv.classList.add("is-on");
      // a computer drawing without a graphics card: fewer pixels until a frame is cheap
      cost += performance.now() - a;
      if (++costN === 30) {
        if (cost / costN > 4 && scale > 0.2) {
          scale *= 0.75;
          size();
        }
        cost = costN = 0;
      }
    };
    const loop = (now) => {
      raf = 0;
      if (!live) return;
      const idle = now - moved;
      if (document.hidden || idle > 30000) frame++;
      else if (idle < 1800 || now - t0 < 3200 || frame % 4 === 0) draw(now);
      else frame++;
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e) => {
      aim[0] = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      aim[1] = 1 - (e.clientY / Math.max(1, window.innerHeight)) * 2;
      moved = performance.now();
    };
    const lost = (e) => {
      e.preventDefault();
      live = false;
      off();
    };
    let ro = null;
    try {
      ro = new ResizeObserver(() => {
        size();
        if (still && live) draw(performance.now());
      });
      ro.observe(cv);
    } catch (e) {}
    size();
    cv.addEventListener("webglcontextlost", lost);
    if (still) draw(performance.now());
    else {
      window.addEventListener("pointermove", onMove, { passive: true });
      raf = requestAnimationFrame(loop);
    }
    return () => {
      live = false;
      if (raf) cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      cv.removeEventListener("webglcontextlost", lost);
      try {
        const x = gl.getExtension("WEBGL_lose_context");
        if (x) x.loseContext();
      } catch (e) {}
    };
  }, []);
  return React.createElement("canvas", { ref, className: "lgn-pcanvas", "aria-hidden": "true" });
});
// Pearl's mark: the academy's logo (or its star, in ebony) on a small tile of pearl
const LLQALgnPearlMark = ({ brand }) =>
  React.createElement(
    "span",
    { className: "lgn-pmark", "aria-hidden": "true" },
    brand && brand.logoDataUrl
      ? React.createElement("img", { src: brand.logoDataUrl, alt: "", style: { objectFit: brand.logoFit === "cover" ? "cover" : "contain", background: brand.logoBg || "transparent" } })
      : React.createElement(
          "svg",
          { width: 24, height: 24, viewBox: "0 0 40 40" },
          React.createElement("polygon", { points: llqaLgnStar(20, 18), fill: "#1C1611" }),
          React.createElement("circle", { cx: 20, cy: 20, r: 4.2, fill: "#EDE6DA" }),
        ),
  );
// a heading word by word, so a name chosen slides into the greeting
const llqaLgnWords = (t) => {
  const out = [];
  String(t || "")
    .split(" ")
    .forEach((x, i) => {
      if (i) out.push(" ");
      out.push(React.createElement("span", { key: i + ":" + x }, x));
    });
  return out;
};

/* ---------- v90: a fourth sign-in page, Meridian ----------
   No ornament: the academy's day as a live world clock. Its classes cross time zones — teachers in Rawalpindi,
   families in the UK, the US and Canada — so the hero is an instrument: a 24-hour ring that turns with the real time,
   day and night on it, the cities on its edge (the academy on the left, then westward round the top and down the
   right), a hand that tours them one by one, a dot running round once a minute. Its panel's colour keeps changing —
   teal, cobalt, violet, berry, crimson and back — at one perceived lightness, so the white on it reads the same
   throughout; the button and the mark change with it. It spins to the present once as the page opens; after that it
   moves only as time does. Everything that moves is a transform, so the graphics card does it. Point at a city to
   hold it. Beside it, the sign-in on clean white. */
const LLQA_LGN_CITIES = [
  ["Rawalpindi", "Asia/Karachi", 33.6, 73.05, ""],
  ["London", "Europe/London", 51.51, -0.13, ""],
  ["New York", "America/New_York", 40.71, -74.01, "New York and Toronto"],
  ["Chicago", "America/Chicago", 41.88, -87.63, "Chicago and Winnipeg"],
  ["Denver", "America/Denver", 39.74, -104.99, "Denver and Calgary"],
  ["Los Angeles", "America/Los_Angeles", 34.05, -118.24, "Los Angeles and Vancouver"],
];
// the sun's height over a place now, in degrees (the usual almanac formulas; a tenth of a degree is plenty here)
const llqaLgnSunAlt = (lat, lon, d) => {
  const rad = Math.PI / 180, n = d.getTime() / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * n) * rad, q = 280.459 + 0.98564736 * n;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * n) * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const ha = (((18.697374558 + 24.06570982441908 * n) % 24) * 15 + lon) * rad - ra;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha)) / rad;
};
const llqaLgnFmt = {};
// a city's time now: "21:34", the hour as a number (for the ring), the day, the offset from UTC in hours, and whether
// the sun is up there (really: from its height, not from the clock)
const llqaLgnCity = (tz, d, lat, lon) => {
  try {
    const f =
      llqaLgnFmt[tz] ||
      (llqaLgnFmt[tz] = [
        new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }),
        new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }),
      ]);
    const p = {};
    f[0].formatToParts(d).forEach((x) => {
      if (x.type !== "literal") p[x.type] = +x.value;
    });
    const h = p.hour % 24, m = p.minute;
    const utc = d.getTime() - (d.getTime() % 60000);
    const off = Math.round((Date.UTC(p.year, p.month - 1, p.day, h, m) - utc) / 900000) / 4;
    return { time: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"), hour: h + m / 60, day: f[1].format(d), off, sun: llqaLgnSunAlt(lat, lon, d) > -0.833 };
  } catch (e) {
    return null;
  }
};
const llqaLgnPolar = (deg, r) => ({ left: (50 + Math.cos((deg * Math.PI) / 180) * r).toFixed(3) + "%", top: (50 + Math.sin((deg * Math.PI) / 180) * r).toFixed(3) + "%" });
// the turning ring's hour marks (a little longer every six hours); drawn once. Day and night are a gradient band
// under them, with twilight between
const LLQA_LGN_RING = React.createElement(
  "svg",
  { viewBox: "0 0 600 600", "aria-hidden": "true", focusable: "false" },
  Array.from({ length: 24 }, (_, h) => {
    const a = (h * 15 * Math.PI) / 180, r1 = h % 6 ? 242 : 237;
    return React.createElement("line", { key: h, x1: (300 + Math.cos(a) * r1).toFixed(2), y1: (300 + Math.sin(a) * r1).toFixed(2), x2: (300 + Math.cos(a) * 248).toFixed(2), y2: (300 + Math.sin(a) * 248).toFixed(2), stroke: h % 6 ? "rgba(255,255,255,.42)" : "rgba(255,255,255,.7)", strokeWidth: h % 6 ? 1.3 : 1.7 });
  }),
);
const LLQA_LGN_SUN = React.createElement(
  "svg",
  { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", "aria-hidden": "true", focusable: "false" },
  React.createElement("circle", { cx: 12, cy: 12, r: 4.2, fill: "currentColor", stroke: "none" }),
  React.createElement("path", { d: "M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" }),
);
const LLQA_LGN_MOON = React.createElement("svg", { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true", focusable: "false" }, React.createElement("path", { d: "M20 14.6A8.2 8.2 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z" }));
const LLQALgnMeridian = () => {
  const [now, setNow] = React.useState(() => new Date());
  const [tour, setTour] = React.useState(0);
  const [pick, setPick] = React.useState(-1);
  const held = React.useRef(false);
  const base = React.useRef(null);
  const hand = React.useRef(null);
  React.useEffect(() => {
    let last = Math.floor(Date.now() / 60000);
    const t = setInterval(() => {
      const m = Math.floor(Date.now() / 60000);
      if (m !== last) {
        last = m;
        setNow(new Date());
      }
    }, 1000);
    let still = false;
    try {
      still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {}
    // the tour: the next city every few seconds, unless one is being pointed at
    const u = still ? 0 : setInterval(() => !held.current && setTour((x) => (x + 1) % LLQA_LGN_CITIES.length), 4200);
    return () => {
      clearInterval(t);
      if (u) clearInterval(u);
    };
  }, []);
  const cities = LLQA_LGN_CITIES.map(([name, tz, lat, lon, also]) => Object.assign({ name, also }, llqaLgnCity(tz, now, lat, lon) || {}));
  const home = cities[0];
  if (!home.time) return null;
  // the academy's hour on the left; hour h at 180 + R − 15h degrees (westward is clockwise), R moving on with the time
  // (never back at midnight), aimed at the end of this minute and gliding there
  if (!base.current) base.current = { t: now.getTime() - (now.getTime() % 60000), r: home.hour * 15, sec: (now.getTime() % 60000) / 1000 };
  const R = base.current.r + (Math.floor((now.getTime() - base.current.t) / 60000) + 1) * 0.25;
  const at = (c) => 180 - (c.off - home.off) * 15;
  const i0 = pick >= 0 ? pick : tour;
  const shown = cities[i0] && cities[i0].time ? cities[i0] : home;
  const aim = at(shown);
  hand.current = hand.current === null ? aim : hand.current + ((((aim - hand.current) % 360) + 540) % 360) - 180;
  const mark = (h, kid, cls) => React.createElement("span", { key: "h" + h, className: "lgn-mnum " + (cls || ""), style: llqaLgnPolar(180 + R - h * 15, 29.4) }, kid);
  const glyph = (c) => React.createElement("i", { className: "lgn-mglyph", "aria-hidden": "true" }, c.sun ? LLQA_LGN_SUN : LLQA_LGN_MOON);
  const hold = (i) => () => {
    held.current = true;
    setPick(i);
  };
  const free = (i) => () => {
    held.current = false;
    setPick(-1);
    setTour(i);
  };
  return React.createElement(
    "div",
    { className: "lgn-mdial", role: "group", "aria-label": "The time now: " + cities.filter((c) => c.time).map((c) => c.name + " " + c.time).join(", ") },
    React.createElement(
      "svg",
      { className: "lgn-mstatic", viewBox: "0 0 600 600", "aria-hidden": "true", focusable: "false" },
      React.createElement("circle", { cx: 300, cy: 300, r: 272, fill: "none", stroke: "rgba(255,255,255,.24)", strokeWidth: 1.2, strokeDasharray: "1.2 6.1" }),
      React.createElement("circle", { cx: 300, cy: 300, r: 196, fill: "none", stroke: "rgba(255,255,255,.34)", strokeWidth: 1.2 }),
      cities.map((c, i) => {
        if (!c.time) return null;
        const a = (at(c) * Math.PI) / 180;
        return React.createElement("line", { key: c.name, className: c === shown ? "is-on" : "", x1: (300 + Math.cos(a) * 255).toFixed(2), y1: (300 + Math.sin(a) * 255).toFixed(2), x2: (300 + Math.cos(a) * 276).toFixed(2), y2: (300 + Math.sin(a) * 276).toFixed(2) });
      }),
    ),
    React.createElement(
      "div",
      { className: "lgn-mspin" },
      React.createElement("div", { className: "lgn-mring", style: { transform: "rotate(" + R.toFixed(3) + "deg) scaleX(-1)" } }, React.createElement("i", { className: "lgn-mband" }), LLQA_LGN_RING),
      mark(6, "06"),
      mark(18, "18"),
      mark(12, React.createElement("i", { className: "lgn-mglyph", "aria-hidden": "true" }, LLQA_LGN_SUN), "is-glyph"),
      mark(0, React.createElement("i", { className: "lgn-mglyph", "aria-hidden": "true" }, LLQA_LGN_MOON), "is-glyph"),
    ),
    React.createElement("div", { className: "lgn-mhand", style: { transform: "rotate(" + hand.current.toFixed(2) + "deg)" }, "aria-hidden": "true" }, React.createElement("i", null)),
    React.createElement("div", { className: "lgn-msec", style: { animationDelay: "-" + base.current.sec.toFixed(2) + "s" }, "aria-hidden": "true" }, React.createElement("i", null)),
    React.createElement(
      "div",
      { className: "lgn-mread", key: shown.name, "aria-hidden": "true" },
      React.createElement("b", null, shown.time),
      React.createElement("span", null, shown.also || shown.name),
      React.createElement("small", null, shown.day),
    ),
    cities.map((c, i) => {
      if (!c.time) return null;
      const a = at(c), x = Math.cos((a * Math.PI) / 180);
      return React.createElement(
        "button",
        {
          key: c.name,
          type: "button",
          "data-llqa-plain": "",
          className: "lgn-mcity" + (c === shown ? " is-on" : "") + (Math.abs(x) < 0.3 ? " is-mid" : x < 0 ? " is-left" : " is-right"),
          style: llqaLgnPolar(a, 49),
          "aria-pressed": c === shown ? "true" : "false",
          "aria-label": (c.also || c.name) + ", " + c.time + (c.sun ? ", day" : ", night"),
          onMouseEnter: hold(i),
          onMouseLeave: free(i),
          onFocus: hold(i),
          onBlur: free(i),
          onClick: hold(i),
        },
        glyph(c),
        React.createElement("b", null, c.name),
        React.createElement("span", null, c.time),
      );
    }),
  );
};
// the same cities, as a row under a small dial (phones)
const LLQALgnMeriRow = () => {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const cities = LLQA_LGN_CITIES.map(([name, tz, lat, lon]) => Object.assign({ name }, llqaLgnCity(tz, now, lat, lon) || {})).filter((c) => c.time);
  if (!cities.length) return null;
  return React.createElement(
    "ul",
    { className: "lgn-mrow", "aria-hidden": "true" },
    cities.map((c) => React.createElement("li", { key: c.name }, React.createElement("i", { className: "lgn-mglyph" }, c.sun ? LLQA_LGN_SUN : LLQA_LGN_MOON), React.createElement("b", null, c.name), React.createElement("span", null, c.time))),
  );
};
// Meridian's mark: the academy's logo, or a small clock face on a tile that changes colour with the panel
const LLQALgnMeriMark = ({ brand }) =>
  React.createElement(
    "span",
    { className: "lgn-mmark" + (brand && brand.logoDataUrl ? " is-logo" : ""), "aria-hidden": "true" },
    brand && brand.logoDataUrl
      ? React.createElement("img", { src: brand.logoDataUrl, alt: "", style: { background: brand.logoBg || "#FFFFFF" } }) // v94: the whole logo (a wide one was cut off at the sides)
      : React.createElement(
          "svg",
          { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "#FFFFFF", strokeWidth: 2, strokeLinecap: "round" },
          React.createElement("circle", { cx: 12, cy: 12, r: 9 }),
          React.createElement("path", { d: "M12 7v5l3 2" }),
        ),
  );
const LLQA_LGN_MERI_CSS = `
#llqa-login.lgn-meri{position:relative;min-height:100vh;min-height:100dvh;overflow:hidden;isolation:isolate;color:#0E1330;background:#FFFFFF;font-family:var(--font);-webkit-font-smoothing:antialiased}
#llqa-login.lgn-meri *,#llqa-login.lgn-meri *::before,#llqa-login.lgn-meri *::after{box-sizing:border-box}
#llqa-login .lgn-mwrap{display:grid;grid-template-columns:minmax(400px,44fr) minmax(0,56fr);min-height:100vh;min-height:100dvh}
#llqa-login .lgn-mcol{display:flex;flex-direction:column;justify-content:space-between;gap:32px;min-width:0;padding:34px clamp(28px,5.5vw,88px) 28px}
#llqa-login .lgn-mbrand{display:flex;align-items:center;gap:12px;margin:0;color:#0E1330;font-size:14.5px;font-weight:600}
#llqa-login .lgn-mmark{position:relative;isolation:isolate;flex:none;width:40px;height:40px;border-radius:10px;display:grid;place-items:center;overflow:hidden;background:#2248E2}
#llqa-login .lgn-mhue,#llqa-login .lgn-mmark::before,#llqa-login.lgn-meri .lgn-go::before{content:"";position:absolute;left:0;top:0;width:100%;height:500%;z-index:-1;pointer-events:none;background:linear-gradient(180deg,#007380 0%,#2248E2 20%,#6B2ECA 40%,#AA0970 60%,#BA1D27 80%,#A51243 100%);background:linear-gradient(180deg in oklch,oklch(.5 .105 205) 0%,oklch(.49 .235 266) 20%,oklch(.48 .22 294) 40%,oklch(.49 .2 350) 60%,oklch(.51 .19 25) 80%,oklch(.47 .19 5) 100%);animation:lgnMHue 40s ease-in-out infinite alternate;animation-delay:var(--mhd,0s)}
#llqa-login .lgn-mhue{z-index:-2}
@keyframes lgnMHue{to{transform:translateY(-80%)}}
#llqa-login .lgn-mmark img{display:block;width:auto;height:44px;max-width:150px;object-fit:contain}
#llqa-login .lgn-mmark.is-logo{width:auto;min-width:40px;height:44px;border-radius:8px;background:#FFFFFF}
#llqa-login .lgn-mmark.is-logo::before{display:none}
#llqa-login .lgn-mmain{width:100%;max-width:400px}
#llqa-login .lgn-mfoot{margin:0;max-width:400px;color:#5D6684;font-size:12.5px;line-height:1.6}
#llqa-login .lgn-mpanel{position:relative;display:grid;place-items:center;min-width:0;overflow:hidden;isolation:isolate;padding:56px 32px 84px;background:#2248E2;color:#FFFFFF;animation:lgnMIn 1s cubic-bezier(.7,0,.2,1) both}
#llqa-login .lgn-mpanel::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(56% 56% at 50% 46%,rgba(255,255,255,.09),rgba(255,255,255,0) 70%)}
@keyframes lgnMIn{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0 0 0 0)}}
#llqa-login .lgn-mcap{position:absolute;left:clamp(28px,4vw,56px);right:clamp(28px,4vw,56px);bottom:26px;margin:0;font-size:14px;line-height:1.5;color:rgba(255,255,255,.94)}
#llqa-login .lgn-mcap small{display:block;font-size:12.5px;color:rgba(255,255,255,.95)}
@media (hover:none){#llqa-login .lgn-mcap small{display:none}}
#llqa-login .lgn-mdial{--md:min(64vh,30vw,540px);position:relative;width:var(--md);height:var(--md)}
#llqa-login .lgn-mstatic,#llqa-login .lgn-mspin,#llqa-login .lgn-mring,#llqa-login .lgn-msec{position:absolute;inset:0;width:100%;height:100%}
#llqa-login .lgn-mstatic{overflow:visible;animation:lgnMFade 1.2s .5s ease both}
#llqa-login .lgn-mstatic line{stroke:rgba(255,255,255,.5);stroke-width:1.4;transition:stroke .2s}
#llqa-login .lgn-mstatic line.is-on{stroke:#FFFFFF;stroke-width:2.4}
#llqa-login .lgn-mspin{animation:lgnMSpin 2.2s .25s cubic-bezier(.16,1,.3,1) both}
@keyframes lgnMSpin{from{transform:rotate(300deg);opacity:0}25%{opacity:1}to{transform:none;opacity:1}}
#llqa-login .lgn-mring{transition:transform 60s linear}
#llqa-login .lgn-mring svg{position:absolute;inset:0;display:block;width:100%;height:100%}
#llqa-login .lgn-mband{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 90deg,rgba(0,0,0,.24) 0deg 60deg,rgba(255,255,255,.06) 90deg,rgba(255,255,255,.22) 120deg 240deg,rgba(255,255,255,.06) 270deg,rgba(0,0,0,.24) 300deg 360deg);-webkit-mask:radial-gradient(circle closest-side,transparent 67.4%,#000 67.8%,#000 82.4%,transparent 82.8%);mask:radial-gradient(circle closest-side,transparent 67.4%,#000 67.8%,#000 82.4%,transparent 82.8%)}
#llqa-login .lgn-mnum{position:absolute;transform:translate(-50%,-50%);font-family:"Archivo",var(--font);font-stretch:112.5%;font-size:calc(var(--md)*.02 + 6px);font-weight:600;letter-spacing:.04em;color:#FFFFFF;pointer-events:none}
#llqa-login .lgn-mglyph{display:inline-grid;place-items:center;flex:none;width:14px;height:14px;color:#FFFFFF}
#llqa-login .lgn-mglyph svg{width:100%;height:100%}
#llqa-login .lgn-mnum.is-glyph .lgn-mglyph{width:calc(var(--md)*.03 + 3px);height:calc(var(--md)*.03 + 3px)}
#llqa-login .lgn-msec{animation:lgnMSec 60s linear infinite}
#llqa-login .lgn-mhand{position:absolute;inset:0;pointer-events:none;transition:transform 1.1s cubic-bezier(.65,0,.35,1);animation:lgnMFade .8s 1.7s ease both}
#llqa-login .lgn-mhand i{position:absolute;left:82.4%;top:50%;width:13.8%;height:2px;margin-top:-1px;border-radius:2px;background:linear-gradient(90deg,rgba(255,255,255,.15),#FFFFFF)}
#llqa-login .lgn-mhand i::after{content:"";position:absolute;right:-5px;top:50%;width:9px;height:9px;margin-top:-4.5px;border-radius:50%;background:#FFFFFF;box-shadow:0 0 0 5px rgba(255,255,255,.2)}
#llqa-login .lgn-msec i{position:absolute;left:50%;top:17.33%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:#FFFFFF;box-shadow:0 0 0 4px rgba(255,255,255,.18)}
@keyframes lgnMSec{to{transform:rotate(360deg)}}
#llqa-login .lgn-mread{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;text-align:center;white-space:nowrap;animation:lgnMRead .45s cubic-bezier(.2,.8,.2,1) both}
@keyframes lgnMRead{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}to{opacity:1;transform:translate(-50%,-50%)}}
#llqa-login .lgn-mread b{font-family:"Archivo",var(--font);font-stretch:112.5%;font-size:calc(var(--md)*.15);line-height:1;font-weight:500;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
#llqa-login .lgn-mread span{margin-top:12px;font-size:15px;font-weight:600}
#llqa-login .lgn-mread small{margin-top:3px;font-size:13px;color:rgba(255,255,255,.95)}
#llqa-login .lgn-mcity{position:absolute;display:grid;grid-template-columns:14px auto;column-gap:8px;align-items:center;justify-items:start;padding:5px 10px;border:0;border-radius:11px;background:transparent;color:#FFFFFF;font:inherit;line-height:1.2;white-space:nowrap;cursor:default;transition:background-color .25s;animation:lgnMFade .8s 1.1s ease both}
#llqa-login .lgn-mcity .lgn-mglyph{grid-column:1;grid-row:1 / span 2}
#llqa-login .lgn-mcity b{grid-column:2;grid-row:1;font-size:13px;font-weight:600}
#llqa-login .lgn-mcity span{grid-column:2;grid-row:2;font-size:12px;color:rgba(255,255,255,.95);font-variant-numeric:tabular-nums}
#llqa-login .lgn-mcity.is-left{grid-template-columns:auto 14px;justify-items:end;transform:translate(calc(-100% + 4px),-50%)}
#llqa-login .lgn-mcity.is-left .lgn-mglyph{grid-column:2}
#llqa-login .lgn-mcity.is-left b,#llqa-login .lgn-mcity.is-left span{grid-column:1}
#llqa-login .lgn-mcity.is-right{transform:translate(-4px,-50%)}
#llqa-login .lgn-mcity.is-mid{transform:translate(-50%,calc(-100% + 2px))}
#llqa-login .lgn-mcity:hover,#llqa-login .lgn-mcity.is-on{background:rgba(0,0,0,.2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
#llqa-login .lgn-mcity:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
@keyframes lgnMFade{from{opacity:0}to{opacity:1}}
#llqa-login .lgn-mrow{display:none}
#llqa-login.lgn-meri .lgn-card{position:relative;margin:0;padding:0;background:none;border:0;box-shadow:none}
#llqa-login.lgn-meri .lgn-title{margin:0 0 10px;font-family:"Archivo",var(--font);font-stretch:112.5%;font-size:clamp(32px,2.7vw,40px);line-height:1.12;font-weight:600;letter-spacing:-.02em;color:#0E1330;overflow-wrap:anywhere}
#llqa-login.lgn-meri .lgn-lead{margin:0 0 26px;max-width:38ch;color:#3F4864;font-size:15px;line-height:1.6}
#llqa-login.lgn-meri .lgn-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin:0}
#llqa-login.lgn-meri .lgn-who{position:relative}
#llqa-login.lgn-meri .lgn-field{position:relative;display:flex;align-items:center;gap:10px;height:56px;margin-top:24px;padding:0 8px 0 14px;border-radius:12px;background:#F3F5FA;border:1px solid #E3E7F0;cursor:text;transition:border-color .15s,background-color .15s,box-shadow .15s}
#llqa-login.lgn-meri .lgn-field:hover{border-color:#C9D0E4}
#llqa-login.lgn-meri .lgn-field:focus-within{background:#FFFFFF;border-color:#0E1330;box-shadow:0 0 0 4px rgba(14,19,48,.1)}
#llqa-login.lgn-meri .lgn-field.is-bad{border-color:#D92D20;box-shadow:0 0 0 4px rgba(217,45,32,.10)}
#llqa-login.lgn-meri .lgn-field label{position:absolute;left:2px;top:-24px;color:#3F4864;font-size:13px;font-weight:600;pointer-events:none;white-space:nowrap}
#llqa-login.lgn-meri .lgn-ic{flex:none;display:grid;place-items:center;color:#5D6684}
#llqa-login.lgn-meri .lgn-field input{flex:1 1 0;width:0 !important;min-width:0;height:100% !important;margin:0 !important;padding:0 !important;border:0 !important;border-radius:0 !important;outline:0 !important;background:transparent !important;background-color:transparent !important;box-shadow:none !important;color:#0E1330 !important;-webkit-text-fill-color:#0E1330;caret-color:#0E1330;font:500 16px/1.2 var(--font) !important;text-overflow:ellipsis;transition:none !important}
#llqa-login.lgn-meri .lgn-field input:-webkit-autofill{-webkit-box-shadow:0 0 0 40px #F3F5FA inset !important;-webkit-text-fill-color:#0E1330}
#llqa-login.lgn-meri .lgn-ava{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#EEF0F5;color:#0E1330;font-size:11.5px;font-weight:700}
#llqa-login.lgn-meri .lgn-tag{flex:none;max-width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 9px;border-radius:7px;background:#EEF0F5;color:#2A3150;font-size:12px;font-weight:600}
#llqa-login.lgn-meri .lgn-x,#llqa-login.lgn-meri .lgn-eye{flex:none;display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:9px;background:transparent;color:#5D6684;cursor:pointer;transition:background-color .15s,color .15s}
#llqa-login.lgn-meri .lgn-x:hover,#llqa-login.lgn-meri .lgn-eye:hover{background:#E7EAF3;color:#0E1330}
#llqa-login.lgn-meri .lgn-x:focus-visible,#llqa-login.lgn-meri .lgn-eye:focus-visible,#llqa-login.lgn-meri .lgn-link:focus-visible,#llqa-login.lgn-meri .lgn-opt:focus-visible{outline:2px solid #0E1330;outline-offset:2px}
#llqa-login.lgn-meri .lgn-list{position:absolute;z-index:6;left:0;right:0;top:calc(100% + 6px);max-height:300px;overflow:auto;margin:0;padding:6px;list-style:none;border-radius:14px;background:#FFFFFF;border:1px solid #E3E7F0;box-shadow:0 22px 44px -22px rgba(14,19,48,.38);scrollbar-width:thin;animation:lgnMDrop .16s ease both}
@keyframes lgnMDrop{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
#llqa-login.lgn-meri .lgn-opt{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:10px;color:#0E1330;cursor:pointer}
#llqa-login.lgn-meri .lgn-opt[aria-selected="true"]{background:#F1F3F8}
#llqa-login.lgn-meri .lgn-opt b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#llqa-login.lgn-meri .lgn-opt small{display:block;margin-top:2px;color:#5D6684;font-size:12px}
#llqa-login.lgn-meri .lgn-opt > div{min-width:0}
#llqa-login.lgn-meri .lgn-empty{padding:12px;color:#3F4864;font-size:13px;line-height:1.45}
#llqa-login.lgn-meri .lgn-pin-top{display:flex;align-items:center;justify-content:space-between;margin:2px 0 6px;color:#3F4864;font-size:13px;font-weight:600}
#llqa-login.lgn-meri .lgn-pin-top .lgn-eye{width:32px;height:32px}
#llqa-login.lgn-meri .lgn-pin{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
#llqa-login.lgn-meri .lgn-pin-box{position:relative;height:56px;display:grid;place-items:center;border-radius:12px;background:#F3F5FA;border:1px solid #E3E7F0;color:#0E1330;font:600 22px/1 var(--font);transition:border-color .15s,background-color .15s,box-shadow .15s}
#llqa-login.lgn-meri .lgn-pin-box.is-on{background:#FFFFFF;border-color:#C9D0E4}
#llqa-login.lgn-meri .lgn-pin.is-focus .lgn-pin-box.is-cur{background:#FFFFFF;border-color:#0E1330;box-shadow:0 0 0 4px rgba(14,19,48,.1)}
#llqa-login.lgn-meri .lgn-pin.is-focus .lgn-pin-box.is-cur::after{content:"";width:2px;height:22px;background:#0E1330;animation:lgnMBlink 1s steps(1) infinite}
@keyframes lgnMBlink{50%{opacity:0}}
#llqa-login.lgn-meri .lgn-pin input{position:absolute;inset:0;width:100% !important;height:100% !important;margin:0 !important;padding:0 !important;opacity:0 !important;border:0 !important;background:transparent !important;box-shadow:none !important;color:transparent !important;caret-color:transparent;font-size:16px !important;cursor:text}
#llqa-login.lgn-meri .lgn-caps{display:flex;align-items:center;gap:6px;margin:-4px 0 0;color:#B54708;font-size:12.5px;font-weight:600}
#llqa-login.lgn-meri .lgn-err{display:flex;align-items:flex-start;gap:9px;margin:0;padding:10px 12px;border-radius:10px;background:#FEF3F2;color:#B42318;font-size:13.5px;line-height:1.45}
#llqa-login.lgn-meri .lgn-err span:first-child{display:grid;margin-top:1px}
#llqa-login.lgn-meri .lgn-ok{padding:10px 12px;border-radius:10px;background:#ECFDF3;color:#067647;font-size:13.5px;line-height:1.45}
#llqa-login.lgn-meri .lgn-go{position:relative;overflow:hidden;isolation:isolate;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:54px;margin:8px 0 0;padding:0 20px;border:0;border-radius:12px;background:#2248E2;color:#FFFFFF;font:600 15.5px/1 var(--font);cursor:pointer;box-shadow:0 10px 24px -14px rgba(14,19,48,.55);transition:transform .15s,box-shadow .2s}
#llqa-login.lgn-meri .lgn-go:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 14px 28px -14px rgba(14,19,48,.65)}
#llqa-login.lgn-meri .lgn-go:active:not(:disabled){transform:scale(.99)}
#llqa-login.lgn-meri .lgn-go:focus-visible{outline:3px solid rgba(14,19,48,.35);outline-offset:3px}
#llqa-login.lgn-meri .lgn-go svg{display:none}
#llqa-login.lgn-meri .lgn-go:disabled{cursor:progress}
#llqa-login.lgn-meri .lgn-go:disabled::after{content:"";position:absolute;left:0;bottom:0;width:40%;height:3px;background:rgba(255,255,255,.85);animation:lgnMRun 1.1s cubic-bezier(.4,0,.2,1) infinite}
@keyframes lgnMRun{from{transform:translateX(-100%)}to{transform:translateX(250%)}}
#llqa-login.lgn-meri .lgn-spin{width:17px;height:17px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#FFFFFF;animation:lgnMSpinS .8s linear infinite}
@keyframes lgnMSpinS{to{transform:rotate(360deg)}}
#llqa-login.lgn-meri .lgn-next{display:flex;flex-wrap:wrap;align-items:center;gap:8px 0;margin:20px 0 0;color:#3F4864;font-size:13px}
#llqa-login.lgn-meri .lgn-next > span:first-child{margin-right:10px;color:#5D6684}
#llqa-login.lgn-meri .lgn-step{display:inline-flex;align-items:center;gap:7px;color:#0E1330;font-weight:500}
#llqa-login.lgn-meri .lgn-step > *{display:none !important}
#llqa-login.lgn-meri .lgn-step::before{content:"";width:8px;height:8px;border-radius:50%;background:#0E1330}
#llqa-login.lgn-meri .lgn-sep{display:inline-block;width:14px;height:1px;margin:0 7px;background:#C9D0E4;font-size:0;line-height:0;color:transparent;overflow:hidden}
#llqa-login.lgn-meri .lgn-help{margin:16px 0 0;color:#5D6684;font-size:13.5px;line-height:1.55}
#llqa-login.lgn-meri .lgn-link{padding:0;border:0;background:none;color:#0E1330;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline;text-decoration-color:rgba(14,19,48,.35);text-underline-offset:3px}
#llqa-login.lgn-meri .lgn-link:hover{text-decoration-color:#0E1330}
#llqa-login.lgn-meri .lgn-shake-0{animation:lgnMShakeA .42s cubic-bezier(.36,.07,.19,.97) both}
#llqa-login.lgn-meri .lgn-shake-1{animation:lgnMShakeB .42s cubic-bezier(.36,.07,.19,.97) both}
@keyframes lgnMShakeA{20%,80%{transform:translateX(-2px)}40%,60%{transform:translateX(4px)}50%{transform:translateX(-4px)}}
@keyframes lgnMShakeB{20%,80%{transform:translateX(-2px)}40%,60%{transform:translateX(4px)}50%{transform:translateX(-4px)}}
@media (max-width:430px){#llqa-login.lgn-meri .lgn-tag{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}}
@media (max-width:420px){#llqa-login.lgn-meri .lgn-pin{gap:6px}}
@media (max-width:900px){
 #llqa-login .lgn-mwrap{grid-template-columns:minmax(0,1fr);align-content:start}
 #llqa-login .lgn-mpanel{order:-1;padding:22px 16px 20px;gap:16px;animation:none}
 #llqa-login .lgn-mcap{display:none}
 #llqa-login .lgn-mdial{--md:min(62vw,250px)}
 #llqa-login .lgn-mcity{display:none}
 #llqa-login .lgn-mread span{margin-top:6px;font-size:13px}
 #llqa-login .lgn-mread small{display:none}
 #llqa-login .lgn-mrow{display:grid;grid-template-columns:repeat(2,auto);justify-content:center;gap:7px 22px;margin:0;padding:0;list-style:none;font-size:12.5px;color:#FFFFFF}
 #llqa-login .lgn-mrow li{white-space:nowrap}
 #llqa-login .lgn-mhand{display:none}
 #llqa-login .lgn-mrow li{display:flex;align-items:center;gap:6px}
 #llqa-login .lgn-mrow b{font-weight:600}
 #llqa-login .lgn-mrow span{color:rgba(255,255,255,.95);font-variant-numeric:tabular-nums}
 #llqa-login .lgn-mcol{padding:22px 20px 26px;gap:26px}
}
@media (prefers-reduced-motion:reduce){#llqa-login.lgn-meri *,#llqa-login.lgn-meri *::before,#llqa-login.lgn-meri *::after{animation:none !important;transition:none !important}#llqa-login .lgn-msec{display:none}}
`;

const LoginScreen = ({ onLogin, appSettings: llqaSet0 }) => {
  // v81: before a sign-in the CRM's lists can't be read: the names come from the sign-in directory
  const [dir, setDir] = useState(null);
  const [v81, setV81] = useState({ secret: "", secret2: "", email: "", busy: false, owner: llqaOwnerKnown() ? true : null, who: "owner", pick: "", tlKey: "", stKey: "", change: null });
  const v81Set = (p) => setV81((o) => ({ ...o, ...p }));
  useEffect(() => {
    LLQAAuth.start();
    llqaDirLoad().then((d) => {
      setDir(d || {});
    });
  }, []);
  const appSettings = llqaLoginBrand(llqaSet0, dir);
  const [error, setError] = useState("");
  // v87: one sign-in page — who (a name from the list, a teacher's code or a Parent ID), then the password or PIN
  const [who, setWho] = useState(llqaLgnStart);
  const lgnKept = React.useRef(who ? who.key : "").current; // v101: whose name the page opened with (the last one on this computer)
  const [whoText, setWhoText] = useState("");
  const [secret, setSecret] = useState("");
  const [lgnNote, setLgnNote] = useState("");
  const [shakeN, setShakeN] = useState(0);
  // v94: the second step — {acct, mail, to, busy, how: "code" | "recovery", next (seconds until a new code), trust}
  const [step, setStep] = useState(null);
  const [code, setCode] = useState("");
  const stepGo = React.useRef(null); // what follows once the code was right
  const lgnWhoRef = React.useRef(null);
  const lgnSecRef = React.useRef(null);
  const lgnCardRef = React.useRef(null);
  const lgnRaf = React.useRef(0);
  // v88: the page's design — Night or Dawn — as this computer remembers the academy's choice (a new one each time: the
  // one after the last shown here), then as the sign-in directory says
  const [lgnLook, setLgnLook] = useState(llqaLgnLookStart);
  React.useEffect(() => {
    if (dir && dir.signin) setLgnLook((cur) => llqaLgnLookLearn(dir.signin, cur));
  }, [dir && dir.signin]);
  // Dawn's serif: only the one weight it uses
  React.useEffect(() => {
    if (lgnLook !== "dawn") return;
    try {
      if (document.getElementById("llqa-font-dawn")) return;
      const l = document.createElement("link");
      l.id = "llqa-font-dawn";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Fraunces:wght@600&display=swap";
      document.head.appendChild(l);
    } catch (e) {}
  }, [lgnLook]);
  // Pearl's Kufic (the Bismillah and the greeting): two weights
  React.useEffect(() => {
    if (lgnLook !== "pearl") return;
    try {
      if (document.getElementById("llqa-font-pearl")) return;
      const l = document.createElement("link");
      l.id = "llqa-font-pearl";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Reem+Kufi:wght@500;600&display=swap";
      document.head.appendChild(l);
    } catch (e) {}
  }, [lgnLook]);
  // Meridian's colour: where in its cycle the page opens (from the clock, so the panel, the button and the mark are
  // in step, and the cycle carries on from one opening to the next)
  const lgnHueAt = React.useRef("-" + ((Date.now() % 80000) / 1000).toFixed(2) + "s").current;
  // Meridian's Archivo (expanded): the clock's figures and the greeting
  React.useEffect(() => {
    if (lgnLook !== "meridian") return;
    try {
      if (document.getElementById("llqa-font-meridian")) return;
      const l = document.createElement("link");
      l.id = "llqa-font-meridian";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@112.5,500;112.5,600&display=swap";
      document.head.appendChild(l);
    } catch (e) {}
  }, [lgnLook]);
  React.useEffect(() => {
    if (!error) return;
    setShakeN((n) => n + 1);
    if (llqaLgnPin(who)) setSecret(""); // a wrong PIN is typed again from the start
  }, [error]);
  // the Bismillah in its own script (only its letters are loaded)
  React.useEffect(() => {
    try {
      if (document.getElementById("llqa-font-quran")) return;
      const l = document.createElement("link");
      l.id = "llqa-font-quran";
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Amiri+Quran&display=swap&text=" + encodeURIComponent(LLQA_LGN_BISM);
      document.head.appendChild(l);
    } catch (e) {}
  }, []);
  // the chosen person's sign-in name is looked up ahead (Sign in then waits only for the password check); the owner's
  // sign-in is checked (set up yet, or the first password to choose)
  React.useEffect(() => {
    if (!who) return;
    try {
      if (who.kind !== "mail") llqaLoginSoon(who.key);
      llqaWarm();
    } catch (e) {}
    if (who.kind !== "superadmin" || who.key !== "owner") return;
    let live = true;
    llqaOwnerSoon().then((x) => {
      if (!live) return;
      if (x === null) {
        if (!llqaOwnerKnown()) v81Set({ owner: "unknown" });
      } else v81Set({ owner: x });
    });
    return () => {
      live = false;
    };
  }, [who && who.key]);
  // v94: this computer remembered an admin by name: their email instead (asked for once; nothing is shown until then)
  React.useEffect(() => {
    const key = who ? "" : llqaLgnLast.old();
    if (!key) return;
    let live = true;
    llqaLoginSoon(key);
    const ah = llqaLoginAhead.get(key);
    (ah ? ah.p : llqaLoginGet(key)).then(
      (L) => {
        if (!live || !L || !L.email || llqaMailMadeUp(L.email)) return;
        const w = llqaLgnMail(L.email, key);
        llqaLgnLast.set(w);
        setWhoText((t) => {
          if (!t && !llqaLgnLast.hidden()) setWho((x) => x || w);
          return t;
        });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  // v94: no Super Admin at all yet (a new CRM): the page opens with setting one up
  React.useEffect(() => {
    let live = true;
    llqaOwnerSoon().then((x) => {
      if (live && x === false) {
        setWho((w) => w || llqaLgnOwner());
        v81Set({ owner: false });
      }
    });
    return () => {
      live = false;
    };
  }, []);
  // v94: the seconds until a new code can be asked for
  React.useEffect(() => {
    if (!step || !step.next) return;
    const t = setTimeout(() => {
      setStep((s) => (s ? { ...s, next: Math.max(0, s.next - 1) } : s));
      if (step.next === 1 && step.soon && step.how === "code") stepSend(); // one was sent moments ago (and used): the next goes out by itself
    }, 1000);
    return () => clearTimeout(t);
  }, [step && step.next]);
  // a name remembered on this computer: as it is on the list now (a teacher's code or place may have changed)
  React.useEffect(() => {
    if (!who || who.kind === "parent" || who.kind === "mail" || !dir) return;
    const p = llqaLgnPeople(dir).find((x) => x.key === who.key);
    if (p && (p.name !== who.name || p.tag !== who.tag || p.loc !== who.loc)) setWho(p);
  }, [dir]);
  // v82: as soon as the sign-in screen opens — does a Super Admin sign-in exist (remembered on this computer, asked
  // again), the connection to Google's sign-in server; and why an instant sign-in was undone, if it was
  React.useEffect(() => {
    try {
      llqaOwnerSoon();
      llqaWarm();
    } catch (e) {}
    try {
      const m = sessionStorage.getItem("llqa_signin_msg");
      if (m) {
        sessionStorage.removeItem("llqa_signin_msg");
        if (/^\u2713 /.test(m)) setLgnNote(m.slice(2)); // v94: good news (a changed password or email)
        else setError(m);
      }
    } catch (e) {}
  }, []);
  // v81: the sign-in with the person's own password or PIN; then the steps that followed before
  const v81Login = async (role, over) => {
    if (v81.busy) return;
    setError("");
    const p = llqaLoginPlan(role, { v81, dir, ...(over || {}) }); // v87: the sign-in page says who
    if (p.error) return setError(p.error);
    v81Set({ busy: true });
    // v94: a login name — the email behind it (an admin's own name, or the one their sign-in was made with)
    if (p.login) {
      let L = null;
      try {
        L = (await llqaLoginGet(llqaLoginNameKey(p.login))) || (await llqaLoginGet("a-" + llqaKeySan(p.login)));
      } catch (e) {
        v81Set({ busy: false });
        return setError(llqaAuthMsg(e) === "wrong" ? "Sign-in failed." : llqaAuthMsg(e));
      }
      if (!L || !L.email) {
        v81Set({ busy: false });
        return setError("Wrong name or password. Admins can also use their email.");
      }
      p.mail = L.email;
    }
    const net = llqaSignIn(p.key, p.secret, p.what, p.mail);
    // v82: a password sign-in this computer keeps a locked copy for: opened here, the dashboard at once — Google confirms
    // in the background (nothing is kept or sent until it does; if it refuses, the CRM starts again with the reason)
    if (p.what === "password" && LLQAQuick.can(p.key)) {
      const c = await LLQAQuick.unlock(p.key, p.secret);
      // v93: Google can be faster than the lock (a slow computer): then the sign-in is confirmed already, and goes on as
      // usual. It waited for a confirmation that had come: work not sent yet was not kept on the computer
      // v94: with two-step sign-in the copy opens at once only on a trusted computer
      if (c && LLQAAuth.get().status !== "in" && LLQAAuth.get().status !== "code" && (!c.acct.two || (c.acct.two !== "always" && LLQATrust.get(c.uid)))) {
        LLQAQuick.begin(c, net);
        v81Set({ busy: false, secret: "" });
        if (over && over.who) llqaLgnLast.set(over.who); // v87
        return v81Go(role, c.u);
      }
      if (!c) LLQAQuick.keep(p.key, p.secret); // none yet (or it did not open): locked with this password once the sign-in is in
    }
    const r = await net;
    // v94: two-step sign-in: the code first, then on from here
    if (r.code) {
      v81Set({ busy: false, secret: "" });
      setSecret("");
      return stepOpen(r, () => v81In(role, over, p, { ok: true, acct: r.acct }, true));
    }
    if (!r.ok) {
      v81Set({ busy: false });
      // v101: on a computer that several people use, the page still has the last person's name: whose password was wrong is said
      const w = over && over.who;
      const last = w && w.key === lgnKept && w.name && /^Wrong (PIN|password)\.$/.test(r.error || "");
      return setError(r.error === "none" ? p.none : last ? r.error.slice(0, -1) + " for " + w.name + ". Not you? Press \u2715 beside the name." : r.error);
    }
    return v81In(role, over, p, r);
  };
  // the sign-in is in: who it is, what this computer remembers, and straight on
  const v81In = async (role, over, p, r, coded) => {
    const u = await llqaUserFromAcct(r.acct);
    llqaSignMark("person");
    v81Set({ busy: false, secret: "" });
    if (!u) return setError("This sign-in isn't linked to anyone in the CRM yet — ask the office.");
    const byMail = !!p.mail && ((!!over && !!over.who && over.who.kind === "mail") || !llqaMailMadeUp(p.mail));
    if (over && over.who && !r.acct.spare) llqaLgnLast.set(byMail ? llqaLgnMail(p.mail, r.acct.key) : over.who); // v87: this computer remembers who signed in (the name only; v94: an admin's email only)
    if ((p.mail || coded) && !r.acct.spare) LLQAQuick.keep(r.acct.key, p.secret); // v94: whose copy it is, is known now
    if (r.acct.spare) llqaSpareUsed(r.acct); // v94.2: the emergency sign-in: no computer keeps anything of it, and the owner hears of it
    else llqaPcSeen(r.acct, coded);
    if (r.acct.mustChange) return v81Set({ change: { role, u, old: p.secret } });
    v81Go(p.mail ? (r.acct.role === "staff" ? "custom" : r.acct.role) : role, u);
  };
  /* ---------- v94: the second step ---------- */
  const stepOpen = (r, then) => {
    stepGo.current = then;
    setCode("");
    setError("");
    setLgnNote("");
    setStep({ acct: r.acct, mail: r.mail, to: "", how: "code", trust: r.acct.two !== "always", next: 0, busy: "" });
    stepSend();
  };
  const stepSend = async () => {
    setStep((s) => (s ? { ...s, busy: "send" } : s));
    setError("");
    const r = await LLQAGuard.send("signin");
    setStep((s) => (s ? { ...s, busy: "", to: r.ok ? r.to : s.to, next: r.ok ? 30 : r.error === "wait" ? r.in : 0, soon: r.error === "wait" } : s));
    if (!r.ok && r.error !== "wait") setError(r.say);
    lgnFocus(lgnSecRef);
  };
  const stepCheck = async (v) => {
    if (!step || step.busy) return;
    const c0 = String(v == null ? code : v);
    const rec = step.how === "recovery";
    if (!rec && !/^\d{6}$/.test(c0)) return setError("Enter the 6 digits from the mail.");
    setError("");
    setStep((s) => ({ ...s, busy: "check" }));
    const r = rec ? await LLQAGuard.recover(c0) : await LLQAGuard.check("signin", c0);
    if (!r.ok) {
      setStep((s) => (s ? { ...s, busy: "" } : s));
      if (!rec) setCode("");
      setError(r.say);
      return lgnFocus(lgnSecRef);
    }
    const uid = LLQAAuth.get().uid;
    const acct = step.acct;
    LLQAAuth.pass();
    const seeds = llqaSeedStart(acct.key);
    if (step.trust && acct.two !== "always") {
      try {
        await Promise.race([LLQATrust.make(uid), new Promise((x, no) => setTimeout(() => no(new Error("late")), 8000))]);
      } catch (e) {
        setTimeout(() => llqaToast({ kind: "warn", ttl: 9000, text: "This computer could not be kept as trusted: it asks for a code again next time." }), 3000);
      }
    }
    if (seeds) await Promise.race([seeds.core, new Promise((x) => setTimeout(x, 1000))]);
    if (rec) setTimeout(() => llqaToast({ kind: "warn", ttl: 15000, text: "You used a recovery code. Make new ones in Settings → My Account when few are left." }), 4000);
    const go2 = stepGo.current;
    stepGo.current = null;
    if (go2) await go2();
    setStep(null);
  };
  const stepBack = async () => {
    stepGo.current = null;
    setStep(null);
    setCode("");
    setError("");
    try {
      await fb.auth.signOut();
    } catch (e) {}
  };
  const v81Go = (role, u) => {
    if (role === "superadmin" || role === "teamlead" || role === "teacher") return tryLogin(role, u);
    v91Audit(u, u.role === "parent" ? "parent" : u.customRoleName || u.role); // v93: a family's sign-in had no time or device in the log
    onLogin(u);
  };
  const v81SetUp = async () => {
    if (v81.busy) return;
    setError("");
    const bad = llqaPassProblem(v81.secret, false);
    if (bad) return setError(bad);
    if (v81.secret !== v81.secret2) return setError("The two passwords are not the same.");
    if (!llqaMailOk(v81.email)) return setError("Write your email: you sign in with it."); // v94
    v81Set({ busy: true });
    const r = await llqaOwnerSetup(v81.secret, v81.email);
    v81Set({ busy: false, secret: "", secret2: "" });
    if (!r.ok) return setError(r.error);
    llqaLgnLast.set(llqaLgnMail(v81.email, "owner")); // v87
    v81Go("superadmin", await llqaUserFromAcct(r.acct));
  };
  const v81Change = async () => {
    if (v81.busy) return;
    setError("");
    const ch = v81.change;
    const bad = llqaPassProblem(v81.secret, false);
    if (bad) return setError(bad);
    if (v81.secret !== v81.secret2) return setError("The two passwords are not the same.");
    v81Set({ busy: true });
    const r = await llqaChangeOwnSecret(ch.old, v81.secret);
    v81Set({ busy: false, secret: "", secret2: "" });
    if (!r.ok) return setError(r.error);
    v81Set({ change: null });
    v81Go(ch.role, ch.u);
  };
  useEffect(() => {
    // v81: the 24/7 runner stays signed in: it goes straight back in after a reload
    if (!llqaRunnerTab) return;
    const go = () => {
      const a = llqaAcct();
      if (!a || a.role !== "superadmin" || LLQAApp.runnerIn) return;
      LLQAApp.runnerIn = true;
      llqaUserFromAcct(a).then((u) => u && onLogin(u));
    };
    go();
    return LLQAAuth.sub(go);
  }, []);
  // v91: a sign-in is recorded with what is really known — who, when, this device and browser, PIN or password.
  // (The made-up network list, code, fingerprint, photo, location and addresses are gone: a browser can't see them.)
  const v91Audit = (u, role) => {
    const e = {
      user: role === "teacher" && u.teacherCode ? u.name + " (" + u.teacherCode + ")" : u.name || (role === "superadmin" ? "Super Admin" : role),
      role,
      time: new Date().toISOString(),
      method: role === "teacher" || role === "parent" ? "PIN" : "Password",
      device: detectDevice(),
      browser: getBrowser(),
      status: "success",
      autoAttendance: role === "teacher",
    };
    LOGIN_AUDIT.unshift({ id: Date.now(), ...e });
    pushAuditLog(e);
    if (window.addAuditEntry) window.addAuditEntry(e);
  };
  const tryLogin = (role, u0) => {
    setError("");
    if (role === "superadmin") {
      if (!u0) return v81Login("superadmin"); // v81: the password is checked by the sign-in
      v91Audit(u0, "superadmin");
      onLogin(u0);
    } else {
      if (!u0) return v81Login(role); // v81
      // v91: the PIN or password was checked by the sign-in itself — straight in
      v91Audit(u0, role);
      onLogin({ ...u0, verified: true, checkInTime: new Date().toISOString() });
    }
  };
  if (v81.change)
    return React.createElement(LLQANewPassScreen, { v81, v81Set, error, onSave: v81Change, onBack: () => llqaSignOutAll() });
  // v87: the sign-in page — one sign-in for everyone (it replaced the role cards and their forms)
  const lgnPeople = llqaLgnPeople(dir);
  const isOwner = !!who && who.kind === "superadmin" && who.key === "owner";
  const setup = isOwner && v81.owner === false;
  const pinKind = llqaLgnPin(who);
  // v94: only while nobody has gone to another field meanwhile (on a very busy computer the focus came back late, and a
  // password was typed on in the name's field)
  const lgnFocus = (ref) => {
    const was = document.activeElement;
    return setTimeout(() => {
      try {
        const now = document.activeElement;
        if (ref.current && (!now || now === was || now === document.body)) ref.current.focus();
      } catch (e) {}
    }, 40);
  };
  // v101: "Wrong password" goes when the next one is typed (it stood there as if the new one were wrong, too)
  const lgnType = (v) => {
    setSecret(v);
    if (error && v) setError("");
  };
  const lgnPick = (p) => {
    setWho(p);
    setWhoText("");
    setSecret("");
    setError("");
    setLgnNote("");
    lgnFocus(lgnSecRef);
  };
  const lgnClear = () => {
    setWho(null);
    setWhoText("");
    setSecret("");
    setError("");
    setLgnNote("");
    lgnFocus(lgnWhoRef);
  };
  const lgnSubmit = () => {
    if (v81.busy) return;
    setError("");
    setLgnNote("");
    let w = who;
    if (!w) {
      w = llqaLgnResolve(lgnPeople, whoText);
      if (!w) return setError(!String(whoText || "").trim() ? "Type your email, name or Parent ID." : String(whoText).indexOf("@") >= 0 ? "Write the whole email address." : "Choose your name from the list, or type your email or the whole Parent ID (P-\u2026).");
      if (w.kind !== "login" && w.kind !== "mail") {
        setWho(w);
        setWhoText("");
      }
    }
    if (w.kind === "superadmin" && w.key === "owner" && v81.owner === false) return v81SetUp();
    if (!secret) return setError(llqaLgnPin(w) ? "Enter your 6-digit PIN." : "Enter your password.");
    const over = { who: w };
    // v94: an email, or a login name: their role comes with the sign-in
    if (w.kind === "mail" || w.kind === "login") return v81Login("mail", { ...over, pwd: secret });
    if (w.kind === "superadmin") return v81Login("superadmin", { ...over, pwd: secret, v81: { ...v81, who: w.key } });
    if (w.kind === "teamlead") return v81Login("teamlead", { ...over, tlName: w.name, v81: { ...v81, secret } });
    if (w.kind === "teacher") return v81Login("teacher", { ...over, teacherId: w.id, v81: { ...v81, secret } });
    if (w.kind === "parent") return v81Login("parent", { ...over, parentIdInput: w.pid, v81: { ...v81, secret } });
    return v81Login("custom", { ...over, customRoleName: w.role, v81: { ...v81, stKey: w.key, secret } });
  };
  const lgnLight = (e) => {
    const el = lgnCardRef.current;
    if (!el || lgnRaf.current) return;
    const x = e.clientX, y = e.clientY;
    lgnRaf.current = requestAnimationFrame(() => {
      lgnRaf.current = 0;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", Math.round(x - r.left) + "px");
      el.style.setProperty("--my", Math.round(y - r.top) + "px");
    });
  };
  // v94: the link goes to the email that is typed (or remembered)
  const lgnForgot = async () => {
    setError("");
    setLgnNote("");
    const m = who && who.kind === "mail" ? who.mail : whoText;
    if (!llqaMailOk(m)) {
      setError("Type your email first, then press \u201CForgot the password?\u201D again.");
      return lgnFocus(lgnWhoRef);
    }
    const r = await llqaMailReset(m);
    if (r.ok) setLgnNote("If " + r.email + " has a sign-in, a link to choose a new password is on its way. Look in the spam folder too.");
    else setError(r.error);
  };
  const lgnRetry = () => {
    v81Set({ owner: null });
    llqaOwnerSoon(true).then((x) => {
      if (x === null) {
        if (!llqaOwnerKnown()) v81Set({ owner: "unknown" });
      } else v81Set({ owner: x });
    });
  };
  const first = who && who.kind !== "parent" && who.kind !== "mail" && who.kind !== "superadmin" ? String(who.name).trim().split(/\s+/)[0] : ""; // v94: no name for an email
  const title = setup ? "Set up the Super Admin" : "Welcome back" + (first ? ", " + first : "");
  const lead = !who
    ? "Sign in with your email, your name or your Parent ID."
    : setup
      ? "Your email and a password: with these you sign in from now on."
      : pinKind
        ? "Enter the 6-digit PIN the academy gave you."
        : "Enter your password to continue.";
  const go = setup ? "Create the sign-in" : who && (who.kind === "teamlead" || who.kind === "teacher") ? "Continue" : "Sign in";
  const help = llqaNoSdk() // v93
    ? React.createElement("p", { className: "lgn-help" }, "A part of the CRM did not load \u2014 the internet was interrupted. ", React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", onClick: () => location.reload() }, "Reload"))
    : (who && who.kind === "mail") || (!who && String(whoText || "").indexOf("@") >= 0)
    ? React.createElement("p", { className: "lgn-help" }, React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", onClick: lgnForgot }, "Forgot the password?"))
    : !who
    ? React.createElement("p", { className: "lgn-help" }, "No sign-in yet? The academy makes every sign-in \u2014 ask the office.")
    : isOwner && v81.owner === "unknown"
      ? React.createElement("p", { className: "lgn-help" }, "The sign-in service can't be reached right now. ", React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", onClick: lgnRetry }, "Try again"))
      : isOwner && v81.owner === true
        ? React.createElement("p", { className: "lgn-help" }, React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", onClick: lgnForgot }, "Forgot the password?"))
        : isOwner
          ? null
          : React.createElement("p", { className: "lgn-help" }, pinKind ? "Forgot your PIN? The office can send it to you again." : "Forgot your password? The Super Admin can give you a new one.");
  const fields = setup
    ? [
        React.createElement(
          "div",
          { key: "em", className: "lgn-field" + (v81.email ? " is-up" : "") },
          React.createElement("span", { className: "lgn-ic" }, React.createElement(LLQALgnIcon, { name: "mail" })),
          React.createElement("input", { id: "lgn-mail", type: "email", value: v81.email, autoComplete: "username", autoCapitalize: "none", spellCheck: false, onChange: (e) => v81Set({ email: e.target.value }) }),
          React.createElement("label", { htmlFor: "lgn-mail" }, "Your email"),
        ),
        React.createElement(LLQALgnPass, { key: "n1", id: "lgn-new1", label: "New password", value: v81.secret, onChange: (v) => v81Set({ secret: v }), autoComplete: "new-password", inputRef: lgnSecRef }),
        React.createElement(LLQALgnPass, { key: "n2", id: "lgn-new2", label: "The same password again", value: v81.secret2, onChange: (v) => v81Set({ secret2: v }), autoComplete: "new-password" }),
      ]
    : pinKind
      ? [React.createElement(LLQALgnPinField, { key: "pin", value: secret, onChange: lgnType, inputRef: lgnSecRef })]
      : [React.createElement(LLQALgnPass, { key: "pw", id: "lgn-pass", label: who ? "Password" : "Password or PIN", value: secret, onChange: lgnType, inputRef: lgnSecRef })];
  // v88: the card is the same in both designs; around it, Night (as v87 made it) or Dawn
  const lgnDawn = lgnLook === "dawn";
  const lgnPearl = lgnLook === "pearl"; // v89
  const lgnMeri = lgnLook === "meridian"; // v90
  // v94: the second step, in the same card
  const stepRec = !!step && step.how === "recovery";
  const lgnStep = !step
    ? null
    : React.createElement(
        "div",
        { ref: lgnCardRef, className: "lgn-card" + (shakeN ? " lgn-shake-" + (shakeN % 2) : "") },
        React.createElement("style", null, LLQA_LGN_STEP_CSS),
        React.createElement("h1", { className: "lgn-title" }, lgnPearl ? llqaLgnWords(stepRec ? "Recovery code" : "Enter the code") : stepRec ? "Recovery code" : "Enter the code"),
        React.createElement(
          "p",
          { className: "lgn-lead", "aria-live": "polite" },
          stepRec
            ? "Type one of the ten codes you saved. Each one works once."
            : step.busy === "send"
              ? "Sending a 6-digit code to your email\u2026"
              : step.soon && step.next
                ? "A code goes out to your email in " + step.next + " seconds."
              : step.to
                ? ["We sent a 6-digit code to ", React.createElement("b", { key: "m", style: { fontWeight: 600, overflowWrap: "anywhere" } }, step.to), ". It works for 10 minutes."]
                : "This computer needs a code before it opens the CRM.",
        ),
        React.createElement(
          "form",
          {
            className: "lgn-form",
            noValidate: true,
            onSubmit: (e) => {
              e.preventDefault();
              stepCheck();
            },
          },
          stepRec
            ? React.createElement(
                "div",
                { className: "lgn-field" + (code ? " is-up" : "") + (error ? " is-bad" : "") },
                React.createElement("span", { className: "lgn-ic" }, React.createElement(LLQALgnIcon, { name: "key-round" })),
                React.createElement("input", { id: "lgn-rec", ref: lgnSecRef, type: "text", value: code, autoComplete: "off", autoCapitalize: "characters", spellCheck: false, onChange: (e) => setCode(e.target.value.toUpperCase().slice(0, 14)) }),
                React.createElement("label", { htmlFor: "lgn-rec" }, "Recovery code"),
              )
            : React.createElement(LLQALgnPinField, {
                value: code,
                code: true,
                inputRef: lgnSecRef,
                onChange: (v) => {
                  setCode(v);
                  if (v.length === 6 && code.length < 6) stepCheck(v);
                },
              }),
          step.acct.two === "always"
            ? null
            : React.createElement(
                "label",
                { className: "lgn-help lgn-trust" },
                React.createElement("input", { type: "checkbox", checked: !!step.trust, onChange: (e) => { const on = e.target.checked; setStep((s) => ({ ...s, trust: on })); } }),
                React.createElement("span", null, "Trust this computer for 30 days"),
              ),
          error ? React.createElement("div", { className: "lgn-err", role: "alert" }, React.createElement("span", null, React.createElement(LLQALgnIcon, { name: "circle-alert", size: 17 })), React.createElement("span", null, error)) : null,
          React.createElement(
            "button",
            { type: "submit", className: "lgn-go", "data-llqa-plain": "", disabled: !!step.busy },
            step.busy ? [React.createElement("span", { key: "s", className: "lgn-spin", "aria-hidden": "true" }), step.busy === "send" ? "Sending\u2026" : "Checking\u2026"] : ["Sign in", React.createElement(LLQALgnIcon, { key: "a", name: "arrow-right", size: 19 })],
          ),
        ),
        React.createElement(
          "div",
          { className: "lgn-help lgn-links" },
          stepRec ? null : React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", disabled: !!step.busy || step.next > 0, onClick: stepSend }, step.next > 0 ? "New code in " + step.next + " s" : "Send a new code"),
          React.createElement(
            "button",
            {
              type: "button",
              className: "lgn-link",
              "data-llqa-plain": "",
              onClick: () => {
                setCode("");
                setError("");
                setStep((s) => ({ ...s, how: stepRec ? "code" : "recovery" }));
                lgnFocus(lgnSecRef);
              },
            },
            stepRec ? "Use the code from the mail" : "Use a recovery code",
          ),
          React.createElement("button", { type: "button", className: "lgn-link", "data-llqa-plain": "", onClick: stepBack }, "Back"),
        ),
      );
  const lgnCard = lgnStep || React.createElement(
    "div",
    { ref: lgnCardRef, className: "lgn-card" + (shakeN ? " lgn-shake-" + (shakeN % 2) : ""), onPointerMove: lgnDawn || lgnPearl || lgnMeri ? undefined : lgnLight },
    lgnDawn || lgnPearl || lgnMeri ? null : React.createElement("div", { className: "lgn-badge" }, React.createElement("span", { className: "lgn-dot", "aria-hidden": "true" }), "Secure sign-in"),
    React.createElement("h1", { className: "lgn-title" }, lgnPearl ? llqaLgnWords(title) : title),
    React.createElement("p", { className: "lgn-lead" }, lead),
    React.createElement(
      "form",
      {
        className: "lgn-form",
        noValidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          lgnSubmit();
        },
      },
      React.createElement(LLQALgnWho, {
        people: lgnPeople,
        text: whoText,
        who,
        loading: dir === null,
        inputRef: lgnWhoRef,
        bad: !!error && !who,
        onText: (t) => {
          setWhoText(t);
          if (who) setWho(null);
          const pid = llqaLgnPid(t);
          if (pid && t.indexOf("-") >= 0 && !llqaLgnFind(lgnPeople, t).length) lgnPick(llqaLgnParent(pid));
        },
        onPick: lgnPick,
        onClear: lgnClear,
      }),
      fields,
      error ? React.createElement("div", { className: "lgn-err", role: "alert" }, React.createElement("span", null, React.createElement(LLQALgnIcon, { name: "circle-alert", size: 17 })), React.createElement("span", null, error)) : null,
      lgnNote ? React.createElement("div", { className: "lgn-ok", role: "status" }, lgnNote) : null,
      React.createElement(
        "button",
        { type: "submit", className: "lgn-go", "data-llqa-plain": "", disabled: !!v81.busy },
        v81.busy ? [React.createElement("span", { key: "s", className: "lgn-spin", "aria-hidden": "true" }), "Signing in\u2026"] : [go, React.createElement(LLQALgnIcon, { key: "a", name: "arrow-right", size: 19 })],
      ),
    ),
    React.createElement(LLQALgnNext, { who }),
    help,
  );
  const lgnFoot = React.createElement(
    "p",
    { className: "lgn-foot" },
    React.createElement("span", null, React.createElement(LLQALgnIcon, { name: "shield-check", size: 14 }), "Your own PIN or password \u00B7 every sign-in recorded"),
    React.createElement("span", null, "\u00A9 2026 Let's Learn Quran Academy"),
  );
  // Meridian: the sign-in on white; beside it, on cobalt, a live world clock of the academy's cities
  if (lgnMeri)
    return React.createElement(
      "div",
      { id: "llqa-login", className: "lgn-meri", style: { "--mhd": lgnHueAt } },
      React.createElement("style", null, LLQA_LGN_MERI_CSS),
      React.createElement(
        "div",
        { className: "lgn-mwrap" },
        React.createElement(
          "div",
          { className: "lgn-mcol" },
          React.createElement("header", { className: "lgn-mbrand" }, React.createElement(LLQALgnMeriMark, { brand: appSettings }), React.createElement("span", null, "Let's Learn Quran Academy")),
          React.createElement("main", { className: "lgn-mmain" }, lgnCard),
          React.createElement("p", { className: "lgn-mfoot" }, "Protected by everyone's own PIN or password, and a record of every sign-in.", React.createElement("br", null), "\u00A9 2026 Let's Learn Quran Academy"),
        ),
        React.createElement(
          "section",
          { className: "lgn-mpanel", "aria-label": "World clock" },
          React.createElement("i", { className: "lgn-mhue", "aria-hidden": "true" }),
          React.createElement(LLQALgnMeridian, null),
          React.createElement(LLQALgnMeriRow, null),
          React.createElement("p", { className: "lgn-mcap" }, "Where the academy teaches, right now.", React.createElement("small", null, "Point at a city to read its hour.")),
        ),
      ),
    );
  // Pearl: ebony, with a mother-of-pearl arch standing on the page's lower edge; the sign-in on the ebony beside it
  if (lgnPearl)
    return React.createElement(
      "div",
      { id: "llqa-login", className: "lgn-pearl" },
      React.createElement("style", null, LLQA_LGN_PEARL_CSS),
      React.createElement(
        "div",
        { className: "lgn-pwrap" },
        React.createElement(
          "div",
          { className: "lgn-pcol" },
          React.createElement("header", { className: "lgn-pbrand" }, React.createElement(LLQALgnPearlMark, { brand: appSettings }), React.createElement("span", null, "Let's Learn Quran Academy")),
          React.createElement("main", { className: "lgn-pmain" }, lgnCard),
          React.createElement("p", { className: "lgn-pfoot" }, "Protected by everyone's own PIN or password, and a record of every sign-in.", React.createElement("br", null), "\u00A9 2026 Let's Learn Quran Academy"),
        ),
        React.createElement(
          "figure",
          { className: "lgn-parch" },
          React.createElement(LLQALgnNacre, null),
          React.createElement("svg", { className: "lgn-pline", viewBox: "0 0 100 160", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" }, React.createElement("path", { d: "M6 160V68A64 64 0 0 1 50 7.2 64 64 0 0 1 94 68V160", pathLength: 1 })),
          React.createElement("p", { className: "lgn-pbism", lang: "ar", dir: "rtl" }, LLQA_LGN_BISM),
        ),
      ),
    );
  if (!lgnDawn)
    return React.createElement(
      "div",
      { id: "llqa-login" },
      React.createElement("style", null, LLQA_LGN_CSS),
      React.createElement(LLQALgnBackdrop, null),
      React.createElement(
        "div",
        { className: "lgn-wrap" },
        React.createElement(LLQALgnStory, { brand: appSettings }),
        React.createElement("main", { className: "lgn-side" }, React.createElement(LLQALgnOrbit, null), lgnCard, lgnFoot),
      ),
    );
  // Dawn: one centred column on a morning sky — the Bismillah, the academy (the sun rising behind its mark), the card
  return React.createElement(
    "div",
    { id: "llqa-login", className: "lgn-dawn" },
    React.createElement("style", null, LLQA_LGN_DAWN_CSS),
    React.createElement(LLQALgnDawnSky, null),
    React.createElement(
      "div",
      { className: "lgn-dwrap" },
      React.createElement("div", { className: "lgn-dbism", lang: "ar", dir: "rtl" }, LLQA_LGN_BISM),
      React.createElement(
        "header",
        { className: "lgn-dbrand" },
        React.createElement("div", { className: "lgn-dsunw", "aria-hidden": "true" }, React.createElement("i", { className: "lgn-dsun" })), // rising, then floating (one movement each: both drawn without the page)
        React.createElement("div", { className: "lgn-drings", "aria-hidden": "true" }, React.createElement("b", null), React.createElement("b", null), React.createElement("b", null)),
        React.createElement(LLQALgnDawnMark, { brand: appSettings }),
        React.createElement("div", null, React.createElement("div", { className: "lgn-dname" }, "Let's Learn Quran Academy"), React.createElement("div", { className: "lgn-dsmall" }, "Academy CRM")),
      ),
      React.createElement("main", { className: "lgn-dside" }, lgnCard, lgnFoot),
    ),
  );
};


