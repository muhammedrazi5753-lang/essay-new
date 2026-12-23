/**
 * SSF Da'wa Sector • Markaz Malik Deenar Parappalli
 * Admin Portal — Supabase Auth + Live Submissions + Compiled Scores + CSV Export
 * (Falls back to localStorage Demo Mode when config.js has empty Supabase keys.)
 */

(function () {
  "use strict";

  const CFG = window.COMPETITION_CONFIG || COMPETITION_CONFIG;
  const STORAGE_ENTRIES_KEY = "essay_comp_ssf_entries_v1";
  const STORAGE_AUTH_KEY = "essay_comp_ssf_admin_auth";

  const STATUS_LABELS = {
    pending: "പുതിയവ",
    reviewed: "പരിശോധിച്ചു",
    shortlisted: "ഷോർട്ട്‌ലിസ്റ്റ്",
    rejected: "അയോഗ്യം"
  };

  let allEntries = [];
  let statusFilter = "all";
  let activeRefId = null;

  function useSupabase() {
    return Boolean(window.SSB && window.SSB.isConfigured());
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function getScoreTotal(entry) {
    if (entry.avgScore !== undefined && entry.avgScore !== null) return Number(entry.avgScore);
    const s = entry.scores || {};
    return CFG.criteria.reduce((sum, _, idx) => sum + (Number(s[idx]) || 0), 0);
  }

  function hasAnyScore(entry) {
    if (entry.evaluations && Object.keys(entry.evaluations).length > 0) return true;
    if (!entry.scores) return false;
    return Object.values(entry.scores).some((v) => v !== "" && v !== null && v !== undefined && Number(v) > 0);
  }

  function getJudgeCount(entry) {
    return entry.evaluations ? Object.keys(entry.evaluations).length : hasAnyScore(entry) ? 1 : 0;
  }

  function saveLocalEntries() {
    localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(allEntries));
  }

  function configureLoginUI() {
    const emailWrap = document.getElementById("emailFieldWrap");
    const secretLabel = document.getElementById("adminSecretLabel");
    const pinInput = document.getElementById("pinInput");
    const hint = document.getElementById("loginHint");

    if (useSupabase()) {
      emailWrap.classList.remove("hidden");
      document.getElementById("adminEmailInput").required = true;
      secretLabel.textContent = "പാസ്‌വേഡ് (Password)";
      pinInput.placeholder = "പാസ്‌വേഡ് നൽകുക";
      hint.innerHTML = 'Supabase അഡ്മിൻ അക്കൗണ്ട് ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യുക.<br><a href="index.html">← രജിസ്ട്രേഷൻ പേജിലേക്ക് മടങ്ങുക</a>';
    }
  }

  async function fetchSupabaseEntries() {
    const sb = window.SSB.getClient();
    const [{ data: essays, error: eErr }, { data: evals, error: evErr }] = await Promise.all([
      sb.from("essays").select("*").order("submitted_at", { ascending: false }),
      sb.from("evaluations").select("*")
    ]);
    if (eErr) throw eErr;
    if (evErr) throw evErr;

    const evalsByEssay = {};
    (evals || []).forEach((ev) => {
      if (!evalsByEssay[ev.essay_id]) evalsByEssay[ev.essay_id] = {};
      evalsByEssay[ev.essay_id][ev.judge_name || ev.judge_id] = {
        judgeName: ev.judge_name || "Judge",
        scores: {
          0: Number(ev.score_clarity) || 0,
          1: Number(ev.score_originality) || 0,
          2: Number(ev.score_language) || 0,
          3: Number(ev.score_structure) || 0
        },
        total: Number(ev.total_score) || 0,
        status: ev.status || "reviewed",
        notes: ev.notes || "",
        savedAt: ev.updated_at
      };
    });

    return (essays || []).map((row) => {
      const evMap = evalsByEssay[row.id] || {};
      const names = Object.keys(evMap);
      const avgScores = {};
      let avgTotal = null;
      if (names.length) {
        CFG.criteria.forEach((_, idx) => {
          const avg = names.reduce((s, n) => s + (Number(evMap[n].scores[idx]) || 0), 0) / names.length;
          avgScores[idx] = Math.round(avg * 10) / 10;
        });
        avgTotal = Math.round((names.reduce((s, n) => s + (Number(evMap[n].total) || 0), 0) / names.length) * 10) / 10;
      }
      return {
        dbId: row.id,
        refId: row.ref_id,
        submittedAt: row.submitted_at,
        fullName: row.full_name,
        ageOrClass: row.class_or_year,
        phone: row.phone,
        email: row.email,
        institution: row.institution,
        district: row.district,
        topicLabel: row.topic,
        essayLang: row.language,
        essayTitle: row.essay_title,
        mode: row.mode,
        wordCount: row.word_count,
        essayText: row.essay_text || "",
        filePath: row.file_path || "",
        fileName: row.file_name || "",
        status: row.status || "pending",
        scores: avgScores,
        avgScore: avgTotal,
        judgeNotes: names
          .map((n) => (evMap[n].notes ? `${n}: ${evMap[n].notes}` : ""))
          .filter(Boolean)
          .join(" | "),
        evaluations: evMap
      };
    });
  }

  async function loadEntries() {
    const banner = document.getElementById("sourceBanner");
    const bannerText = document.getElementById("sourceBannerText");
    const clearBtn = document.getElementById("clearAllBtn");

    if (useSupabase()) {
      try {
        allEntries = await fetchSupabaseEntries();
        banner.classList.add("live");
        bannerText.textContent = "Supabase ലൈവ് ഡാറ്റാബേസ് ബന്ധിപ്പിച്ചിരിക്കുന്നു — ഏറ്റവും പുതിയ എൻട്രികളും മാർക്കുകളുമാണ് കാണിക്കുന്നത്.";
        clearBtn.classList.add("hidden");
      } catch (err) {
        console.error(err);
        banner.classList.remove("live");
        bannerText.textContent = "Supabase-ൽ നിന്ന് ഡാറ്റ ലോഡ് ചെയ്യാനായില്ല. Permissions/Roles പരിശോധിക്കുക.";
        allEntries = [];
      }
    } else {
      allEntries = JSON.parse(localStorage.getItem(STORAGE_ENTRIES_KEY) || "[]");
    }

    renderStats();
    renderTable();
  }

  function renderStats() {
    const total = allEntries.length;
    const pending = allEntries.filter((e) => (e.status || "pending") === "pending").length;
    const shortlisted = allEntries.filter((e) => e.status === "shortlisted").length;
    const typed = allEntries.filter((e) => e.wordCount && Number(e.wordCount) > 0);
    const avgWords = typed.length
      ? Math.round(typed.reduce((sum, e) => sum + Number(e.wordCount), 0) / typed.length)
      : 0;

    document.getElementById("statTotal").textContent = total;
    document.getElementById("statPending").textContent = pending;
    document.getElementById("statShortlisted").textContent = shortlisted;
    document.getElementById("statAvgWords").textContent = avgWords;

    const demoBtn = document.getElementById("loadDemoBtn");
    if (demoBtn) demoBtn.classList.toggle("hidden", total > 0 || useSupabase());
  }

  function getFilteredEntries() {
    const query = document.getElementById("searchInput").value.trim().toLowerCase();
    const mode = document.getElementById("modeFilter").value;
    const sort = document.getElementById("sortSelect").value;

    const list = allEntries.filter((e) => {
      const st = e.status || "pending";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (mode !== "all" && e.mode !== mode) return false;
      if (query) {
        const hay = [e.refId, e.essayTitle, e.fullName, e.institution, e.district, e.phone]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "oldest") return new Date(a.submittedAt) - new Date(b.submittedAt);
      if (sort === "score-desc") return getScoreTotal(b) - getScoreTotal(a);
      if (sort === "words-desc") return (Number(b.wordCount) || 0) - (Number(a.wordCount) || 0);
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });

    return list;
  }

  function renderTable() {
    const container = document.getElementById("entriesContainer");
    const list = getFilteredEntries();

    if (!allEntries.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>ഇതുവരെ പ്രബന്ധങ്ങൾ ഒന്നും ലഭിച്ചിട്ടില്ല</h3>
          <p>${useSupabase() ? "വിദ്യാർത്ഥികൾ പ്രബന്ധം സമർപ്പിക്കുന്ന മുറയ്ക്ക് ഇവിടെ കാണാനാകും." : 'രജിസ്ട്രേഷൻ പേജിൽ നിന്ന് ഒരു പ്രബന്ധം സമർപ്പിക്കുകയോ "സാമ്പിൾ എൻട്രികൾ" അമർത്തുകയോ ചെയ്യാം.'}</p>
        </div>`;
      return;
    }

    if (!list.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>തിരഞ്ഞ ഫലങ്ങളൊന്നും കണ്ടെത്തിയില്ല</h3>
          <p>ഫിൽട്ടറുകൾ മാറ്റി വീണ്ടും ശ്രമിക്കുക.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>മത്സരാർത്ഥി</th>
            <th>തലക്കെട്ട്</th>
            <th>രീതി / വാക്കുകൾ</th>
            <th>നില</th>
            <th>ശരാശരി മാർക്ക്</th>
            <th>വിശദാംശം</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map((e) => {
              const st = e.status || "pending";
              const jCount = getJudgeCount(e);
              const scoreText = hasAnyScore(e)
                ? `${getScoreTotal(e)} / 100<span class="sub-text">${jCount} വിധികർത്താവ്</span>`
                : "—";
              const modeText =
                e.mode === "write"
                  ? `ടൈപ്പ് • ${e.wordCount || 0} വാക്കുകൾ`
                  : `📎 ${escapeHtml(e.fileName || "ഫയൽ")}`;
              return `
                <tr>
                  <td><span class="ref-tag">${escapeHtml(e.refId)}</span><span class="sub-text">${new Date(e.submittedAt).toLocaleDateString("ml-IN")}</span></td>
                  <td><strong>${escapeHtml(e.fullName)}</strong><span class="sub-text">${escapeHtml(e.ageOrClass)} • ${escapeHtml(e.institution)}</span></td>
                  <td><strong>${escapeHtml(e.essayTitle)}</strong></td>
                  <td>${modeText}</td>
                  <td><span class="status-badge status-${escapeHtml(st)}">${escapeHtml(STATUS_LABELS[st] || st)}</span></td>
                  <td><span class="score-pill">${scoreText}</span></td>
                  <td><button type="button" class="btn btn-outline btn-sm" data-open-ref="${escapeHtml(e.refId)}">കാണുക</button></td>
                </tr>`;
            })
            .join("")}
        </tbody>
      </table>`;
  }

  async function openReader(refId) {
    const entry = allEntries.find((e) => e.refId === refId);
    if (!entry) return;
    activeRefId = refId;

    document.getElementById("readerRefId").textContent = entry.refId;
    document.getElementById("readerTitle").textContent = entry.essayTitle;
    document.getElementById("readerMeta").textContent = [
      entry.fullName,
      entry.ageOrClass,
      entry.institution,
      entry.district,
      entry.phone,
      entry.email
    ]
      .filter(Boolean)
      .join(" • ");

    const contentArea = document.getElementById("essayContentArea");
    if (entry.mode === "write") {
      contentArea.textContent = entry.essayText || "";
    } else {
      let signedUrl = null;
      if (useSupabase() && entry.filePath) {
        contentArea.innerHTML = `<div class="file-only-box">ഫയൽ ലിങ്ക് തയ്യാറാക്കുന്നു...</div>`;
        signedUrl = await window.SSB.createSignedFileUrl(entry.filePath);
      }
      contentArea.innerHTML = `
        <div class="file-only-box">
          <div style="font-size:2rem;margin-bottom:0.5rem">📎</div>
          <strong>${escapeHtml(entry.fileName || "അപ്‌ലോഡ് ചെയ്ത ഫയൽ")}</strong>
          <p style="margin-top:0.65rem;color:var(--ink-subtle);font-size:0.88rem">
            ${
              signedUrl
                ? `<a href="${escapeHtml(signedUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">ഫയൽ തുറക്കുക / ഡൗൺലോഡ് ↗</a>`
                : `ഡെമോ മോഡിൽ ഫയലിന്റെ പേര് മാത്രമേ ബ്രൗസറിൽ സേവ് ആകൂ. PDF/DOCX തുറക്കാൻ Supabase ബന്ധിപ്പിക്കുക.`
            }
          </p>
        </div>`;
    }

    document.getElementById("evalTotalScore").textContent = hasAnyScore(entry)
      ? `${getScoreTotal(entry)} / 100`
      : "മാർക്ക് ഇട്ടിട്ടില്ല";

    const breakdownEl = document.getElementById("judgeBreakdownList");
    const evals = entry.evaluations || {};
    const judgeNames = Object.keys(evals);

    if (!judgeNames.length) {
      breakdownEl.innerHTML = `
        <div style="background:#fff;border:1px dashed var(--border-strong);border-radius:10px;padding:0.9rem;font-size:0.84rem;color:var(--ink-subtle);text-align:center">
          വിധികർത്താക്കൾ ഇതുവരെ ഈ പ്രബന്ധം വിലയിരുത്തിയിട്ടില്ല.
        </div>`;
    } else {
      breakdownEl.innerHTML = judgeNames
        .map((name) => {
          const ev = evals[name];
          const stLabel = STATUS_LABELS[ev.status] || ev.status;
          const rows = CFG.criteria
            .map(
              (c, idx) =>
                `<div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--ink-muted)">
                  <span>${escapeHtml(c.labelMl)}</span>
                  <strong>${ev.scores?.[idx] ?? 0} / ${c.percent}</strong>
                </div>`
            )
            .join("");
          return `
            <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:0.85rem">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.45rem;border-bottom:1px solid var(--border);padding-bottom:0.35rem">
                <strong style="color:var(--primary);font-size:0.88rem">${escapeHtml(name)}</strong>
                <span class="status-badge status-${escapeHtml(ev.status || "reviewed")}">${escapeHtml(stLabel)}</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:0.2rem;margin-bottom:0.45rem">${rows}</div>
              <div style="display:flex;justify-content:space-between;font-size:0.84rem;font-weight:700;color:var(--primary);padding-top:0.25rem;border-top:1px dashed var(--border)">
                <span>ആകെ</span>
                <span>${ev.total ?? 0} / 100</span>
              </div>
              ${
                ev.notes
                  ? `<div style="margin-top:0.45rem;font-size:0.8rem;color:var(--ink-muted);background:var(--bg-soft);padding:0.45rem 0.6rem;border-radius:6px">${escapeHtml(ev.notes)}</div>`
                  : ""
              }
            </div>`;
        })
        .join("");
    }

    document.getElementById("readerModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeReader() {
    document.getElementById("readerModal").classList.remove("open");
    document.body.style.overflow = "";
    activeRefId = null;
  }

  function exportCsv() {
    if (!allEntries.length) {
      showToast("ഡൗൺലോഡ് ചെയ്യാൻ എൻട്രികൾ ഇല്ല.");
      return;
    }
    const headers = [
      "Reference ID", "Submitted At", "Full Name", "Class/Year", "Phone", "Email",
      "Institution", "District", "Topic", "Essay Title", "Mode", "Word Count",
      "File Name", "Status", "Judges Count",
      ...CFG.criteria.map((c) => `Avg ${c.labelEn} (/${c.percent})`),
      "Average Score (/100)", "Judge Notes", "Essay Text"
    ];
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      headers.map(cell).join(","),
      ...allEntries.map((e) =>
        [
          e.refId,
          e.submittedAt,
          e.fullName,
          e.ageOrClass,
          e.phone,
          e.email,
          e.institution,
          e.district,
          e.topicLabel,
          e.essayTitle,
          e.mode,
          e.wordCount ?? "",
          e.fileName ?? "",
          STATUS_LABELS[e.status || "pending"] || e.status,
          getJudgeCount(e),
          ...CFG.criteria.map((_, i) => e.scores?.[i] ?? ""),
          hasAnyScore(e) ? getScoreTotal(e) : "",
          e.judgeNotes ?? "",
          e.essayText ?? ""
        ]
          .map(cell)
          .join(",")
      )
    ];

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ulama-activism-results-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function loadSampleEntries() {
    allEntries = [
      {
        refId: "SSF-2027-1042",
        submittedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        fullName: "അബ്ദുൽ റഹ്മാൻ കെ.",
        ageOrClass: "ദഅ്‌വ 3-ാം വർഷം",
        phone: "+91 90000 11111",
        email: "sample1@demo.local",
        institution: "മർകസ് മാലിക് ദീനാർ, പറപ്പള്ളി",
        district: "കാസർഗോഡ്",
        topicLabel: "ഉലമ ആക്ടിവിസം",
        essayLang: "മലയാളം",
        essayTitle: "സാമൂഹിക നവോത്ഥാനവും പണ്ഡിത നേതൃത്വവും",
        mode: "write",
        wordCount: 38,
        essayText:
          "കേരളത്തിന്റെ ആത്മീയവും സാമൂഹികവുമായ മുന്നേറ്റത്തിൽ പണ്ഡിത നേതൃത്വം വഹിച്ച പങ്ക് നിസ്തുലമാണ്. അറിവും പ്രായോഗിക ഇടപെടലുകളും ഒത്തുചേരുമ്പോഴാണ് ഉലമ ആക്ടിവിസം യഥാർത്ഥ അർത്ഥത്തിൽ ഫലവത്താകുന്നത്.\n\nസമൂഹത്തിന്റെ ധാർമ്മിക മൂല്യങ്ങൾ കാത്തുസൂക്ഷിക്കുന്നതിനൊപ്പം വിദ്യാഭ്യാസ-സേവന രംഗങ്ങളിൽ സജീവമായ നേതൃത്വം നൽകാനും പണ്ഡിതർക്ക് കഴിഞ്ഞിട്ടുണ്ട്.",
        fileName: "",
        status: "shortlisted",
        scores: { 0: 27, 1: 22, 2: 23, 3: 18 },
        avgScore: 90,
        judgeNotes: "ജഡ്ജ് 1: മികച്ച ഭാഷാശൈലിയും വ്യക്തമായ അവതരണവും.",
        evaluations: {
          "ജഡ്ജ് 1": {
            judgeName: "ജഡ്ജ് 1",
            scores: { 0: 27, 1: 22, 2: 23, 3: 18 },
            total: 90,
            status: "shortlisted",
            notes: "മികച്ച ഭാഷാശൈലിയും വ്യക്തമായ അവതരണവും."
          }
        }
      },
      {
        refId: "SSF-2027-1089",
        submittedAt: new Date(Date.now() - 3600000 * 14).toISOString(),
        fullName: "മുഹമ്മദ് ഫഹദ് പി.",
        ageOrClass: "ശരീഅത്ത് 2-ാം വർഷം",
        phone: "+91 90000 22222",
        email: "sample2@demo.local",
        institution: "ദാറുൽ ഉലൂം, കണ്ണൂർ",
        district: "കണ്ണൂർ",
        topicLabel: "ഉലമ ആക്ടിവിസം",
        essayLang: "മലയാളം",
        essayTitle: "സമകാലിക വെല്ലുവിളികളും ഉലമാക്കളുടെ ദൗത്യവും",
        mode: "write",
        wordCount: 28,
        essayText:
          "മാറുന്ന ലോകത്തിന്റെ വെല്ലുവിളികളെ ആദർശനിഷ്ഠയോടെ നേരിടാൻ പണ്ഡിതർക്കുള്ള ഉത്തരവാദിത്തം വലുതാണ്. യുവതലമുറയ്ക്ക് ശരിയായ ദിശാബോധം നൽകുന്നതിലും സാമൂഹിക സൗഹാർദ്ദം വളർത്തുന്നതിലും ഉലമ ആക്ടിവിസം നിർണ്ണായക പങ്കുവഹിക്കുന്നു.",
        fileName: "",
        status: "pending",
        scores: {},
        evaluations: {}
      }
    ];
    saveLocalEntries();
    renderStats();
    renderTable();
    showToast("സാമ്പിൾ എൻട്രികൾ ചേർത്തു.");
  }

  function showDashboard() {
    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("dashboardApp").classList.remove("hidden");
    document.getElementById("adminSubtitle").textContent = `${CFG.organizer.ml} • ${CFG.topic.ml}`;
    loadEntries();
  }

  async function deleteCurrentEntry() {
    const entry = allEntries.find((e) => e.refId === activeRefId);
    if (!entry) return;
    if (!confirm("ഈ പ്രബന്ധം സ്ഥിരമായി മായ്ക്കണോ?")) return;

    if (useSupabase()) {
      const sb = window.SSB.getClient();
      const { error } = await sb.from("essays").delete().eq("id", entry.dbId);
      if (error) {
        showToast("മായ്ക്കുന്നതിൽ പിശക് സംഭവിച്ചു.");
        return;
      }
      if (entry.filePath) {
        await sb.storage.from("essay-files").remove([entry.filePath]);
      }
    }

    allEntries = allEntries.filter((e) => e.refId !== activeRefId);
    if (!useSupabase()) saveLocalEntries();
    closeReader();
    renderStats();
    renderTable();
    showToast("എൻട്രി മായ്ച്ചു.");
  }

  function bindEvents() {
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("loginError");
      const btn = document.getElementById("loginSubmitBtn");
      errEl.textContent = "";

      if (useSupabase()) {
        const email = document.getElementById("adminEmailInput").value.trim();
        const password = document.getElementById("pinInput").value;
        btn.disabled = true;
        try {
          const sb = window.SSB.getClient();
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) {
            errEl.textContent = "ഇമെയിൽ അല്ലെങ്കിൽ പാസ്‌വേഡ് തെറ്റാണ്.";
            return;
          }
          const role = await window.SSB.getMyRole();
          if (role !== "admin") {
            await sb.auth.signOut();
            errEl.textContent = "ഈ അക്കൗണ്ടിന് Admin അനുമതി ഇല്ല.";
            return;
          }
          showDashboard();
        } finally {
          btn.disabled = false;
        }
      } else {
        const entered = document.getElementById("pinInput").value.trim();
        if (entered === String(CFG.adminPin || "2027")) {
          sessionStorage.setItem(STORAGE_AUTH_KEY, "1");
          showDashboard();
        } else {
          errEl.textContent = "തെറ്റായ പിൻ! വീണ്ടും ശ്രമിക്കുക.";
        }
      }
    });

    document.getElementById("togglePinBtn").addEventListener("click", () => {
      const inp = document.getElementById("pinInput");
      inp.type = inp.type === "password" ? "text" : "password";
    });

    document.getElementById("logoutBtn").addEventListener("click", async () => {
      if (useSupabase()) {
        await window.SSB.getClient().auth.signOut();
      } else {
        sessionStorage.removeItem(STORAGE_AUTH_KEY);
      }
      document.getElementById("pinInput").value = "";
      document.getElementById("dashboardApp").classList.add("hidden");
      document.getElementById("loginScreen").classList.remove("hidden");
    });

    document.getElementById("searchInput").addEventListener("input", renderTable);
    document.getElementById("modeFilter").addEventListener("change", renderTable);
    document.getElementById("sortSelect").addEventListener("change", renderTable);
    document.getElementById("statusPills").addEventListener("click", (e) => {
      const pill = e.target.closest(".pill");
      if (!pill) return;
      statusFilter = pill.dataset.status;
      document.querySelectorAll("#statusPills .pill").forEach((p) => p.classList.toggle("active", p === pill));
      renderTable();
    });

    document.getElementById("refreshBtn").addEventListener("click", async () => {
      await loadEntries();
      showToast("പട്ടിക പുതുക്കി.");
    });
    document.getElementById("loadDemoBtn").addEventListener("click", loadSampleEntries);
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("clearAllBtn").addEventListener("click", () => {
      if (!allEntries.length || useSupabase()) return;
      if (confirm("എല്ലാ എൻട്രികളും ബ്രൗസറിൽ നിന്ന് മായ്ക്കണോ?")) {
        allEntries = [];
        saveLocalEntries();
        renderStats();
        renderTable();
        showToast("എല്ലാ എൻട്രികളും മായ്ച്ചു.");
      }
    });

    document.getElementById("entriesContainer").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-ref]");
      if (btn) openReader(btn.dataset.openRef);
    });

    document.getElementById("closeReaderBtn").addEventListener("click", closeReader);
    document.getElementById("readerModal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeReader();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeRefId) closeReader();
    });
    document.getElementById("printEssayBtn").addEventListener("click", () => window.print());
    document.getElementById("deleteEntryBtn").addEventListener("click", deleteCurrentEntry);

    // Manage Judges modal
    document.getElementById("manageJudgesBtn").addEventListener("click", openJudgesModal);
    document.getElementById("closeJudgesBtn").addEventListener("click", closeJudgesModal);
    document.getElementById("judgesModal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeJudgesModal();
    });
    document.getElementById("judgeForm").addEventListener("submit", handleJudgeFormSubmit);
    document.getElementById("judgeFormCancelBtn").addEventListener("click", resetJudgeForm);
    document.getElementById("judgesListWrap").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-judge]");
      if (editBtn) startEditJudge(editBtn.dataset.editJudge);
      const delBtn = e.target.closest("[data-del-judge]");
      if (delBtn) handleDeleteJudge(delBtn.dataset.delJudge);
    });
  }

  let judgesCache = [];

  async function openJudgesModal() {
    document.getElementById("judgesModal").classList.add("open");
    document.body.style.overflow = "hidden";
    resetJudgeForm();
    await loadJudges();
  }

  function closeJudgesModal() {
    document.getElementById("judgesModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  function resetJudgeForm() {
    document.getElementById("editJudgeId").value = "";
    document.getElementById("judgeFormTitle").textContent = "പുതിയ ജഡ്ജിനെ ചേർക്കുക";
    document.getElementById("jfUsername").value = "";
    document.getElementById("jfDisplayName").value = "";
    document.getElementById("jfPassword").value = "";
    document.getElementById("jfPassword").required = true;
    document.getElementById("jfPasswordLabel").textContent = "പാസ്‌വേഡ് (Password) *";
    document.getElementById("jfPassword").placeholder = "കുറഞ്ഞത് 4 അക്ഷരങ്ങൾ";
    document.getElementById("jfActive").checked = true;
    document.getElementById("jfActiveWrap").style.display = "none";
    document.getElementById("judgeFormCancelBtn").classList.add("hidden");
    document.getElementById("judgeFormError").textContent = "";
    document.getElementById("judgeFormSubmitBtn").textContent = "ജഡ്ജിനെ ചേർക്കുക";
  }

  function startEditJudge(id) {
    const j = judgesCache.find((x) => x.id === id);
    if (!j) return;
    document.getElementById("editJudgeId").value = j.id;
    document.getElementById("judgeFormTitle").textContent = `തിരുത്തുക: @${j.username}`;
    document.getElementById("jfUsername").value = j.username;
    document.getElementById("jfDisplayName").value = j.display_name;
    document.getElementById("jfPassword").value = "";
    document.getElementById("jfPassword").required = false;
    document.getElementById("jfPasswordLabel").textContent = "പുതിയ പാസ്‌വേഡ് (മാറ്റേണ്ടെങ്കിൽ ഒഴിച്ചിടുക)";
    document.getElementById("jfPassword").placeholder = "മാറ്റണമെങ്കിൽ പുതിയത് നൽകുക";
    document.getElementById("jfActive").checked = j.is_active !== false;
    document.getElementById("jfActiveWrap").style.display = "flex";
    document.getElementById("judgeFormCancelBtn").classList.remove("hidden");
    document.getElementById("judgeFormError").textContent = "";
    document.getElementById("judgeFormSubmitBtn").textContent = "മാറ്റങ്ങൾ സേവ് ചെയ്യുക";
    document.getElementById("jfPassword").focus();
  }

  async function loadJudges() {
    const wrap = document.getElementById("judgesListWrap");
    if (!useSupabase()) {
      wrap.innerHTML = `<div class="empty-state" style="padding:1.2rem">ജഡ്ജി അക്കൗണ്ടുകൾ മാനേജ് ചെയ്യാൻ Supabase കണക്ഷൻ സജീവമായിരിക്കണം.</div>`;
      return;
    }
    wrap.innerHTML = `<div style="padding:1rem;text-align:center;color:var(--ink-subtle)">ലോഡ് ചെയ്യുന്നു...</div>`;
    const { data, error } = await window.SSB.getClient().rpc("admin_list_judges");
    if (error) {
      wrap.innerHTML = `<div class="login-error">ജഡ്ജിമാരുടെ പട്ടിക ലോഡ് ചെയ്യാനായില്ല: ${escapeHtml(error.message)}</div>`;
      return;
    }
    judgesCache = data || [];
    if (!judgesCache.length) {
      wrap.innerHTML = `<div class="empty-state" style="padding:1rem">ഇതുവരെ ജഡ്ജിമാരെ ചേർത്തിട്ടില്ല.</div>`;
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap">
        <table class="judges-mini-table">
          <thead>
            <tr>
              <th>യൂസർനെയിം</th>
              <th>പേര്</th>
              <th>വിലയിരുത്തിയവ</th>
              <th>നില</th>
              <th>തിരുത്തുക</th>
            </tr>
          </thead>
          <tbody>
            ${judgesCache
              .map(
                (j) => `
              <tr>
                <td><span class="ref-tag">@${escapeHtml(j.username)}</span></td>
                <td><strong>${escapeHtml(j.display_name)}</strong></td>
                <td>${j.eval_count ?? 0}</td>
                <td><span class="status-badge ${j.is_active ? "status-shortlisted" : "status-rejected"}">${j.is_active ? "സജീവം" : "നിർത്തിവെച്ചു"}</span></td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-judge="${escapeHtml(j.id)}">മാറ്റുക</button>
                  <button type="button" class="btn btn-danger-ghost btn-sm" data-del-judge="${escapeHtml(j.id)}">മായ്ക്കുക</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  async function handleJudgeFormSubmit(e) {
    e.preventDefault();
    const errEl = document.getElementById("judgeFormError");
    errEl.textContent = "";
    if (!useSupabase()) return;

    const id = document.getElementById("editJudgeId").value;
    const username = document.getElementById("jfUsername").value.trim().toLowerCase();
    const displayName = document.getElementById("jfDisplayName").value.trim();
    const password = document.getElementById("jfPassword").value;
    const isActive = document.getElementById("jfActive").checked;

    const sb = window.SSB.getClient();
    const btn = document.getElementById("judgeFormSubmitBtn");
    btn.disabled = true;

    try {
      if (id) {
        const { error } = await sb.rpc("admin_update_judge", {
          p_judge_id: id,
          p_username: username,
          p_display_name: displayName,
          p_new_password: password || null,
          p_is_active: isActive
        });
        if (error) throw error;
        showToast(password ? "യൂസർനെയിമും പാസ്‌വേഡും മാറ്റി! പഴയ സെഷൻ ലോഗ് ഔട്ട് ആയി." : "ജഡ്ജി വിവരങ്ങൾ പുതുക്കി!");
      } else {
        const { error } = await sb.rpc("admin_create_judge", {
          p_username: username,
          p_display_name: displayName,
          p_password: password
        });
        if (error) throw error;
        showToast(`പുതിയ ജഡ്ജി (@${username}) ചേർത്തു!`);
      }
      resetJudgeForm();
      await loadJudges();
      await loadEntries();
    } catch (err) {
      errEl.textContent = String(err.message || "").includes("duplicate")
        ? "ഈ യൂസർനെയിം മുമ്പേ ഉപയോഗിച്ചതാണ്. മറ്റൊന്ന് നൽകുക."
        : err.message || "സേവ് ചെയ്യാനായില്ല.";
    } finally {
      btn.disabled = false;
    }
  }

  async function handleDeleteJudge(id) {
    const j = judgesCache.find((x) => x.id === id);
    if (!j) return;
    if (!confirm(`@${j.username} എന്ന ജഡ്ജി അക്കൗണ്ട് മായ്ക്കണോ? (മുൻപ് നൽകിയ മാർക്കുകൾ സുരക്ഷിതമായിരിക്കും.)`)) return;

    const { error } = await window.SSB.getClient().rpc("admin_delete_judge", { p_judge_id: id });
    if (error) {
      showToast("മായ്ക്കുന്നതിൽ പിശക് സംഭവിച്ചു.");
      return;
    }
    showToast(`@${j.username} മായ്ച്ചു.`);
    if (document.getElementById("editJudgeId").value === id) resetJudgeForm();
    await loadJudges();
  }

  async function init() {
    configureLoginUI();
    bindEvents();
    if (useSupabase()) {
      try {
        const role = await window.SSB.getMyRole();
        if (role === "admin") {
          showDashboard();
        } else {
          document.getElementById("loginScreen").classList.remove("hidden");
        }
      } catch (err) {
        document.getElementById("loginScreen").classList.remove("hidden");
      }
    } else if (sessionStorage.getItem(STORAGE_AUTH_KEY) === "1") {
      showDashboard();
    } else {
      document.getElementById("loginScreen").classList.remove("hidden");
    }
  }

  init();

  async function loadSettingsIntoAdmin() {
  const sb = window.SSB && window.SSB.getClient();
  if (!sb) return;
  const { data, error } = await sb
    .from("competition_settings")
    .select("*")
    .eq("id", 1)
    .single();
  if (error || !data) return;

  document.getElementById("setTopicMl").value = data.topic_ml || "";
  document.getElementById("setTopicEn").value = data.topic_en || "";
  document.getElementById("setWordLimit").value = data.word_limit_max || 1500;

  // ISO തീയതി datetime-local ഇൻപുട്ടിന് ചേരുന്ന രൂപത്തിലാക്കാൻ
  if (data.deadline_iso) {
    const dt = new Date(data.deadline_iso);
    const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    document.getElementById("setDeadline").value = localIso;
  }

  const rules = Array.isArray(data.rules) ? data.rules : [];
  document.getElementById("setRulesMl").value = rules.map((r) => r.ml || "").join("\n");
  document.getElementById("setRulesEn").value = rules.map((r) => r.en || "").join("\n");
}

// Form Submit Event
document.getElementById("settingsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const sb = window.SSB && window.SSB.getClient();
  if (!sb) return;

  const mlLines = document.getElementById("setRulesMl").value.split("\n").map((s) => s.trim()).filter(Boolean);
  const enLines = document.getElementById("setRulesEn").value.split("\n").map((s) => s.trim()).filter(Boolean);
  const maxLen = Math.max(mlLines.length, enLines.length);
  const rules = Array.from({ length: maxLen }, (_, i) => ({
    ml: mlLines[i] || enLines[i] || "",
    en: enLines[i] || mlLines[i] || ""
  }));

  const deadlineVal = document.getElementById("setDeadline").value;
  const deadlineISO = deadlineVal ? new Date(deadlineVal).toISOString() : "";

  const btn = document.getElementById("saveSettingsBtn");
  btn.disabled = true;
  const { error } = await sb.from("competition_settings").upsert({
    id: 1,
    topic_ml: document.getElementById("setTopicMl").value.trim(),
    topic_en: document.getElementById("setTopicEn").value.trim(),
    deadline_iso: deadlineISO,
    word_limit_max: Number(document.getElementById("setWordLimit").value) || 1500,
    rules,
    updated_at: new Date().toISOString()
  });
  btn.disabled = false;

  if (error) {
    console.error(error);
    alert("സേവ് ചെയ്യാനായില്ല!");
  } else {
    alert("✓ മാറ്റങ്ങൾ വിജയകരമായി സേവ് ചെയ്തു!");
  }
});

})();
