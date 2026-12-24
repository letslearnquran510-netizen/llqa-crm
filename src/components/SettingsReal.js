/* ============================================================
   v93 — Settings: the real thing or the truth
   Several cards showed made-up things (a backup "2 hours ago · 127 MB", system health, webhooks, API keys, automation
   rules, "Connected" services) and buttons that said "saved" without saving. Each is now either real, or says plainly
   that it isn't connected.
   ============================================================ */

/* ---------- backup: a copy of everything, kept in the cloud and on this computer ---------- */
const LLQA_BACKUP_LISTS = [
  ["students", "Students"], ["teachers", "Teachers and Timetable"], ["teamLeads", "Team leads"], ["arPayments", "Payments received"], ["apLiabilities", "Bills"], ["leaves", "Teachers' leave"],
  ["covers", "Leave cover"], ["makeups", "Make-up classes"], ["shifts", "Class moves"], ["leads", "Leads"], ["waitlist", "Waitlist"], ["salesMasterData", "Sales archive"], ["salesReferrals", "References"],
  ["rewards", "Referral rewards"], ["parentRequests", "Parents' requests"], ["parentNotes", "Parents' notes"], ["teacherFeedback", "Parents' ratings"], ["messageLog", "Messages sent"], ["qcViolations", "Quality control"],
  ["trainingPrograms", "Training"], ["hrInterviews", "Interviews"], ["hrHiring", "New hiring"], ["procInventory", "Inventory"], ["procPurchases", "Purchases"], ["autoAttendance", "Sign-in log"], ["customRoles", "Custom roles"], ["dailyProgress", "Class logs before v73"],
];
const LLQA_BACKUP_DOCS = [
  ["settings/preferences", "Settings"], ["settings/portalAccess", "Who can open what"], ["settings/automation", "Automation switches"], ["settings/calendar", "Holidays"], ["settings/messaging", "Message templates"],
  ["data/payrollHistory", "Payroll"], ["data/finance", "Finance (removed payments, vendors)"], ["data/reports", "Monthly reports"], ["data/attendanceHistory", "Attendance before v72"],
];
const LLQA_BACKUP_MONTHS = [["attendance", "Attendance"], ["classes", "Class logs"]];
const LLQABackup = (() => {
  const col = () => fb.db.collection("backups");
  const names = Object.fromEntries([...LLQA_BACKUP_LISTS, ...LLQA_BACKUP_DOCS, ...LLQA_BACKUP_MONTHS]);
  // everything as it is now: what this computer already has from the cloud, the rest read once (no PINs, no passwords).
  // since ("2026-11"): attendance and class logs from that month on — the older months don't change, and reading every
  // month again each time would use up the database's daily reads
  const collect = async (since) => {
    const st = LLQACloud.stores();
    const out = { v: 1, app: "LLQA CRM", version: window.__LLQA_VERSION__ || "", at: new Date().toISOString(), since: since || "", lists: {}, docs: {}, months: {} };
    const docsOf = async (name) => (await fb.db.collection(name).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    for (const [name] of LLQA_BACKUP_LISTS) out.lists[name] = st[name] && st[name].server ? st[name].data : await docsOf(name);
    for (const [path] of LLQA_BACKUP_DOCS) {
      const s = st["doc:" + path];
      if (s && s.server) out.docs[path] = s.data || {};
      else {
        const d = await fb.db.doc(path).get();
        if (d.exists) out.docs[path] = d.data() || {};
      }
    }
    for (const [name] of LLQA_BACKUP_MONTHS) {
      out.months[name] = {};
      const q = since ? fb.db.collection(name).where(firebase.firestore.FieldPath.documentId(), ">=", since) : fb.db.collection(name);
      (await q.get()).docs.forEach((d) => (out.months[name][d.id] = d.data() || {}));
    }
    return out;
  };
  const counts = (d) => Object.fromEntries(Object.entries(d.lists || {}).filter(([, l]) => (l || []).length).map(([k, l]) => [k, l.length]));
  const toB64 = (u8) => {
    let s = "";
    for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    return btoa(s);
  };
  const pack = async (txt) => {
    if (typeof CompressionStream !== "function") return { gz: false, body: txt };
    const u8 = new Uint8Array(await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    return { gz: true, body: toB64(u8) };
  };
  const unpack = async (h, body) => {
    if (!h.gz) return body;
    const bin = atob(body);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  };
  // kind: auto | manual | before (taken by itself just before a restore or a reset)
  const make = async (kind, since) => {
    const data = await collect(since);
    const txt = JSON.stringify(data);
    const p = await pack(txt);
    const SIZE = 900000;
    const n = Math.max(1, Math.ceil(p.body.length / SIZE));
    const id = "b" + data.at.replace(/\D/g, "").slice(0, 17) + Math.random().toString(36).slice(2, 5);
    for (let i = 0; i < n; i++) await col().doc(id + "_p" + i).set({ of: id, i, data: p.body.slice(i * SIZE, (i + 1) * SIZE) });
    // written last: a copy is listed only when all of it is there
    const head = { id, kind: kind || "manual", at: data.at, by: llqaPayActor(), parts: n, gz: p.gz, bytes: p.body.length, full: txt.length, counts: counts(data), since: data.since, version: data.version };
    await col().doc(id).set(head);
    return head;
  };
  const heads = async () => (await col().where("kind", "in", ["auto", "manual", "before"]).get()).docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const load = async (h) => {
    const parts = await Promise.all(Array.from({ length: h.parts }, (_, i) => col().doc(h.id + "_p" + i).get()));
    if (parts.some((p) => !p.exists)) throw new Error("A part of this copy is missing.");
    return JSON.parse(await unpack(h, parts.map((p) => p.data().data).join("")));
  };
  const drop = async (h) => {
    const b = fb.db.batch();
    b.delete(col().doc(h.id));
    for (let i = 0; i < h.parts; i++) b.delete(col().doc(h.id + "_p" + i));
    await b.commit();
  };
  const HOUR = 3600000;
  const every = (set) => ({ Hourly: HOUR, Weekly: 7 * 24 * HOUR })[(set && set.backupFreq) || "Daily"] || 24 * HOUR;
  // which copies go: older than the days kept, and of the hourly ones older than two days all but the last of each day.
  // The newest three and the newest one with every month always stay
  const spare = (list, days, now) => {
    const stay = new Set(list.slice(0, 3).concat(list.find((h) => !h.since) || []).map((h) => h.id));
    const seen = new Set();
    return list.filter((h) => {
      const t = Date.parse(h.at) || 0, day = llqaPkDate(t);
      const again = h.kind === "auto" && now - t > 48 * HOUR && seen.has(day);
      if (h.kind === "auto") seen.add(day);
      return !stay.has(h.id) && (now - t > days * 24 * HOUR || again);
    });
  };
  let at = 0, last = 0, busy = false;
  // staff computers: one of them makes the copy when it is due (the first to claim it). The cloud is asked once a
  // session and then only when the next one is due
  const tick = async () => {
    const ctx = LLQAApp.ctx || {}, set = ctx.appSettings || {};
    if (busy || Date.now() - at < 10 * 60000 || Date.now() - last < every(set) - 5 * 60000 || !llqaIsStaffSignIn() || set.autoBackup === false || !initFirebase()) return null;
    if (!["students", "teachers", "teamLeads", "arPayments", "doc:settings/preferences"].every((n) => LLQACloud.ready(n)) || !((ctx.students || []).length + (ctx.teachers || []).length)) return null;
    at = Date.now();
    busy = true;
    try {
      const ref = col().doc("_last"), month = todayPK().slice(0, 7);
      const was = await fb.db.runTransaction(async (tx) => {
        const s = await tx.get(ref);
        const d = (s.exists && s.data()) || {};
        last = Number(d.at) || 0;
        if (Date.now() - last < every(set) - 5 * 60000) return null;
        tx.set(ref, { at: Date.now(), by: llqaPayActor(), full: d.full || "" });
        return d;
      });
      if (!was) return null;
      last = Date.now();
      const whole = was.full !== month; // the first of each month has every month in it
      let h = null;
      try {
        h = await make("auto", whole ? "" : llqaPrevYm(month));
      } catch (e) {
        last = 0;
        await ref.set({ at: Number(was.at) || 0 }, { merge: true }); // not made: it is still due
        throw e;
      }
      if (whole) await ref.set({ full: month }, { merge: true });
      for (const x of spare(await heads(), Math.max(1, Number(set.retentionDays) || 90), Date.now()).slice(0, 20)) await drop(x);
      return h;
    } catch (e) {
      return null; // the next round tries again
    } finally {
      busy = false;
    }
  };
  // putting a copy back. how: "missing" (only what is not there now) | "exact" (as it was)
  const waitReady = async (store) => {
    store.start();
    for (let i = 0; i < 60 && !store.server; i++) await new Promise((r) => setTimeout(r, 500));
    if (!store.server) throw new Error("The cloud did not answer.");
  };
  // what is in the copy and not there now, at any depth; nothing that is there now is changed. Lists by their number,
  // attendance by its day, pay by its month
  const isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const fill = (old, now, byDay) => {
    if (isMap(old) && isMap(now)) {
      const out = { ...now };
      Object.keys(old).forEach((k) => (out[k] = out[k] === undefined || out[k] === null ? old[k] : fill(old[k], out[k], byDay)));
      return out;
    }
    if (Array.isArray(old) && Array.isArray(now)) {
      const key = (r) => (!isMap(r) ? null : byDay && r.date ? "d" + r.date : r.id != null ? "i" + r.id : r.date ? "d" + r.date : r.month ? "m" + r.month : null);
      const has = new Set(now.map(key));
      const add = old.filter((r) => key(r) && !has.has(key(r)));
      return add.length ? [...now, ...add].sort((a, b) => String(a.date || a.month || "").localeCompare(String(b.date || b.month || ""))) : now;
    }
    return now;
  };
  // exactly as it was: what a record got since the copy (a quit date, a hold) is emptied too
  const asWas = (now, was) => {
    const M = new Map((now || []).map((r) => [String(r.id), r]));
    return was.map((r) => {
      const n = M.get(String(r.id));
      const since = n ? Object.keys(n).filter((k) => r[k] === undefined && n[k] != null) : [];
      return since.length ? { ...r, ...Object.fromEntries(since.map((k) => [k, null])) } : r;
    });
  };
  // a teacher put back: a class that has moved to someone else since then is not booked a second time
  const freeStale = (t, students, back) => {
    if (!t._ttSchedule) return t;
    const S = new Map((students || []).map((s) => [String(s.id), s]));
    const tt = {};
    Object.keys(t._ttSchedule).forEach((d) => {
      tt[d] = { ...t._ttSchedule[d] };
      Object.keys(tt[d]).forEach((slot) => {
        const v = tt[d][slot];
        if (!v || typeof v !== "object" || !v.s || v.sid == null || v.sid === "" || back.has(String(v.sid))) return;
        const s = S.get(String(v.sid));
        if (!s || s.status === "quit" || !llqaRowsSafe(s).some((r) => (r.teacher || s.teacher) === t.name && r.day === d)) tt[d][slot] = "F";
      });
    });
    return { ...t, _ttSchedule: tt };
  };
  // students put back: their classes are booked again where every slot is still free → the names of those who need new times
  const bookAgain = async (ids) => {
    const S = LLQACloud.collection("students", []), T = LLQACloud.collection("teachers", []);
    await waitReady(T);
    const B = LLQABooking, left = [];
    for (const id of ids) {
      const s = (S.data || []).find((x) => String(x.id) === id);
      const rows = s && s.status !== "quit" ? llqaRowsSafe(s) : [];
      if (!rows.length) continue;
      const teachers = T.data || [], cells = B.studentCells(teachers, s), isQ = s.course !== "Subject";
      const pl = B.plan({ rows, country: s.country, state: s.state, teachers, isQuran: isQ, master: isQ ? rows[0].teacher || s.teacher : "", own: s });
      const res = pl.problems.length ? { ok: false } : B.rebook(teachers, cells, pl.items, { ...s, sub: isQ ? "" : llqaSubjects(s) || "Subject" });
      if (!res.ok) {
        if (cells.length < rows.length) left.push(s.name);
        continue;
      }
      const chg = new Map(res.teachers.filter((t, i) => t !== teachers[i]).map((t) => [String(t.id), t]));
      if (cells.length < rows.length && chg.size) await T.set((prev) => (prev || []).map((t) => chg.get(String(t.id)) || t));
    }
    return left;
  };
  const restore = async (data, pick0, how) => {
    let n = 0;
    const pick = { ...pick0 };
    // students and the Timetable belong together: one of them alone, as it was, would leave classes without a student
    if (how === "exact" && (pick.students || pick.teachers)) pick.students = pick.teachers = true;
    const back = new Set();
    for (const [name] of LLQA_BACKUP_LISTS) {
      const was = (data.lists || {})[name];
      if (!pick[name] || !Array.isArray(was)) continue;
      const s = LLQACloud.collection(name, []);
      await waitReady(s);
      const have = new Set((s.data || []).map((r) => String(r.id)));
      let add = was.filter((r) => r && r.id != null && !have.has(String(r.id)));
      if (name === "students") add.forEach((r) => back.add(String(r.id)));
      n += how === "exact" ? was.length : add.length;
      if (how === "exact") await s.set((prev) => asWas(prev, was));
      else if (add.length) {
        if (name === "teachers") {
          const S = LLQACloud.collection("students", []);
          await waitReady(S);
          add = add.map((t) => freeStale(t, S.data, back));
        }
        await s.set((prev) => [...(prev || []), ...add]);
      }
    }
    const left = how === "exact" ? [] : await bookAgain([...back]);
    const docs = [...LLQA_BACKUP_DOCS.map(([p]) => [p, p, (data.docs || {})[p]]), ...LLQA_BACKUP_MONTHS.flatMap(([m]) => Object.entries((data.months || {})[m] || {}).map(([id, v]) => [m, m + "/" + id, v]))];
    for (const [key, path, was] of docs) {
      if (!pick[key] || !was) continue;
      const s = LLQACloud.doc(path, {});
      await waitReady(s);
      n++;
      await s.set((now) => (how === "exact" ? was : fill(was, now || {}, /^(attendance\/|data\/attendanceHistory)/.test(path))));
    }
    return { n, left };
  };
  return { collect, counts, make, heads, load, drop, spare, tick, restore, fill, names, every };
})();
const llqaBytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const llqaCopyWhen = (iso) => {
  try {
    return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
  } catch (e) {
    return String(iso || "");
  }
};
const llqaBackupWhat = (h) => ["students", "teachers", "arPayments"].filter((k) => h.counts && h.counts[k]).map((k) => h.counts[k] + " " + { students: "students", teachers: "teachers", arPayments: "payments" }[k]).join(", ") || "settings only";
const llqaSaveJson = (name, data) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};
const llqaIsAdmin = () => ((LLQAApp.ctx || {}).user || {}).role === "superadmin";
// the copies in the cloud, shared by the two cards
const llqaUseBackups = () => {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const read = () => LLQABackup.heads().then((l) => { setList(l); setErr(""); }, (e) => { setList([]); setErr(llqaAuthMsg(e)); });
  useEffect(() => {
    read();
    const f = () => read();
    window.addEventListener("llqa-backups", f);
    return () => window.removeEventListener("llqa-backups", f);
  }, []);
  return [list, err];
};
const LLQABackupAuto = ({ settings, update }) => {
  const [list, err] = llqaUseBackups();
  const last = list && list[0];
  const late = last && settings.autoBackup !== false && Date.now() - Date.parse(last.at) > 2 * LLQABackup.every(settings);
  return React.createElement(
    SettingCard,
    { title: "Automatic Backup", icon: Download, color: c.success },
    React.createElement(SettingRow, { label: "Auto Backup", desc: "A full copy of the CRM's records in the cloud, made by the first office computer that is open when it is due" }, React.createElement(Toggle, { value: settings.autoBackup !== false, onChange: (v) => update("autoBackup", v) })),
    React.createElement(SettingRow, { label: "Backup Frequency" }, React.createElement(NativeSelectWrapper, { value: settings.backupFreq || "Daily", onChange: (e) => update("backupFreq", e.target.value), style: { padding: "6px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12 } }, ["Hourly", "Daily", "Weekly"].map((x) => React.createElement("option", { key: x }, x)))),
    React.createElement(SettingRow, { label: "Data Retention (days)", desc: "Older copies are removed by themselves (the newest three always stay). Hourly copies: one a day after two days." }, React.createElement(LLQANum, { type: "number", min: 1, value: settings.retentionDays, onChange: (e) => update("retentionDays", e.target.value), style: { width: 70, padding: "6px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12, textAlign: "center" } })),
    React.createElement(
      SettingRow,
      { label: "Last Backup", desc: last ? llqaBackupWhat(last) + " · by " + (last.by || "the CRM") : err || (list ? "" : "Looking…") },
      React.createElement("span", { style: { color: late ? c.danger : last ? c.success : c.warn, fontSize: 11, fontWeight: 600 } }, last ? llqaCopyWhen(last.at) + " · " + llqaBytes(last.bytes) : list ? "No copy yet" : "…"),
    ),
  );
};
const LLQABackupManual = () => {
  const [list, err] = llqaUseBackups();
  const [busy, setBusy] = useState("");
  const [say, setSay] = useState("");
  const run = async (what, f) => {
    setBusy(what);
    setSay("");
    try {
      setSay((await f()) || "");
    } catch (e) {
      setSay("⚠ Not done: " + llqaAuthMsg(e));
    }
    setBusy("");
  };
  const now = () => run("now", async () => {
    const h = await LLQABackup.make("manual");
    window.dispatchEvent(new Event("llqa-backups"));
    return "✓ Copy kept in the cloud: " + llqaBackupWhat(h) + ", " + llqaBytes(h.bytes) + ".";
  });
  const open = (h) => run(h.id, async () => {
    llqaOpen("restore", { data: await LLQABackup.load(h), label: llqaCopyWhen(h.at) });
  });
  const down = (h) => run(h.id, async () => {
    if (!(await llqaCodeFor("copy", "downloading a copy of the data"))) return; // v94
    llqaSaveJson("LLQA-Copy-" + String(h.at).slice(0, 10) + ".json", await LLQABackup.load(h));
    return "✓ Downloaded. It holds families' phone numbers and pay: keep the file private.";
  });
  return React.createElement(
    SettingCard,
    { title: "Manual Backup & Restore", icon: Package },
    React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 } }, llqaMini(busy === "now" ? "Copying…" : "Create Backup Now", now, { key: "n", big: true, solid: true, tone: "accent", disabled: !!busy }), llqaMini("Restore from a file…", () => llqaRestoreFile(setSay), { key: "f", big: true, disabled: !!busy || !llqaIsAdmin() })),
    say ? React.createElement("div", { style: { color: /^⚠/.test(say) ? c.danger : c.success, fontSize: 12, marginBottom: 8 } }, say) : null,
    React.createElement("h5", { style: { color: c.text, fontSize: 12, margin: "10px 0 6px" } }, "Copies in the cloud"),
    !list ? llqaSmall("Looking…", null, "l") : !list.length ? llqaSmall(err || "None yet. The first one is made by itself within a few minutes, or press Create Backup Now.", err ? c.danger : null, "e") : null,
    (list || []).slice(0, 30).map((h) =>
      React.createElement(
        "div",
        { key: h.id, style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid " + c.border, fontSize: 11, color: c.text } },
        React.createElement("span", { style: { minWidth: 150, fontWeight: 600 } }, llqaCopyWhen(h.at)),
        React.createElement("span", { style: { flex: 1, minWidth: 140, color: c.textSec } }, llqaBackupWhat(h) + " · " + llqaBytes(h.bytes)),
        React.createElement(Badge, { text: { auto: "Automatic", manual: "Manual", before: "Before a change" }[h.kind] || h.kind, color: h.kind === "auto" ? "accent" : "purple" }),
        llqaMini(busy === h.id ? "…" : "Download", () => down(h), { key: "d", disabled: !!busy || !llqaIsAdmin() }),
        llqaMini("Restore…", () => open(h), { key: "r", tone: "accent", disabled: !!busy || !llqaIsAdmin() }),
      ),
    ),
    llqaIsAdmin() ? null : llqaSmall("Downloading and restoring are for the Super Admin.", null, "a"),
  );
};
// a file saved with Download / Export All Data (or the older settings file)
const llqaRestoreFile = (say) => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      let d = null;
      try {
        d = JSON.parse(t);
      } catch (x) {}
      if (d && d.settings && !d.lists) d = { lists: { ...(Array.isArray(d.teamLeads) ? { teamLeads: d.teamLeads } : {}) }, docs: { "settings/preferences": d.settings, ...(d.access ? { "settings/portalAccess": d.access } : {}) }, months: {}, at: d.timestamp };
      if (!d || !d.lists) return say("⚠ This file isn't a copy made by the CRM (JSON from Download or Export All Data).");
      say("");
      llqaOpen("restore", { data: d, label: f.name });
    });
  };
  input.click();
};
const LLQABackupFiles = () => {
  const [say, setSay] = useState("");
  const [busy, setBusy] = useState(false);
  const tile = (title, sub, col, onClick) =>
    React.createElement("button", { key: title, onClick, disabled: busy || !llqaIsAdmin(), style: { background: c.bgDeep, border: "1px dashed " + col, borderRadius: 8, cursor: "pointer", padding: "18px 16px", color: c.text, textAlign: "center" } }, React.createElement(Download, { size: 20, color: col }), React.createElement("div", { style: { fontSize: 12, fontWeight: 600, marginTop: 6 } }, title), React.createElement("div", { style: { fontSize: 10, color: c.textSec, marginTop: 2 } }, sub));
  const exp = async () => {
    if (!(await llqaCodeFor("copy", "downloading a copy of the data"))) return; // v94
    setBusy(true);
    try {
      const d = await LLQABackup.collect();
      llqaSaveJson("LLQA-Full-Export-" + todayPK() + ".json", d);
      setSay("✓ Downloaded: " + Object.values(LLQABackup.counts(d)).reduce((a, n) => a + n, 0).toLocaleString("en-US") + " records with payroll, attendance and class logs (no PINs or passwords). Keep the file private.");
    } catch (e) {
      setSay("⚠ Not done: " + llqaAuthMsg(e));
    }
    setBusy(false);
  };
  return React.createElement(
    SettingCard,
    { title: "Import / Export", icon: Globe },
    React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 } }, tile("Import Data", "A file exported here (JSON). Excel and CSV are not read yet.", c.accent, () => llqaRestoreFile(setSay)), tile(busy ? "Collecting…" : "Export All Data", "Every record, to this computer", c.success, exp)),
    say ? React.createElement("div", { style: { color: /^⚠/.test(say) ? c.danger : c.success, fontSize: 12, marginTop: 10 } }, say) : null,
  );
};
const LLQARestoreWin = ({ data, label, onClose }) => {
  const now = (n) => (((LLQACloud.stores()[n] || {}).data) || []);
  const rows = LLQA_BACKUP_LISTS.filter(([n]) => ((data.lists || {})[n] || []).length || now(n).length).map(([n, t]) => {
    const was = (data.lists || {})[n] || [], cur = now(n);
    const have = new Set(cur.map((r) => String(r && r.id)));
    return { n, t, was: was.length, cur: cur.length, miss: was.filter((r) => r && !have.has(String(r.id))).length };
  });
  const docs = [...LLQA_BACKUP_DOCS.filter(([p]) => (data.docs || {})[p]), ...LLQA_BACKUP_MONTHS.filter(([m]) => Object.keys((data.months || {})[m] || {}).length)];
  const [pick, setPick] = useState(() => Object.fromEntries(rows.filter((r) => r.miss).map((r) => [r.n, true])));
  const [how, setHow] = useState("missing");
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  const pair = (n) => how === "exact" && (n === "students" || n === "teachers"); // as it was: these two go back together
  const box = (n) => React.createElement("input", { type: "checkbox", checked: pair(n) ? !!(pick.students || pick.teachers) : !!pick[n], onChange: (e) => setPick({ ...pick, ...(pair(n) ? { students: e.target.checked, teachers: e.target.checked } : { [n]: e.target.checked }) }), "aria-label": n });
  const go = async () => {
    const chosen = Object.keys(pick).filter((k) => pick[k]);
    if (how === "exact" && chosen.some(pair)) ["students", "teachers"].forEach((k) => chosen.includes(k) || chosen.push(k));
    if (!chosen.length) return setSay("⚠ Choose what to put back.");
    if (how === "exact" && prompt("This makes " + chosen.map((k) => LLQABackup.names[k]).join(", ") + " exactly as in the copy: records added since are REMOVED.\n\nType RESTORE to go on.") !== "RESTORE") return;
    if (!(await llqaCodeFor("restore", "restoring a backup"))) return; // v94
    setBusy(true);
    try {
      await LLQABackup.make("before"); // the state just before, in case this was the wrong copy
      const { n, left } = await LLQABackup.restore(data, pick, how);
      window.dispatchEvent(new Event("llqa-backups"));
      setSay("✓ Done: " + n + " record" + (n === 1 ? "" : "s") + " put back. The state just before is kept too (“Before a change”)." + (left.length ? " The old times of " + llqaFew(left) + " are taken now: choose new ones with Change classes." : ""));
    } catch (e) {
      setSay("⚠ Not finished: " + llqaAuthMsg(e));
    }
    setBusy(false);
  };
  return llqaShell(
    "Restore a copy — " + label,
    "Choose what to put back. Before anything changes, a copy of the CRM as it is now is kept.",
    React.createElement(
      "div",
      null,
      [["missing", "Put back only what is missing now", "Nothing that is in the CRM now is changed."], ["exact", "Make it exactly as in the copy", "Records added since are removed, changed ones go back. Students and the Timetable go back together."]].map(([k, t, d]) =>
        React.createElement("label", { key: k, style: { display: "flex", gap: 8, alignItems: "flex-start", padding: "6px 0", color: c.text, fontSize: 12, cursor: "pointer" } }, React.createElement("input", { type: "radio", name: "how", checked: how === k, onChange: () => setHow(k) }), React.createElement("span", null, React.createElement("b", null, t), React.createElement("div", { style: { color: c.textSec, fontSize: 11 } }, d)))),
      llqaTable(["", "List", "In the copy", "Now", "Missing now"], rows.map((r) => React.createElement("tr", { key: r.n }, llqaTd(box(r.n), "b"), llqaTd(r.t, "t"), llqaTd(r.was, "w"), llqaTd(r.cur, "c"), llqaTd(r.miss ? React.createElement("b", { style: { color: c.danger } }, r.miss) : "—", "m")))),
      React.createElement("div", { style: { display: "flex", gap: "6px 14px", flexWrap: "wrap", marginTop: 10, fontSize: 12, color: c.text } }, docs.map(([p, t]) => React.createElement("label", { key: p, style: { display: "flex", gap: 6, alignItems: "center", cursor: "pointer" } }, box(p), t + (data.since && !/\//.test(p) ? " (from " + llqaYmName(data.since) + ")" : "")))),
      say ? React.createElement("div", { role: "status", style: { color: /^⚠/.test(say) ? c.danger : c.success, fontSize: 12, marginTop: 10 } }, say) : null,
    ),
    [llqaMini(/^✓/.test(say) ? "Close" : "Cancel", onClose, { key: "x", big: true }), /^✓/.test(say) ? null : llqaMini(busy ? "Working…" : "Put back", go, { key: "ok", big: true, solid: true, tone: how === "exact" ? "danger" : "accent", disabled: busy })],
    { onClose, width: 640 },
  );
};

/* ---------- system health: measured, not made up ---------- */
const LLQASetHealth = () => {
  const [ms, setMs] = useState(null);
  const [sync, setSync] = useState(LLQASync.get());
  const [rules, setRules] = useState(null); // v94.1: are the newest database rules in Firebase?
  useEffect(() => {
    let on = true;
    const t0 = performance.now();
    LLQACloud.rawGet("_meta/sync").then((v) => on && setMs(v ? Math.round(performance.now() - t0) : -1));
    if (llqaIsAdmin()) llqaRulesCheck().then((r) => on && setRules(r), () => {});
    const off = LLQASync.sub((s) => on && setSync(s));
    return () => {
      on = false;
      off();
    };
  }, []);
  const ctx = LLQAApp.ctx || {};
  let used = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) used += (localStorage.key(i) || "").length + (localStorage.getItem(localStorage.key(i)) || "").length;
  } catch (e) {}
  const bad = Object.keys(sync.denied || {}).length + Object.keys(sync.errors || {}).length;
  const tiles = [
    ["Cloud", bad ? "Problem" : sync.mode === "cloud" ? "Connected" : "Not connected", bad ? bad + " list" + (bad === 1 ? "" : "s") + " refused or cut off" : Object.keys(sync.live || {}).length + " lists live", bad || sync.mode !== "cloud" ? c.danger : c.success],
    ["Answer time", ms == null ? "…" : ms < 0 ? "No answer" : ms + " ms", "one read, just now", ms != null && (ms < 0 || ms > 3000) ? c.danger : c.success],
    ["Waiting to be saved", String(sync.pending || 0), sync.writeError ? "last save failed: " + sync.writeError : "changes on this computer", sync.pending ? c.warn : c.success],
    ["Records", String((ctx.students || []).length + (ctx.teachers || []).length + (ctx.arPayments || []).length), llqaMany((ctx.students || []).length, "student") + " · " + llqaMany((ctx.teachers || []).length, "teacher") + " · " + llqaMany((ctx.arPayments || []).length, "payment"), c.success],
    ["In twice", String(llqaTwins().length), llqaTwins().length ? "press to review" : "nobody", llqaTwins().length ? c.warn : c.success, () => llqaOpen("twins", {})], // v93
    ["This computer's copy", llqaBytes(used * 2), "the browser allows about 10 MB", used * 2 > 8e6 ? c.warn : c.success],
    ...(llqaIsAdmin() ? [["Database rules", rules === null ? "…" : rules ? "Up to date" : "Update waiting", rules === false ? "press to see it" : "who may read and change what", rules === false ? c.warn : c.success, rules === false ? () => llqaOpen("dbRules", {}) : null]] : []),
  ];
  return React.createElement(
    SettingCard,
    { title: "System Health", icon: CheckCircle, color: c.success },
    React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 } }, tiles.map(([l, v, s, col, go]) => React.createElement(go ? "button" : "div", { key: l, ...(go ? { type: "button", onClick: go, "data-llqa-plain": "" } : {}), style: { background: c.bgDeep, borderRadius: 8, padding: "10px 12px", ...(go ? { border: "none", textAlign: "left", cursor: "pointer" } : {}) } }, React.createElement("div", { style: { color: c.textSec, fontSize: 10, fontWeight: 600 } }, l), React.createElement("div", { style: { color: col, fontSize: 16, fontWeight: 700, marginTop: 2 } }, v), React.createElement("div", { style: { color: c.textMuted, fontSize: 10, marginTop: 2 } }, s)))),
  );
};
// Settings → Advanced → Clear: this computer's copy of the lists (the cloud keeps everything); not while something waits
const llqaClearLocal = () => {
  if (LLQAPending.count()) return alert(LLQAPending.count() + " change(s) on this computer have not reached the cloud yet. Clear once they are saved.");
  if (!confirm("Clear this computer's copy of the CRM's lists? Nothing is deleted from the cloud; the page loads them again.")) return;
  try {
    Object.keys(localStorage).filter((k) => k.indexOf(LS_KEY) === 0).forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
  location.reload();
};

// Settings → Advanced → Reset: the rules, switches and look; never the academy's own details or money settings
const LLQA_SET_OWN = ["academyName", "tagline", "website", "email", "phone", "whatsapp", "address", "timezone", "regNumber", "ntnNumber", "facebook", "instagram", "youtube", "logoDataUrl", "logoFileName", "logoFit", "logoBg", "familyPayInfo", "fxRates", "courseFees", "currency"];
const llqaResetSettings = async (setSettings, say) => {
  if (prompt("Fines, office times, bonuses, working days, switches and the look go back to the defaults. The academy's details, payment details, exchange rates and course fees stay.\n\nA copy of everything is kept first (Backup & Data).\n\nType RESET to confirm:") !== "RESET") return;
  if (!(await llqaCodeFor("restore", "resetting the settings"))) return; // v94
  try {
    await LLQABackup.make("before");
  } catch (e) {
    return say("Nothing was reset: the copy could not be kept (" + llqaAuthMsg(e) + ").");
  }
  setSettings((prev) => Object.fromEntries(Object.entries(prev || {}).filter(([k]) => LLQA_SET_OWN.includes(k))));
  window.dispatchEvent(new Event("llqa-backups"));
  say("Done. The settings before this are in Backup & Data → Copies in the cloud (“Before a change”).");
};
// a setting never saved: what the CRM does without it (not the academy's details — those were examples)
const LLQA_SET_SHOWN = (() => {
  const { passwordRequireSpecial, twoFAEnabled, ...rest } = DEFAULT_SETTINGS;
  return Object.fromEntries(Object.entries(rest).filter(([k]) => !LLQA_SET_OWN.includes(k) || k === "timezone" || k === "currency"));
})();

/* ---------- the sign-in log ---------- */
const llqaLogTime = (a) => {
  if (a && a.time) return a.time;
  const s = a && a.serverTime;
  try {
    const d = !s ? null : typeof s.toDate === "function" ? s.toDate() : s.seconds != null ? new Date(s.seconds * 1000) : new Date(s);
    return d && !isNaN(d) ? d.toISOString() : "";
  } catch (e) {
    return "";
  }
};
const LLQA_LOG_WHO = ["Admins", "Team leads", "Teachers", "Families", "Other staff"];
const llqaLogWho = (role) => ({ superadmin: "Admins", teamlead: "Team leads", teacher: "Teachers", parent: "Families" })[role] || "Other staff";
const LLQALogRow = ({ l }) => {
  const ok = !l.status || l.status === "success";
  return React.createElement(
    "div",
    { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: c.bgDeep, border: "1px solid " + (ok ? c.border : llqaAlpha(c.danger, "44")), borderRadius: 8, padding: "8px 12px", fontSize: 11 } },
    React.createElement(ok ? Check : X, { size: 14, color: ok ? c.success : c.danger }),
    React.createElement("span", { style: { color: c.text, fontSize: 12, fontWeight: 600 } }, l.user || "?"),
    React.createElement(Badge, { text: { superadmin: "Admin", teamlead: "Team lead", teacher: "Teacher", parent: "Family" }[l.role] || l.role || "?", color: l.role === "superadmin" ? "purple" : l.role === "teamlead" ? "accent" : "success" }),
    React.createElement("span", { style: { color: c.textSec, flex: 1, minWidth: 140 } }, [l.method, l.device, l.browser].filter(Boolean).join(" · ") || (ok ? "Signed in" : l.status)),
    React.createElement("span", { style: { color: c.textMuted, whiteSpace: "nowrap" } }, l.time ? llqaCopyWhen(l.time) + " PKT" : "time not kept"),
  );
};

/* ---------- what the CRM really does by itself ---------- */
const LLQASetAutomations = () => {
  const ctx = LLQAApp.ctx || {};
  const a = ctx.automation || {}, set = ctx.appSettings || {};
  const rows = [
    ["feeAuto", "Fee status", "Unpaid " + LLQA_FEE_GRACE + " days after the due day becomes overdue; paid when the month is paid.", ["sales", "fees"]],
    ["coverAuto", "Cover for a teacher on leave", "Each class goes to the best free teacher.", ["timetable", "leavecover"]],
    ["clockAuto", "Clock changes", "When a family's clocks change, their classes keep the family's time.", ["sales", "clock"]],
    ["", "Absent, late and early fines", llqaFineRules(set).autoAbsent ? "Marked at each teacher's exit time; the rules are in HR & Attendance." : "Absences are not marked by themselves (HR & Attendance).", null, llqaFineRules(set).autoAbsent],
    ["", "Salaries", "Last month's pay is worked out from the 1st, for you to approve.", ["payroll"], true],
    ["", "Repeating bills", "Next month's bill is added when it is due.", ["ap"], true],
    ["", "Students' leave", "Starts and ends on its days.", ["students"], true],
    ["", "Sign-ins", "Made for new teachers, families and team leads; switched off when someone leaves.", null, true],
    ["", "Follow-up messages", "Prepared every day; you send each with one click.", ["sales", "autopilot"], true],
    ["", "Backup", "A full copy in the cloud, " + String(set.backupFreq || "Daily").toLowerCase() + ".", null, set.autoBackup !== false],
  ];
  return React.createElement(
    SettingCard,
    { title: "Automation Rules", icon: Clock, color: c.purple },
    React.createElement("p", { style: { color: c.textSec, fontSize: 11, margin: "0 0 6px" } }, "What the CRM does by itself while an office computer is open."),
    rows.map(([k, t, d, go, fixed]) => {
      const on = k ? a[k] !== false : !!fixed;
      return React.createElement(
        "div",
        { key: t, style: { display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid " + c.border } },
        React.createElement("div", { style: { flex: 1 } }, React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 600 } }, t), React.createElement("div", { style: { color: c.textSec, fontSize: 10, marginTop: 2 } }, d)),
        go ? llqaMini("Open", () => llqaGo(go[0], go[1]), { key: "o" }) : null,
        k ? React.createElement(Toggle, { value: on, onChange: (v) => llqaSetOpt({ [k]: v }) }) : React.createElement(Badge, { text: on ? "On" : "Off", color: on ? "success" : "warn" }),
      );
    }),
  );
};

/* ---------- not connected: said plainly ---------- */
const llqaPlainCard = (title, icon, text, btn) => React.createElement(SettingCard, { title, icon }, React.createElement("p", { style: { color: c.textSec, fontSize: 12, margin: "0 0 " + (btn ? "10px" : "0"), lineHeight: 1.5 } }, text), btn || null);
const LLQASetNoKeys = () => llqaPlainCard("API Credentials", Package, "No outside service is connected, so there are no keys to keep. Secret keys should never be typed here: everything in this page can be read by whoever opens it.");
const LLQASetNoApi = () => llqaPlainCard("API & Webhooks", Globe, "The CRM has no API or webhooks: no other program can read or change it with a key. (The key and the “Active” addresses shown here before were examples and never worked.)");
const LLQASetTemplates = () => llqaPlainCard("Message Templates", BookOpen, LLQA_TEMPLATES.length + " messages are ready for WhatsApp (welcome, fee reminder, overdue, receipt, class moved, holidays …). The CRM fills in the names, times and amounts; you press send. The CRM sends no emails.", llqaMini("Edit the messages", () => llqaOpen("templates", {}), { big: true, tone: "accent" }));
const LLQASetServices = () => {
  const rows = [
    ["WhatsApp", "Messages open in WhatsApp with the text ready; you press send. Nothing is sent by itself.", "Works", "success"],
    ["Zoom", "Each teacher's own meeting link is kept in HR → Teachers → Zoom Links and shown to their families.", "Works", "success"],
    ["Dialer", "The call button opens your dialer with the number (address in the message settings).", String(((LLQAApp.ctx || {}).messaging || {}).dialer || "").trim() ? "Works" : "No address yet", String(((LLQAApp.ctx || {}).messaging || {}).dialer || "").trim() ? "success" : "warn"],
    ["Email, SMS, Google Calendar, Google Analytics, Make.com / Zapier", "They need a server or an account that isn't set up for the CRM.", "Not connected", "warn"],
  ];
  return React.createElement(SettingCard, { title: "Connected Services", icon: Globe, color: c.cyan }, rows.map(([t, d, s, col]) => React.createElement("div", { key: t, style: { display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid " + c.border } }, React.createElement("div", { style: { flex: 1 } }, React.createElement("div", { style: { color: c.text, fontSize: 12, fontWeight: 600 } }, t), React.createElement("div", { style: { color: c.textSec, fontSize: 10, marginTop: 2 } }, d)), React.createElement(Badge, { text: s, color: col }))));
};
// how families paid, from the payments recorded
const LLQASetGateways = () => {
  const m = new Map();
  ((LLQAApp.ctx || {}).arPayments || []).forEach((p) => {
    const k = (p && p.gateway) || "Not said";
    const x = m.get(k) || { n: 0, last: "" };
    x.n++;
    if (String(p.paidDate || "") > x.last) x.last = String(p.paidDate || "");
    m.set(k, x);
  });
  const rows = [...new Set([...LLQA_GATEWAYS, ...m.keys()])].map((k) => [k, m.get(k)]).sort((a, b) => ((b[1] || {}).n || 0) - ((a[1] || {}).n || 0));
  return React.createElement(
    SettingCard,
    { title: "Payments received, by method", icon: CreditCard, color: c.purple },
    React.createElement("p", { style: { color: c.textSec, fontSize: 11, margin: "0 0 6px" } }, "The CRM doesn't take payments itself: no gateway is connected. You choose how a family paid when you record the payment."),
    rows.map(([k, x]) => React.createElement("div", { key: k, style: { display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid " + c.border, fontSize: 12, color: c.text } }, React.createElement("span", { style: { fontWeight: 600 } }, k), React.createElement("span", { style: { color: x ? c.success : c.textMuted } }, x ? x.n + " payment" + (x.n === 1 ? "" : "s") + (x.last ? " · last " + llqaDateYear(x.last) : "") : "none recorded"))),
  );
};
// the usual fee of each course: offered in Add Student
const LLQA_COURSES = ["Quran", "EN-Quaida", "Quran with Tajweed", "Quran-Memo", "Saudi Quran", "Quran+Memo+Islamic Ed", "Eng/Noorani Quaida", "Subject"];
const llqaUsualFee = (course) => {
  const f = ((((LLQAApp.ctx || {}).appSettings || {}).courseFees || {})[String(course || "").replace(/[./]/g, " ")]) || null;
  return f && Number(f.amount) > 0 ? { amount: String(f.amount), currency: f.currency || "USD" } : null;
};
const LLQASetPrices = ({ settings, update }) => {
  const fees = settings.courseFees || {};
  return React.createElement(
    SettingCard,
    { title: "Course Fees", icon: DollarSign },
    React.createElement("p", { style: { color: c.textSec, fontSize: 11, margin: "0 0 6px" } }, "The usual monthly fee of each course, offered with one click in Add Student. A student's own fee is the one on their record."),
    LLQA_COURSES.map((k) => {
      const key = k.replace(/[./]/g, " ");
      const f = fees[key] || {};
      const put = (p) => update("courseFees", { ...fees, [key]: { currency: "USD", ...f, ...p } });
      return React.createElement(
        SettingRow,
        { key: k, label: k, desc: "Per month" },
        React.createElement(
          "div",
          { style: { display: "flex", gap: 6 } },
          React.createElement(LLQANum, { type: "number", min: 0, "aria-label": k + " fee", placeholder: "not set", value: f.amount || "", onChange: (e) => put({ amount: e.target.value }), style: { width: 80, padding: "6px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12, textAlign: "right" } }),
          React.createElement(NativeSelectWrapper, { value: f.currency || "USD", onChange: (e) => put({ currency: e.target.value }), style: { padding: "6px 10px", background: c.bgInput, border: "1px solid " + c.border, borderRadius: 5, color: c.text, fontSize: 12 } }, LLQA_FEE_CURRENCIES.map((x) => React.createElement("option", { key: x }, x))),
        ),
      );
    }),
  );
};
const LLQASetRolesNote = () => llqaPlainCard("What each role can do", Shield, "The table above is what the CRM follows: a page that is ticked opens for that role. The Super Admin sees everything; a family sees only its own children; a teacher only their own students. For anything else, make a custom role below.");
// switches the CRM doesn't use: said on the row (see SettingRow)
const LLQA_SET_OFF = {
  emailEnabled: "Not connected: the CRM sends no emails.",
  smsEnabled: "Not connected: the CRM sends no SMS.",
  pushEnabled: "Not connected. Notices show inside the CRM while it is open.",
  whatsappEnabled: "Not connected. Messages open in WhatsApp with the text ready, you press send.",
  notifyFeeOverdue: "No effect yet: Sales → Fee Cycle and Autopilot always show overdue fees.",
  notifyAttendance: "No effect yet: Attendance always shows who hasn't signed in.",
  notifyNewEnroll: "No effect yet: the welcome notice always shows.",
  notifyTeacherLate: "No effect yet: late sign-ins always show in Attendance.",
  notifyDailyReport: "Not connected: no email is sent.",
  familyDiscount2: "Not applied by itself: type the agreed fee on each student.",
  familyDiscount3: "Not applied by itself: type the agreed fee on each student.",
  annualDiscount: "Not applied by itself: record the amount received.",
  referralBonus: "No effect here: the reward is set in Sales → References.",
  scholarshipFund: "No effect yet: type the agreed fee on the student.",
  gracePeriod: "No effect here: a fee is overdue 5 days after its due day (Sales → Fee Cycle).",
  lateFeeAmount: "Not applied by itself.",
  autoSuspendMonths: "Not automatic: Sales → Fee Cycle suggests a hold, you decide.",
  ramadanAdjust: "No effect here: use Timetable → Holidays (Ramadan).",
  language: "No effect yet: the CRM is in English.",
  dateFormat: "No effect yet: dates show as 22 Dec 2026.",
  weekStart: "No effect yet.",
  showTooltips: "No effect yet.",
  academicYearStart: "For your notes: nothing in the CRM uses it.",
  academicYearEnd: "For your notes: nothing in the CRM uses it.",
  fyStart: "For your notes: Finance works by calendar month.",
  classDuration: "No effect: the Timetable works in half-hour classes.",
  maxStudentsPerTeacher: "No effect yet: teachers are matched by free slots.",
  trialClass: "No effect here: choose Trial classes when adding a student.",
  cameraOnPolicy: "For your notes: the CRM can't see the camera.",
  aiEnabled: "Not connected: the CRM has no AI service.",
  aiReminders: "Not connected.",
  aiInsights: "Not connected. Sales → Revenue shows real churn and forecasts.",
  automationRules: "No effect: what runs by itself is listed below.",
};
