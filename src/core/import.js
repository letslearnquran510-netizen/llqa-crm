/* ============================================================
   v95 — teachers and students from Excel, CSV or Google Sheets.
   A file, or cells copied from a sheet, is read on this computer only. Its headings are matched to the boxes of the
   forms, every row is checked with the forms' own rules, and what is ready is added in one go: students with their
   classes in the Timetable. Each row is seen before anything is saved, what can't be added says why, and the last
   import can be taken back while its window is open.
   ============================================================ */

/* ---------- reading ---------- */
// "a,b" / "a;b" / cells copied from a sheet (tabs), with quotes → rows of text
const llqaCsvRows = (text) => {
  const t = String(text || "").replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const head = t.slice(0, t.indexOf("\n") < 0 ? t.length : t.indexOf("\n"));
  const n = (ch) => head.split(ch).length - 1;
  const sep = n("\t") ? "\t" : n(";") > n(",") ? ";" : ",";
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"' && !cell.trim()) {
      cell = "";
      q = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
};
// the parts of an .xlsx (a zip): name → its text
const llqaUnzip = async (buf) => {
  const v = new DataView(buf), u = new Uint8Array(buf);
  let e = -1;
  for (let i = u.length - 22; i >= 0 && i > u.length - 66000; i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      e = i;
      break;
    }
  if (e < 0) throw new Error("not a workbook");
  const parts = new Map();
  let p = v.getUint32(e + 16, true);
  for (let i = 0, k = v.getUint16(e + 10, true); i < k && v.getUint32(p, true) === 0x02014b50; i++) {
    const nl = v.getUint16(p + 28, true);
    parts.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = parts.get(name);
    if (!f) return "";
    const d = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    const raw = u.subarray(d, d + f.size);
    if (f.how === 0) return new TextDecoder().decode(raw);
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  };
};
const llqaXlDate = (n, base1904) => new Date(Date.UTC(1899, 11, 30) + Math.floor(n + (base1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10);
const llqaXlTime = (n) => {
  const m = Math.round((n - Math.floor(n)) * 1440) % 1440, h = Math.floor(m / 60);
  return ((h % 12) || 12) + ":" + String(m % 60).padStart(2, "0") + (h >= 12 ? " PM" : " AM");
};
const llqaXlsxSheets = async (buf) => {
  const read = await llqaUnzip(buf);
  const xml = (t) => new DOMParser().parseFromString(t || "<a/>", "application/xml");
  const all = (n, tag) => [...n.getElementsByTagNameNS("*", tag)];
  const wb = xml(await read("xl/workbook.xml")), rels = all(xml(await read("xl/_rels/workbook.xml.rels")), "Relationship");
  const str = all(xml(await read("xl/sharedStrings.xml")), "si").map((si) => all(si, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join(""));
  // which cell styles are dates or times (a date is a number in the file)
  const st = xml(await read("xl/styles.xml"));
  const own = new Map(all(st, "numFmt").map((f) => [f.getAttribute("numFmtId"), String(f.getAttribute("formatCode") || "").replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, "")]));
  const kinds = all(st, "cellXfs").flatMap((x) => all(x, "xf")).map((x) => {
    const id = x.getAttribute("numFmtId") || "0", n = Number(id), code = own.get(id) || "";
    if ((n >= 14 && n <= 17) || n === 22 || (n >= 27 && n <= 36) || (n >= 50 && n <= 58) || /[yd]/i.test(code)) return "date";
    return (n >= 18 && n <= 21) || (n >= 45 && n <= 47) || /h/i.test(code) ? "time" : "";
  });
  const b1904 = all(wb, "workbookPr").some((x) => /^(1|true)$/.test(x.getAttribute("date1904") || ""));
  const out = [];
  for (const sh of all(wb, "sheet")) {
    const rid = sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || sh.getAttribute("r:id");
    const rel = rels.find((r) => r.getAttribute("Id") === rid);
    const to = String((rel && rel.getAttribute("Target")) || "").replace(/^\/(xl\/)?/, "");
    if (!to || sh.getAttribute("state") === "veryHidden") continue;
    const rows = [];
    all(xml(await read("xl/" + to)), "row").forEach((r, i) => {
      const row = [];
      all(r, "c").forEach((cl, j) => {
        const ref = String(cl.getAttribute("r") || "").replace(/\d+/g, "");
        const at = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : j;
        const t = cl.getAttribute("t") || "n", v = all(cl, "v")[0], raw = v ? v.textContent : "";
        let val = raw;
        if (t === "s") val = str[Number(raw)] || "";
        else if (t === "inlineStr") val = all(cl, "t").map((x) => x.textContent).join("");
        else if (t === "b") val = raw === "1" ? "yes" : "no";
        else if (t === "e") val = "";
        else if (t === "n" && raw !== "") {
          const n = Number(raw), k = kinds[Number(cl.getAttribute("s") || 0)] || "";
          val = k === "date" && n >= 1 ? llqaXlDate(n, b1904) : k && n < 1 ? llqaXlTime(n) : k === "time" ? llqaXlTime(n) : String(Math.round(n * 1e6) / 1e6);
        }
        row[at] = val;
      });
      rows[Number(r.getAttribute("r") || i + 1) - 1] = Array.from(row, (x) => (x == null ? "" : x));
    });
    out.push({ name: sh.getAttribute("name") || "Sheet", rows: Array.from(rows, (x) => x || []) });
  }
  return out;
};
// → {sheets} or {error}
const llqaSheetFile = async (file) => {
  if (!file) return { error: "No file chosen." };
  if (file.size > 12e6) return { error: "This file is larger than 12 MB. Keep only the list itself and save it again." };
  const buf = await file.arrayBuffer();
  const u = new Uint8Array(buf.slice(0, 4));
  if (u[0] === 0x50 && u[1] === 0x4b) {
    if (typeof DecompressionStream !== "function") return { error: "This browser can't open Excel files: update it, or save the sheet as CSV." };
    try {
      return { sheets: await llqaXlsxSheets(buf) };
    } catch (e) {
      return { error: "This file can't be read as an Excel workbook. Save it again as .xlsx or CSV." };
    }
  }
  if (u[0] === 0xd0 && u[1] === 0xcf) return { error: "This is an old Excel file (.xls). Open it, choose Save as → Excel Workbook (.xlsx), and choose that one." };
  let t = "";
  try {
    t = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch (e) {
    t = new TextDecoder("windows-1252").decode(buf);
  }
  return { sheets: [{ name: file.name || "CSV", rows: llqaCsvRows(t) }] };
};

/* ---------- which column is what ---------- */
// [field, name shown, headings that mean it]
const LLQA_IMP_FIELDS = {
  students: [
    ["name", "Student name", "student name,name of student,student,child name,child,full name,name,kid"],
    ["parent", "Parent", "parent guardian name,parent name,parent guardian,parent,guardian name,guardian,father name,father,mother name,mother,parents,parent lead"],
    ["phone", "Phone / WhatsApp", "phone whatsapp,whatsapp number,whatsapp no,whatsapp,phone number,phone no,phone,contact number,contact no,contact,mobile number,mobile,cell,number"],
    ["email", "Email", "email address,e mail,email"],
    ["age", "Age", "student age,age"],
    ["gender", "Gender", "gender,sex"],
    ["country", "Country", "country name,country"],
    ["state", "State / city", "state province,state region,state,province,region,city,location,time zone,timezone"],
    ["course", "Course", "course name,course,program,programme,class name"],
    ["subjects", "Subjects", "specific subjects,specific subject,subjects,subject"],
    ["classes", "Class times", "class times,class schedule,classes,schedule,class timings,class timing,timings,timing,days and time,day and time,days time,class time"],
    ["days", "Days", "class days,days,day,weekdays"],
    ["time", "Time", "start time,time"],
    ["teacher", "Teacher", "master assigned teacher,assigned teacher,teacher name,name of teacher,teacher,tutor,ustad"],
    ["fee", "Monthly fee", "monthly fee,fee amount,fees amount,fee per month,fee,fees,amount,monthly fees"],
    ["currency", "Currency", "currency"],
    ["dueDay", "Fee due day", "fee due day,due day,fee due date,due date,billing day,fee day,payment day,fee date"],
    ["feeStatus", "Fee status", "fee status,payment status,trial paid,paid trial"],
    ["status", "Status", "student status,status"],
    ["dor", "Registered on", "date of registration,registration date,reg date,dor,start date,starting date,admission date,date of admission,joining date,enrolment date,enrollment date,joined,date"],
    ["code", "Code", "student code,student id,roll no,roll number,code,id"],
    ["family", "Family group", "family group,family name,family"],
    ["ref", "Referred by", "reference referred by,referred by,reference,referral"],
    ["type", "Class type", "class type,type"],
    ["notes", "Notes", "notes special requirements,special requirements,notes,note,remarks,comments,comment"],
  ],
  teachers: [
    ["name", "Name", "teacher name,name of teacher,teacher,full name,name,ustad"],
    ["code", "Code", "teacher code,employee code,employee id,teacher id,code,id"],
    ["gender", "Gender", "gender,sex"],
    ["location", "Location", "work location,location,on site wfh,onsite wfh,iba wfh,wfh iba,office home,work from,work mode,on site,onsite,wfh"],
    ["dept", "Department", "department,dept"],
    ["subjects", "Subjects", "specific subjects,subjects,subject,teaches"],
    ["lead", "Team lead", "team lead,team leader,lead,supervisor"],
    ["status", "Status", "status"],
    ["join", "Join date", "join date,joining date,date of joining,joined,start date,hire date"],
    ["paytype", "Pay type", "pay type,salary type,paid by"],
    ["salary", "Salary", "monthly salary,basic salary,salary,pay"],
    ["rate", "Rate per class", "rate per class,per class rate,class rate,per class,rate"],
    ["rateS", "Rate per subject class", "rate per subject class,subject rate,subject class rate"],
    ["phone", "Phone", "phone whatsapp,whatsapp number,whatsapp,phone number,phone no,phone,contact number,contact no,contact,mobile number,mobile,cell"],
    ["emergency", "Emergency contact", "emergency contact,emergency number,emergency phone,emergency"],
    ["email", "Email", "email address,e mail,email"],
    ["shifts", "Shifts", "shifts,shift,working shift"],
    ["bank", "Bank", "bank name,bank"],
    ["account", "Account / IBAN", "account number iban,account number,account no,iban,account"],
    ["zoom", "Zoom link", "zoom meeting link for taking classes,zoom meeting link,zoom link,zoom,meeting link"],
    ["cnic", "CNIC", "cnic number,cnic no,cnic"],
    ["dob", "Date of birth", "date of birth,birth date,dob,birthday"],
    ["qualification", "Qualification", "qualification,education"],
    ["specialization", "Specialization", "specialization,specialisation,speciality"],
    ["languages", "Languages", "languages spoken,languages,language"],
    ["address", "Address", "home address,address"],
    ["notes", "Notes", "internal notes,notes,note,remarks,comments"],
  ],
};
const LLQA_IMP_NEED = { students: ["name", "parent"], teachers: ["name", "gender"] };
const llqaHeadKey = (v) => llqaClean(v).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
// the heading row and what each of its columns is → {at, map: {field: column}, heads}
const llqaImpHeads = (rows, kind) => {
  const F = LLQA_IMP_FIELDS[kind].map(([k, , as]) => [k, as.split(",")]);
  const read = (row) => {
    const heads = (row || []).map(llqaHeadKey), map = {}, used = new Set();
    // the best heading of all first ("Student name" before "Name"), then the next
    const hits = [];
    F.forEach(([k, as]) => as.forEach((a, rank) => heads.forEach((h, col) => h && (h === a || (a.length > 3 && (h.startsWith(a + " ") || h.endsWith(" " + a)))) && hits.push({ k, col, w: (h === a ? 0 : 100) + rank }))));
    hits.sort((a, b) => a.w - b.w || a.col - b.col).forEach((x) => {
      if (map[x.k] != null || used.has(x.col)) return;
      map[x.k] = x.col;
      used.add(x.col);
    });
    return { map, heads: (row || []).map((x) => llqaClean(x)) };
  };
  let best = null;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = read(rows[i]), n = Object.keys(r.map).length;
    if (n >= 2 && (!best || n > best.n)) best = { at: i, n, ...r };
  }
  return best;
};

/* ---------- words → the forms' own values ---------- */
const LLQA_IMP_ABBR = {
  USA: "AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming",
  Canada: "AB Alberta,BC British Columbia,MB Manitoba,NB New Brunswick,NL Newfoundland and Labrador,NS Nova Scotia,NT Northwest Territories,NU Nunavut,ON Ontario,PE Prince Edward Island,QC Quebec,SK Saskatchewan,YT Yukon",
  Australia: "NSW New South Wales,VIC Victoria,QLD Queensland,WA Western Australia,SA South Australia,TAS Tasmania,ACT Australian Capital Territory,NT Northern Territory",
};
const llqaImpAbbr = (country, v) => {
  const k = llqaClean(v).toUpperCase().replace(/\./g, "");
  const x = (LLQA_IMP_ABBR[country] || "").split(",").find((y) => y.split(" ")[0] === k);
  return x ? x.slice(x.indexOf(" ") + 1) : v;
};
// a day written any usual way → "2026-01-05", "" (empty) or null (not understood)
const llqaImpDate = (v, dmy) => {
  const s = llqaClean(v);
  if (!s || /^[-—]+$/.test(s)) return "";
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) return s.slice(0, 10).split("-").map((x) => x.padStart(2, "0")).join("-").slice(0, 10);
  if (/^\d{5}(\.\d+)?$/.test(s) && Number(s) > 20000 && Number(s) < 60000) return llqaXlDate(Number(s));
  const M = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  const make = (y, m, d) => {
    const yy = y < 100 ? y + (y > 60 ? 1900 : 2000) : y;
    const t = new Date(Date.UTC(yy, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
  };
  let m = s.match(/^(\d{1,2})[\s./-]+([a-z]{3,9})\.?,?[\s./-]+(\d{2,4})$/i);
  if (m && M.indexOf(m[2].slice(0, 3).toLowerCase()) >= 0) return make(+m[3], M.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
  if (m && M.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) return make(+m[3], M.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (!m) return null;
  const a = +m[1], b = +m[2];
  return a > 12 ? make(+m[3], b, a) : b > 12 ? make(+m[3], a, b) : dmy ? make(+m[3], b, a) : make(+m[3], a, b);
};
// "Mon-Fri", "Mon, Wed & Fri", "MWF", "daily" → ["Mon", …]
const llqaImpDays = (v) => {
  const D = LLQABooking.DAYS, s = llqaClean(v).toLowerCase();
  if (!s) return [];
  if (/\b(daily|weekdays?|every ?day|5 days?)\b/.test(s)) return D.slice(0, 5);
  if (/\bweekends?\b/.test(s)) return D.slice(5);
  const idx = (t) => D.findIndex((d) => t.startsWith(d.toLowerCase()));
  const out = new Set();
  s.replace(/(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:-|–|to)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*/g, (m, a, b) => {
    for (let i = idx(a), n = 0; n < 7; i = (i + 1) % 7, n++) {
      out.add(D[i]);
      if (i === idx(b)) break;
    }
    return " ";
  }).replace(/mon|tue|wed|thu|fri|sat|sun/g, (a) => out.add(D[idx(a)]) && a);
  if (!out.size && /^[mtwhfsu\s,/&.-]+$/.test(s)) {
    const k = { mwf: [0, 2, 4], tt: [1, 3], tth: [1, 3], mw: [0, 2], mf: [0, 4], mtwtf: [0, 1, 2, 3, 4], mtwthf: [0, 1, 2, 3, 4], ss: [5, 6] }[s.replace(/[^a-z]/g, "")];
    (k || []).forEach((i) => out.add(D[i]));
  }
  return D.filter((d) => out.has(d));
};
// "5:00 PM", "17:30", "5pm" → "0500 PM"; {err} when it isn't one
const llqaImpTime = (v) => {
  const m = llqaClean(v).toLowerCase().match(/(\d{1,2})(?:\s*[:.h]\s*(\d{2})|(\d{2}))?(?!\d)\s*(a\.?m\.?|p\.?m\.?|noon)?/); // "530pm" is 5:30, not 53
  if (!m) return { err: "no time" };
  let h = +m[1], mi = +(m[2] || m[3] || 0);
  const ap = m[4] ? (/^a/.test(m[4]) ? "AM" : "PM") : "";
  if (mi > 59 || h > 24 || (ap && (h > 12 || h < 1))) return { err: "“" + llqaClean(v) + "” isn't a time" };
  if (!ap && h >= 1 && h <= 12 && !/^0\d|^12/.test(m[0])) return { err: "“" + llqaClean(v) + "”: morning or evening? Write AM or PM" };
  if (ap === "PM" && h !== 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  if (h === 24) h = 0;
  if (mi !== 0 && mi !== 30) return { err: "“" + llqaClean(v) + "”: classes start at :00 or :30" };
  return { h, mi, time: String(h % 12 || 12).padStart(2, "0") + String(mi).padStart(2, "0") + " " + (h >= 12 ? "PM" : "AM") };
};
// the classes of a row → {rows: [{day, h, mi, time}], err}
const llqaImpClasses = (classes, days, time) => {
  const out = [];
  let err = "";
  const put = (ds, t) => {
    const x = llqaImpTime(t);
    if (x.err) err = err || x.err;
    else if (!ds.length) err = err || "“" + llqaClean(t) + "”: on which day?";
    else ds.forEach((d) => out.push({ day: d, ...x }));
  };
  const text = llqaClean(classes);
  const TIME = /\d{1,2}(?:\s*[:.]\s*\d{2}|\d{2})?\s*(?:[ap]\.?m\.?|noon)?(?![\d/])/i;
  if (text && TIME.test(text)) {
    // each time belongs to the days written before it (or after it, when the text starts with a time)
    const parts = text.split(/(\d{1,2}(?:\s*[:.]\s*\d{2}|\d{2})?(?!\d)\s*(?:[ap]\.?m\.?|noon)?(?:\s*(?:-|–|to)\s*\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:[ap]\.?m\.?)?)?)/i).filter((x) => x.trim());
    let ds = [], wait = "";
    parts.forEach((x) => {
      if (/^\s*\d/.test(x)) {
        const one = x.replace(/\s*(?:-|–|to)\s*\d.*$/i, "") + (/[ap]\.?m/i.test(x.replace(/\s*(?:-|–|to)\s*\d.*$/i, "")) ? "" : (x.match(/[ap]\.?m\.?/i) || [""])[0]); // "5:00 - 5:30 PM"
        if (ds.length) {
          put(ds, one);
          ds = [];
        } else if (out.length || !llqaImpDays(text).length) put(llqaImpDays(days), one);
        else wait = one;
      } else {
        const d = llqaImpDays(x);
        if (wait && d.length) {
          put(d, wait);
          wait = "";
        } else if (d.length) ds = [...new Set([...ds, ...d])];
      }
    });
    if (wait) put(llqaImpDays(days), wait);
    if (ds.length && !out.length && !err) err = "no time for " + ds.join(", ");
  } else {
    const ds = llqaImpDays(days || text), t = llqaClean(time);
    if (t && ds.length) {
      const many = t.split(/[,/&]|\band\b/).map((x) => x.trim()).filter((x) => /\d/.test(x));
      if (many.length === ds.length && many.length > 1) ds.forEach((d, i) => put([d], many[i]));
      else put(ds, t.replace(/\s*(?:-|–|to)\s*\d.*$/i, "") + (/[ap]\.?m/i.test(t.replace(/\s*(?:-|–|to)\s*\d.*$/i, "")) ? "" : (t.match(/[ap]\.?m\.?/i) || [""])[0]));
    } else if (t || ds.length || text) err = t ? "“" + t + "”: on which days?" : ds.length ? "no time for " + ds.join(", ") : "“" + text.slice(0, 40) + "” isn't understood";
  }
  const seen = new Set();
  return { rows: out.filter((r) => !seen.has(r.day + r.time) && seen.add(r.day + r.time)), err };
};
// a class written in Pakistan's time → the family's own day and time
const llqaImpFromPkt = (r, tz) => {
  let d = todayPK();
  while (llqaWeekday(d) !== r.day) d = llqaAddDays(d, 1);
  const ms = Date.parse(d + "T00:00:00Z") + (r.h * 60 + r.mi - 300) * 60000 + LLQABooking.offsetAt(tz, new Date(Date.parse(d + "T00:00:00Z") + (r.h * 60 + r.mi - 300) * 60000)) * 60000;
  const t = new Date(ms), h = t.getUTCHours(), mi = t.getUTCMinutes();
  return { day: LLQABooking.DAYS[(t.getUTCDay() + 6) % 7], time: String(h % 12 || 12).padStart(2, "0") + String(mi).padStart(2, "0") + " " + (h >= 12 ? "PM" : "AM") };
};
const llqaImpMoney = (v) => {
  const s = llqaClean(v);
  const n = s.replace(/,(?=\d{3}\b)/g, "").match(/\d+(\.\d+)?/);
  const cur = (s.match(/\b(USD|CAD|GBP|EUR|AED|AUD|SAR|PKR|RS)\b/i) || [])[1];
  return { n: n ? Number(n[0]) : null, cur: cur ? (/^rs$/i.test(cur) ? "PKR" : cur.toUpperCase()) : /£/.test(s) ? "GBP" : /€/.test(s) ? "EUR" : /c\$/i.test(s) ? "CAD" : /a\$/i.test(s) ? "AUD" : /\$/.test(s) ? "USD" : "" };
};
const llqaImpGender = (v) => (/^(m|male|boy|man)$/i.test(llqaClean(v)) ? "Male" : /^(f|female|girl|woman|lady)$/i.test(llqaClean(v)) ? "Female" : "");
const llqaImpSubjects = (v) => {
  const known = typeof ALL_SUBJECTS !== "undefined" ? ALL_SUBJECTS : [];
  const as = { maths: "Math", mathematics: "Math", computer: "Coding", "computer science": "Coding", programming: "Coding", eng: "English", bio: "Biology", chem: "Chemistry", phy: "Physics" };
  return [...new Set(llqaClean(v).split(/[,/&;+]|\band\b/i).map((x) => x.trim()).filter(Boolean).map((x) => as[x.toLowerCase()] || known.find((k) => k.toLowerCase() === x.toLowerCase()) || x))];
};
const LLQA_IMP_COURSES = ["Quran", "EN-Quaida", "Quran with Tajweed", "Quran-Memo", "Saudi Quran", "Quran+Memo+Islamic Ed", "Eng/Noorani Quaida", "Subject"];
const llqaImpCourse = (v) => {
  const s = llqaClean(v), k = s.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  if (!s) return "";
  return (
    LLQA_IMP_COURSES.find((x) => x.toLowerCase() === s.toLowerCase()) ||
    (/tajw/.test(k) ? "Quran with Tajweed" : /memo|hifz|hifdh/.test(k) && /islam/.test(k) ? "Quran+Memo+Islamic Ed" : /memo|hifz|hifdh/.test(k) ? "Quran-Memo" : /saudi/.test(k) ? "Saudi Quran" : /noor|norani/.test(k) ? "Eng/Noorani Quaida" : /qa+[iy]?da|quaida|kaida/.test(k) ? "EN-Quaida" : /^(quran|nazra|nazira|quran reading|recitation)$/.test(k) ? "Quran" : /^(subject|school subjects?|academics?|tuition)$/.test(k) ? "Subject" : s)
  );
};

/* ---------- one row → a record, or why not ---------- */
const llqaImpTeacher = (v, st, o) => {
  const notes = [], f = { status: "active", languages: "Urdu, English" };
  f.name = llqaClean(v.name);
  if (!f.name) return { bad: "No name" };
  const same = st.teachers.find((t) => t && llqaNameKey(t.name) === llqaNameKey(f.name));
  if (same) return { have: st.add.includes(same) ? "Twice in this file: only the first one is added" : "Already in the CRM" };
  f.gender = llqaImpGender(v.gender);
  if (!f.gender) return { bad: v.gender ? "Gender “" + llqaClean(v.gender) + "”: write Male or Female" : "Gender is missing (Male or Female)" };
  const loc = llqaClean(v.location);
  f.location = /wfh|home|online|remote/i.test(loc) ? "WFH" : "IBA";
  if (!loc) notes.push("location IBA");
  const subs = llqaImpSubjects(v.subjects), dep = llqaClean(v.dept);
  f.department = /both|quran.*subj|subj.*quran/i.test(dep) ? "Both" : /subj|academ|school/i.test(dep) ? "Subject" : /quran/i.test(dep) ? (subs.length ? "Both" : "Quran") : subs.length && !subs.every((x) => /quran/i.test(x)) ? "Subject" : "Quran";
  f.subjects = f.department === "Quran" ? [] : subs.filter((x) => !/quran/i.test(x));
  const lead = /^(all|none|n\/?a|[-—]+)$/i.test(llqaClean(v.lead)) ? "" : llqaClean(v.lead);
  let L = lead && st.leads.find((x) => llqaNameKey(x.name) === llqaNameKey(lead)), newLead = null;
  if (lead && !L && o.leads && !llqaLeadNameBad(lead, st.leads)) {
    L = newLead = { id: llqaNewNum(), name: lead, email: "", phone: "", group: (f.gender === "Female" ? "Female " : "Male ") + f.location, createdAt: todayPK() };
    notes.push("new team lead " + lead);
  }
  f.teamLead = L ? L.name : "ALL";
  if (lead && !L) notes.push("team lead “" + lead + "” isn't in Settings: ALL");
  const sta = llqaClean(v.status);
  f.status = /resign|left|quit|gone|inactive/i.test(sta) ? "resigned" : /terminat|fired/i.test(sta) ? "terminated" : /new|probation|trial/i.test(sta) ? "new" : "active";
  const join = llqaImpDate(v.join, o.dmy);
  if (join === null) return { bad: "Join date “" + llqaClean(v.join) + "” isn't a date" };
  f.joinDate = join || todayPK();
  if (!join) notes.push("joined today (no date)");
  if (llqaTeacherGone(f)) f.leftOn = todayPK() < f.joinDate ? f.joinDate : todayPK();
  const sal = llqaImpMoney(v.salary), rate = llqaImpMoney(v.rate), rS = llqaImpMoney(v.rateS), cls = /class|session|per/i.test(llqaClean(v.paytype)) && !/month/i.test(llqaClean(v.paytype));
  f.payType = cls || (rate.n != null && sal.n == null) ? "class" : "month";
  f.classRate = f.payType === "class" ? String(rate.n != null ? rate.n : sal.n != null ? sal.n : "") : "";
  f.classRateS = f.payType === "class" && rS.n != null ? String(rS.n) : "";
  f.salary = f.payType === "month" ? (sal.n != null ? String(sal.n) : "0") : "";
  if (f.payType === "month" && sal.n == null) notes.push("no salary: 0 for now");
  const tel = (x) => {
    const raw = llqaClean(x), d = llqaPhone(raw.replace(/^(3\d{9})$/, "0$1"), "Pakistan");
    return raw ? (d ? "+" + d : raw) : "";
  };
  f.phone = tel(v.phone);
  if (!f.phone) return { bad: "Phone is missing" };
  f.emergencyContact = tel(v.emergency) || f.phone;
  if (!llqaClean(v.emergency)) notes.push("emergency contact = their own number");
  f.email = llqaClean(v.email);
  // v96: "Weekend Night" is a shift of its own, not Weekend and Night
  const shT = llqaClean(v.shifts).replace(/week\s*end[\s-]*(evening|eve)\b/gi, "#WE#").replace(/week\s*end[\s-]*night/gi, "#WN#");
  const sh = LLQA_SHIFTS.filter((s) => (s === "Weekend Evening" ? /#WE#/ : s === "Weekend Night" ? /#WN#/ : new RegExp(s.replace("Weekend", "week\\s*end"), "i")).test(shT));
  f.shift = (sh.length ? sh : ["Night"]).join(", ");
  if (!sh.length) notes.push("shift Night");
  f.code = llqaClean(v.code);
  if (!f.code) {
    f.code = String(st.nextCode());
    notes.push("code " + f.code);
  }
  Object.assign(f, { bank: llqaClean(v.bank), accountNo: llqaClean(v.account), zoom: llqaClean(v.zoom), cnic: llqaClean(v.cnic), dob: llqaImpDate(v.dob, o.dmy) || "", qualification: llqaClean(v.qualification), specialization: llqaClean(v.specialization), address: llqaClean(v.address), notes: llqaClean(v.notes) });
  if (llqaClean(v.languages)) f.languages = llqaClean(v.languages);
  const chk = llqaTeacherCheck(f, st.teachers);
  if (chk.err) return { bad: chk.err };
  const twice = llqaTeacherSame(chk.rec, st.teachers); // v98
  if (twice) notes.push("the same " + twice.what + " as " + twice.t.name + ": if it is one person, keep one record");
  const t = llqaTeacherMake(chk.rec, f);
  t.id = llqaNewNum();
  while (st.ids.has(String(t.id))) t.id = Number(t.id) + 1;
  t.sno = llqaNextSno(st.teachers);
  st.ids.add(String(t.id));
  st.teachers.push(t);
  st.add.push(t);
  if (newLead) {
    st.leads = [...st.leads, newLead];
    st.newLeads.push(newLead);
  }
  return { rec: t, notes, text: [t.code, t.gender, t.location, t.department + (t.subjects.length ? " (" + t.subjects.join(", ") + ")" : ""), t.shift, t.payType === "class" ? llqaRs(t.classRate) + " a class" : llqaRs(t.salary), t.phone].join(" · ") };
};
const llqaImpStudent = (v, st, o) => {
  const B = LLQABooking, notes = [];
  const f = { name: llqaClean(v.name), parent: llqaClean(v.parent), family: llqaClean(v.family), email: llqaClean(v.email), code: llqaClean(v.code), referredBy: llqaClean(v.ref), notes: llqaClean(v.notes), gender: llqaImpGender(v.gender), age: (llqaClean(v.age).match(/\d+/) || [""])[0] };
  if (!f.name) return { bad: "No name" };
  if (/quit|left|inactive|stopp|closed|drop/i.test(llqaClean(v.status))) return { have: "Has left (status “" + llqaClean(v.status) + "”): not added" };
  f.country = llqaCountryOf(v.country) || o.country || "USA";
  f.state = llqaStateOf(f.country, llqaImpAbbr(f.country, v.state));
  if (!llqaClean(v.country) && f.state) {
    const c = ["USA", "Canada", "UK", "UAE", "Australia"].find((k) => (COUNTRY_STATES[k] || []).some((x) => x.toLowerCase() === f.state.toLowerCase()));
    if (c) f.country = c;
  }
  if (!llqaClean(v.country)) notes.push("country " + f.country);
  if (!f.parent) {
    f.parent = f.family || f.name;
    notes.push("no parent name: “" + f.parent + "”");
  }
  const raw = llqaClean(v.phone);
  f.phone = raw && !/^\+|^00/.test(raw) && llqaPhone(raw, f.country) ? "+" + llqaPhone(raw, f.country) : raw;
  const hint = f.phone && llqaPhoneHint(f.phone, f.country);
  if (hint && !hint.ok) notes.push(hint.text.replace(/^⚠ /, "phone: "));
  if (!f.phone) notes.push("no phone");
  const subs = llqaImpSubjects(v.subjects);
  f.course = llqaImpCourse(v.course) || (subs.length ? "Subject" : "Quran");
  const known = typeof ALL_SUBJECTS !== "undefined" ? ALL_SUBJECTS : [];
  if (!LLQA_IMP_COURSES.includes(f.course)) {
    const s2 = llqaImpSubjects(f.course);
    if (s2.length && s2.every((x) => known.includes(x))) {
      f.course = "Subject";
      subs.push(...s2);
    }
  }
  if (!llqaClean(v.course) && !subs.length) notes.push("course Quran");
  f.specificSubject = f.course === "Subject" ? [...new Set(subs)] : [];
  const fee = llqaImpMoney(v.fee), cur = llqaClean(v.currency).toUpperCase().replace(/^RS\.?$/, "PKR");
  f.fee_amount = fee.n != null ? String(fee.n) : "";
  f.currency = LLQA_FEE_CURRENCIES.includes(cur) ? cur : fee.cur || LLQA_COUNTRY_CUR[f.country] || "USD";
  const trial = /trial|demo/i.test(llqaClean(v.feeStatus) + " " + llqaClean(v.status) + " " + llqaClean(v.type));
  f.fee = trial ? "trial" : /overdue|unpaid|pending|due/i.test(llqaClean(v.feeStatus)) ? "overdue" : "paid";
  f.classType = trial ? "Trial" : ["Regular", "Premium", "Saudi", "Group"].find((x) => x.toLowerCase() === llqaClean(v.type).toLowerCase()) || "Regular";
  const dor = llqaImpDate(v.dor, o.dmy);
  if (dor === null) return { bad: "Registration date “" + llqaClean(v.dor) + "” isn't a date" };
  f.dor = dor || todayPK();
  const r = llqaStudentRec(f);
  const bad = llqaStudentBad(r);
  if (bad) return { bad };
  const twin = llqaStudentTwin(r, st.students);
  if (twin.same) return { have: st.add.includes(twin.same) ? "Twice in this file (" + llqaCourseOf(twin.same) + "): only the first one is added" : "Already in the CRM (" + llqaCourseOf(twin.same) + ")" };
  // the classes
  const cl = llqaImpClasses(v.classes, v.days, v.time);
  const tz = B.timezoneFor(r.country, r.state);
  let why = cl.err, rows = [];
  if (!why && cl.rows.length && !tz) why = r.country === "Other" ? "the city isn't known, so the class times can't be worked out" : "the state is missing, so the class times can't be worked out";
  const isQ = r.course !== "Subject", fit = (t) => llqaTeacherMisfit(t, r.course, r.specificSubject);
  if (!why && cl.rows.length) {
    rows = cl.rows.map((x) => (o.pkt ? llqaImpFromPkt(x, tz) : { day: x.day, time: x.time }));
    const want = llqaClean(v.teacher);
    let T = null;
    if (want && !/^(unassigned|none|-|—|tbd)$/i.test(want)) {
      const k = llqaNameKey(want).replace(/^(sir|miss|mrs?|ms|ustad|ustadha|qari|qaria|hafiz|hafiza|teacher)\.?\s+/, "");
      const live = st.teachers.filter((t) => t && B.isActive(t));
      const near = live.filter((t) => llqaNameKey(t.name).includes(k) || llqaNameKey(t.code) === llqaNameKey(want));
      T = live.find((t) => llqaNameKey(t.name) === llqaNameKey(want)) || (near.length === 1 ? near[0] : null);
      if (!T) why = near.length > 1 ? "teacher “" + want + "” fits " + near.length + " teachers (" + llqaFew(near.map((t) => t.name), 3) + ")" : "no active teacher “" + want + "” in the CRM";
      else if (llqaNameKey(T.name) !== llqaNameKey(want)) notes.push("teacher " + T.name);
    } else if (o.auto) {
      const items = rows.map((x) => B.toPkt(x.day, x.time, tz)).filter(Boolean);
      const best = B.rankTeachers(st.teachers, items, { filter: (t) => !fit(t) })[0];
      if (best) {
        T = best.t;
        notes.push("teacher chosen: " + T.name);
      } else why = "no teacher is free at all these times";
    } else why = "no teacher is written";
    if (T) rows = rows.map((x) => ({ ...x, teacher: T.name }));
  }
  let pl = { items: [], tz: tz || "", problems: [] };
  if (!why && rows.length) {
    pl = B.plan({ rows, country: r.country, state: r.state, teachers: st.teachers, isQuran: isQ, master: isQ ? rows[0].teacher : "", child: r, fit });
    if (pl.problems.length) {
      why = pl.problems[0].replace(/\.$/, "") + (pl.problems.length > 1 ? " (and " + (pl.problems.length - 1) + " more)" : "");
      pl = { items: [], tz: tz || "", problems: [] };
    }
  }
  if (why && !o.loose) return { bad: "Classes: " + why };
  if (why) {
    r.notes = [r.notes, "Classes wanted: " + [llqaClean(v.classes), llqaClean(v.days), llqaClean(v.time), llqaClean(v.teacher) && "with " + llqaClean(v.teacher)].filter(Boolean).join(" ")].filter(Boolean).join(" | ");
    notes.push("added without classes (" + why + ")");
  } else if (!rows.length) notes.push("no classes yet");
  r.schedule = pl.items.length ? rows : [];
  const kin0 = twin.both ? { sib: twin.both } : llqaKinOf(r, [st.students, st.master]);
  const kin = kin0.ask ? {} : kin0; // a family group of the same name, another parent and phone: another family
  if (kin.sib && !twin.both) notes.push("family of " + kin.sib.name);
  const stu = llqaStudentMake(r, pl, { list: st.students, master: st.master, teachers: st.teachers, twin, kin });
  if (o.old) stu.existing = true; // with the academy before the CRM: no welcome, fees from the next due day
  const due = llqaClean(v.dueDay), dd = /^\d{1,2}(st|nd|rd|th)?$/i.test(due) ? parseInt(due, 10) : Number(String(llqaImpDate(due, o.dmy) || "").slice(8, 10));
  if (dd >= 1 && dd <= 31) stu.billDay = Math.min(28, dd);
  if (pl.items.length) {
    const res = B.book(st.teachers, pl.items, { ...stu, sub: isQ ? "" : llqaSubjects(stu) || "Subject" });
    if (!res.ok) return { bad: "Classes: " + res.problems[0] };
    st.teachers = res.teachers;
    st.booked = true;
  }
  st.students.push(stu);
  st.add.push(stu);
  return { rec: stu, notes, text: [stu.parent, [stu.country, stu.state].filter(Boolean).join(" "), llqaCourseOf(stu), pl.items.length ? pl.items.map((x) => x.day + " " + B.timeLabel(x.time)).join(", ") + " with " + stu.teacher : "", stu.fee === "trial" ? "trial" : stu.fee_amount ? stu.fee_amount + " " + stu.currency : ""].filter(Boolean).join(" · ") };
};
// every row tried on a copy of the CRM's lists, in order (two rows never get one time) → {rows, add, teachers}
const llqaImpPlan = (kind, rows, at, map, o) => {
  const ctx = LLQAApp.ctx || {};
  const T = (ctx.teachers || []).filter(Boolean);
  let code = T.reduce((m, t) => Math.max(m, /^\d{1,6}$/.test(String(t.code || "")) ? Number(t.code) : 0), 1000);
  const st = {
    teachers: [...T], students: [...(ctx.students || [])], master: ctx.salesMasterData || [], leads: ctx.teamLeads || [], newLeads: [], add: [], ids: new Set(T.map((t) => String(t.id))),
    nextCode: () => {
      do code++;
      while (st.teachers.some((t) => String(t.code) === String(code)));
      return code;
    },
  };
  const out = [];
  rows.forEach((row, i) => {
    if (i <= at || !row.some((x) => llqaClean(x))) return;
    const v = {};
    Object.entries(map).forEach(([k, col]) => (v[k] = row[col] == null ? "" : String(row[col])));
    let r;
    try {
      r = kind === "teachers" ? llqaImpTeacher(v, st, o) : llqaImpStudent(v, st, o);
    } catch (e) {
      r = { bad: "This row can't be read (" + String((e && e.message) || e).slice(0, 80) + ")" };
    }
    out.push({ i, name: llqaClean(v.name) || "—", row, ...r });
  });
  return { rows: out, add: st.add, teachers: st.teachers, booked: !!st.booked, leads: st.newLeads };
};

/* ---------- the window ---------- */
// the Super Admin, and a role given "Manage Teachers" / "Manage Students" (a team lead adds one by one)
const llqaCanImport = (kind) => llqaUserCan((LLQAApp.ctx || {}).user, kind === "teachers" ? "Manage Teachers" : "Manage Students");
const LLQA_IMP_SAMPLE = {
  students: [
    ["Student name", "Parent", "Phone / WhatsApp", "Email", "Age", "Gender", "Country", "State", "Course", "Subjects", "Class times", "Teacher", "Monthly fee", "Currency", "Fee status", "Registered on", "Family group", "Referred by", "Notes"],
    ["Ahmed Khan", "Imran Khan", "+1 555 010 1234", "parent@email.com", "9", "Male", "USA", "Texas", "Quran", "", "Mon 5:00 PM, Wed 5:00 PM", "Hafiz Usman", "60", "USD", "paid", "2026-09-01", "", "", ""],
    ["Sara Ali", "Mrs Ali", "+44 7700 900123", "", "11", "Female", "UK", "London", "Subject", "Math, English", "Tue 6:00 PM, Thu 6:00 PM", "", "45", "GBP", "trial", "2026-12-20", "", "Imran Khan", ""],
  ],
  teachers: [
    ["Name", "Code", "Gender", "Location", "Department", "Subjects", "Team lead", "Status", "Join date", "Pay type", "Salary", "Rate per class", "Phone", "Emergency contact", "Email", "Shifts", "Bank", "Account / IBAN", "Zoom link", "CNIC"],
    ["Hafiz Usman", "101", "Male", "IBA", "Quran", "", "", "active", "2025-03-01", "Monthly salary", "45000", "", "+92 300 1234567", "+92 300 7654321", "", "Evening, Night", "Faysal Bank", "", "", ""],
    ["Ayesha Noor", "102", "Female", "WFH", "Both", "Math, English", "", "new", "2026-12-01", "Per class", "", "350", "+92 301 1234567", "+92 301 7654321", "", "Night", "", "", "", ""],
  ],
};
const LLQAImportWin = ({ kind, onClose }) => {
  const ctx = LLQAApp.ctx || {};
  const kinds = ["teachers", "students"].filter(llqaCanImport);
  const [k, setK] = useState(kinds.includes(kind) ? kind : kinds[0] || "students");
  const [src, setSrc] = useState(null); // {name, sheets, sheet}
  const [paste, setPaste] = useState("");
  const [err, setErr] = useState("");
  const [map, setMap] = useState(null);
  const [o, setO] = useState({ dmy: true, pkt: false, auto: true, loose: true, leads: true, old: true });
  const [show, setShow] = useState("all");
  const [done, setDone] = useState(null);
  const file = React.useRef(null);
  const rows = src ? src.sheets[src.sheet].rows : null;
  const head = useMemo(() => (rows ? llqaImpHeads(rows, k) : null), [rows, k]);
  const m = map || (head && head.map) || null;
  const plan = useMemo(() => (rows && head && m && !done ? llqaImpPlan(k, rows, head.at, m, o) : null), [rows, head, m, k, o, done, ctx.teachers, ctx.students, ctx.teamLeads]);
  const take = (sheets, name) => {
    const list = (sheets || []).filter((s) => s.rows.some((r) => r.some((x) => llqaClean(x))));
    if (!list.length) return setErr(llqaBad("Nothing is written in this " + (name ? "file" : "text") + ".", name ? [] : ["Cells copied from a sheet"])); // v103
    // the sheet whose headings fit best; and teachers or students, whichever its headings say
    const score = (s, kd) => {
      const h = llqaImpHeads(s.rows, kd);
      return h ? h.n + (LLQA_IMP_NEED[kd].every((x) => h.map[x] != null) ? 5 : 0) : 0;
    };
    let at = 0;
    list.forEach((s, i) => score(s, k) > score(list[at], k) && (at = i));
    setErr("");
    setMap(null);
    setShow("all");
    setDone(null);
    setSrc({ name, sheets: list, sheet: at });
  };
  const open = async (f) => {
    setErr("");
    const r = await llqaSheetFile(f);
    if (r.error) return setErr(r.error);
    take(r.sheets, f.name);
  };
  const st = plan ? { ok: plan.rows.filter((r) => r.rec), bad: plan.rows.filter((r) => r.bad), have: plan.rows.filter((r) => r.have) } : null;
  const F = LLQA_IMP_FIELDS[k], what = k === "teachers" ? "teacher" : "student";
  const save = () => {
    const p = llqaImpPlan(k, rows, head.at, m, o); // once more on the lists as they are now
    if (!p.add.length) return setErr("Nothing is ready to add.");
    if (k === "teachers") {
      if (p.leads.length && typeof ctx.setTeamLeads === "function") ctx.setTeamLeads((prev) => [...(prev || []), ...p.leads]);
      ctx.setTeachers((prev) => [...(prev || []), ...p.add]);
    } else {
      ctx.setStudents((prev) => [...(prev || []), ...p.add]);
      if (p.booked) ctx.setTeachers(p.teachers);
    }
    setDone({ kind: k, ids: p.add.map((x) => String(x.id)), n: p.add.length, leads: p.leads.map((x) => String(x.id)), left: p.rows.filter((r) => !r.rec), heads: head.heads });
  };
  const undo = () => {
    if (!confirm("Take back the " + done.n + " " + (done.kind === "teachers" ? "teacher" : "student") + (done.n === 1 ? "" : "s") + " just added?")) return;
    const ids = new Set(done.ids);
    if (done.kind === "teachers") {
      ctx.setTeachers((prev) => (prev || []).filter((t) => !t || !ids.has(String(t.id))));
      if (done.leads.length) ctx.setTeamLeads((prev) => (prev || []).filter((x) => !x || !done.leads.includes(String(x.id))));
    } else {
      const mine = (ctx.students || []).filter((s) => s && ids.has(String(s.id)));
      const cells = mine.flatMap((s) => LLQABooking.studentCells(ctx.teachers || [], s));
      if (cells.length) ctx.setTeachers((prev) => LLQABooking.release(prev || [], cells));
      ctx.setStudents((prev) => (prev || []).filter((s) => !s || !ids.has(String(s.id))));
      if (typeof ctx.setSalesMasterData === "function") ctx.setSalesMasterData((prev) => (prev || []).filter((s) => !s || !ids.has(String(s.id))));
      if (typeof ctx.setSalesReferrals === "function") ctx.setSalesReferrals((prev) => (prev || []).filter((r) => !r || !ids.has(String(r.studentId))));
    }
    setDone(null);
    setSrc(null);
    setMap(null);
    setPaste("");
  };
  const csvLeft = () => llqaCsv("LLQA-not-added-" + k + "-" + todayPK() + ".csv", [["Why not", ...done.heads], ...done.left.map((r) => [r.bad || r.have || "", ...r.row])]);
  const box = (key, label, hint) =>
    React.createElement(
      "label",
      { key, style: { display: "flex", gap: 7, alignItems: "flex-start", fontSize: 12, color: c.text, cursor: "pointer" } },
      React.createElement("input", { type: "checkbox", checked: !!o[key], onChange: (e) => setO({ ...o, [key]: e.target.checked }) }),
      React.createElement("span", null, label, hint ? React.createElement("span", { style: { display: "block", color: c.textSec, fontSize: 11 } }, hint) : null),
    );
  const chip = (id, text, n, col) => llqaMini(text + " (" + n + ")", () => setShow(id), { key: id, tone: col, solid: show === id });
  let body;
  if (done) {
    body = React.createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 10, color: c.text, fontSize: 13 } },
      React.createElement("div", { role: "status", style: { fontSize: 15, fontWeight: 700, color: c.success } }, "✓ " + done.n + " " + (done.kind === "teachers" ? "teacher" : "student") + (done.n === 1 ? "" : "s") + (done.leads.length ? " and " + done.leads.length + " team lead" + (done.leads.length === 1 ? "" : "s") : "") + " added."),
      React.createElement("div", { style: { color: c.textSec, fontSize: 12, lineHeight: 1.6 } }, done.kind === "teachers" ? "Each one gets a sign-in with a PIN by itself in the next minutes (Settings → Users & Team). Next: the students." : "Their classes are in the Timetable. Each family gets a Parent ID and a sign-in with a PIN by itself; Google allows about 100 new sign-ins an hour, so many families take a while."),
      done.left.length
        ? React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, React.createElement("span", null, done.left.length + " row" + (done.left.length === 1 ? " was" : "s were") + " not added."), llqaMini("⬇ Download them with the reason", csvLeft, { key: "dl", big: true }))
        : null,
    );
  } else if (!rows) {
    body = React.createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 12 } },
      React.createElement("div", { style: { display: "flex", gap: 8 } }, kinds.map((x) => llqaMini(x === "teachers" ? "Teachers" : "Students", () => (setK(x), setMap(null)), { key: x, big: true, tone: "accent", solid: k === x }))),
      k === "students" && !(ctx.teachers || []).length ? llqaV77Box("Add the teachers first: the students' classes are booked with them.", c.warn) : null,
      React.createElement(
        "div",
        { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
        llqaMini("Choose an Excel or CSV file", () => file.current && file.current.click(), { key: "f", big: true, solid: true, tone: "accent" }),
        llqaMini("⬇ An example to fill in", () => llqaCsv("LLQA-" + k + "-example.csv", LLQA_IMP_SAMPLE[k]), { key: "ex", big: true, title: "Opens in Excel and Google Sheets" }),
        React.createElement("input", { ref: file, type: "file", accept: ".xlsx,.xlsm,.csv,.tsv,.txt,.xls", "aria-label": "Excel or CSV file", style: { display: "none" }, onChange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) open(f); } }),
      ),
      React.createElement("div", { style: { color: c.textSec, fontSize: 12 } }, "Or copy the cells in Google Sheets or Excel (with the row of headings) and paste them here:"),
      React.createElement("textarea", { value: paste, "aria-label": "Cells copied from a sheet", rows: 6, onChange: (e) => setPaste(e.target.value), style: { ...llqaTextStyle, whiteSpace: "pre", fontFamily: "monospace", fontSize: 11 } }),
      React.createElement("div", { style: { color: c.textMuted, fontSize: 11, lineHeight: 1.5 } }, "Your own headings are fine (“WhatsApp No”, “Father name”, “Class timing” …). Nothing is saved until you have seen every row."),
    );
  } else {
    const list = !st ? [] : show === "ok" ? st.ok : show === "bad" ? st.bad : show === "have" ? st.have : plan.rows;
    body = React.createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 12 } },
      src.sheets.length > 1 ? React.createElement(Inp, { label: "Sheet", value: String(src.sheet), onChange: (v) => (setSrc({ ...src, sheet: Number(v) }), setMap(null)), options: src.sheets.map((s, i) => ({ value: String(i), label: s.name + " (" + s.rows.length + " rows)" })) }) : null,
      !head
        ? llqaV77Box("No row of headings was found. The first row should name the columns, for example “" + LLQA_IMP_SAMPLE[k][0].slice(0, 4).join("”, “") + "”.", c.danger)
        : React.createElement(
            "details",
            { open: LLQA_IMP_NEED[k].some((x) => m[x] == null) },
            React.createElement("summary", { style: { cursor: "pointer", fontSize: 12, fontWeight: 700, color: c.text } }, Object.keys(m).length + " columns understood" + (LLQA_IMP_NEED[k].some((x) => m[x] == null) ? " — choose the missing ones" : " — change them here")),
            React.createElement(
              "div",
              { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "0 10px", marginTop: 8 } },
              F.map(([f, name]) =>
                React.createElement(Inp, { key: f, label: name + (LLQA_IMP_NEED[k].includes(f) ? " *" : ""), value: m[f] == null ? "" : String(m[f]), onChange: (v) => { const n = { ...m }; if (v === "") delete n[f]; else n[f] = Number(v); setMap(n); }, options: [{ value: "", label: "— not in the file —" }, ...head.heads.map((h, i) => ({ value: String(i), label: h || "Column " + (i + 1) }))] }),
              ),
            ),
          ),
      head
        ? React.createElement(
            "div",
            { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8, padding: "10px 12px", background: c.bgDeep, borderRadius: 8 } },
            k === "students" ? box("old", "These families are already with the academy", "They get the Parent Portal intro, not a welcome, and their fees count from the next due day.") : null,
            k === "students" ? box("pkt", "The class times are Pakistan time", "Off: they are the family's own time.") : null,
            k === "students" ? box("auto", "Choose a free teacher where none is written") : null,
            k === "students" ? box("loose", "Add a student without classes when the classes can't be booked", "The wanted times are kept in the notes.") : null,
            k === "teachers" ? box("leads", "Add the team leads who aren't in the CRM yet") : null,
            box("dmy", "Dates are written day / month / year", "01/02/2026 is 1 February."),
          )
        : null,
      st
        ? React.createElement(
            "div",
            { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
            chip("all", "All", plan.rows.length, "accent"), chip("ok", "✓ Ready", st.ok.length, "success"), chip("bad", "✖ Not yet", st.bad.length, "danger"), st.have.length ? chip("have", "Left out", st.have.length, "warn") : null,
          )
        : null,
      st
        ? React.createElement(
            "div",
            { style: { maxHeight: "max(180px, calc(90vh - 450px))", overflowY: "auto", border: "1px solid " + c.border, borderRadius: 8 } },
            list.slice(0, 300).map((r) =>
              React.createElement(
                "div",
                { key: r.i, "data-imp": r.rec ? "ok" : r.bad ? "bad" : "have", style: { display: "grid", gridTemplateColumns: "44px 1fr", gap: 8, padding: "7px 10px", borderBottom: "1px solid " + llqaAlpha(c.border, "66"), fontSize: 12 } },
                React.createElement("span", { style: { color: c.textMuted } }, "Row " + (r.i + 1)),
                React.createElement(
                  "div",
                  { style: { minWidth: 0 } },
                  React.createElement("b", { style: { color: c.text } }, r.name),
                  r.text ? React.createElement("span", { style: { color: c.textSec } }, " · " + r.text) : null,
                  r.bad ? React.createElement("div", { style: { color: c.danger, fontWeight: 600 } }, "✖ " + r.bad) : r.have ? React.createElement("div", { style: { color: c.warn } }, r.have) : r.notes && r.notes.length ? React.createElement("div", { style: { color: c.textSec, fontSize: 11 } }, "ℹ " + r.notes.join(" · ")) : null,
                ),
              ),
            ),
            list.length > 300 ? React.createElement("div", { style: { padding: 10, fontSize: 11, color: c.textSec } }, "… and " + (list.length - 300) + " more rows (all of them are checked and added).") : null,
            !list.length ? React.createElement("div", { style: { padding: 14, fontSize: 12, color: c.textSec } }, "No row here.") : null,
          )
        : null,
    );
  }
  if (!kinds.length) return llqaShell("Import", "", React.createElement("div", { style: { color: c.text, fontSize: 13 } }, "Only the Super Admin, or a role given “Manage Teachers” or “Manage Students”, brings in a list."), [llqaMini("Close", onClose, { key: "c", big: true })], { onClose, width: 460 });
  return llqaShell(
    "Import " + (done ? done.kind : k),
    src && !done ? src.name || "Pasted cells" : "From Excel, CSV or Google Sheets. The file is read on this computer; nothing is sent anywhere else.",
    React.createElement("div", null, body, err ? React.createElement("div", { role: "alert", style: { color: c.danger, fontSize: 12, marginTop: 10 } }, "⚠ " + err) : null),
    done
      ? [llqaMini("Take it back", undo, { key: "u", big: true, tone: "danger" }), done.kind === "teachers" && kinds.includes("students") ? llqaMini("Now the students", () => (setK("students"), setDone(null), setSrc(null), setMap(null), setPaste("")), { key: "n", big: true }) : null, llqaMini("Close", onClose, { key: "c", big: true, solid: true, tone: "accent" })]
      : rows
        ? [llqaMini("Back", () => (setSrc(null), setMap(null), setErr("")), { key: "b", big: true }), llqaMini(st && st.ok.length ? "Add " + st.ok.length + " " + what + (st.ok.length === 1 ? "" : "s") : "Nothing is ready", save, { key: "go", big: true, solid: true, tone: "success", disabled: !st || !st.ok.length })]
        : [llqaMini("Cancel", onClose, { key: "x", big: true }), llqaMini("Read the cells", () => take([{ name: "", rows: llqaCsvRows(paste) }], ""), { key: "p", big: true, solid: true, tone: "accent", disabled: !paste.trim() })],
    { onClose, width: 860 },
  );
};
Object.assign(LLQA_MODALS3, { importPeople: LLQAImportWin });
LLQA_OFFICE_WINS.add("importPeople");
LLQA_OFFICE_WINS.add("offClasses");
