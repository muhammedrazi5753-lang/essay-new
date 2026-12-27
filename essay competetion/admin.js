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
    pending: "New",
    reviewed: "Reviewed",
    shortlisted: "Shortlisted",
    rejected: "Disqualified"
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
      secretLabel.textContent = "Password";
      pinInput.placeholder = "Enter password";
      hint.innerHTML = 'Sign in with your Supabase admin account.<br><a href="index.html">← Back to registration page</a>';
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
        bannerText.textContent = "Connected to the live Supabase database. Showing the latest entries and scores.";
        clearBtn.classList.add("hidden");
      } catch (err) {
        console.error(err);
        banner.classList.remove("live");
        bannerText.textContent = "Could not load data from Supabase. Check permissions and roles.";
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
          <h3>No essays received yet</h3>
          <p>${useSupabase() ? "Essays will appear here as students submit them." : 'You can submit an essay from the registration page, or press "Sample entries".'}</p>
        </div>`;
      return;
    }

    if (!list.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>No matching results</h3>
          <p>Change the filters and try again.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Participant</th>
            <th>Title</th>
            <th>Type / Words</th>
            <th>Status</th>
            <th>Average score</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map((e) => {
              const st = e.status || "pending";
              const jCount = getJudgeCount(e);
              const scoreText = hasAnyScore(e)
                ? `${getScoreTotal(e)} / 100<span class="sub-text">${jCount} judge(s)</span>`
                : "—";
              const modeText =
                e.mode === "write"
                  ? `Typed • ${e.wordCount || 0} words`
                  : `📎 ${escapeHtml(e.fileName || "File")}`;
              return `
                <tr>
                  <td><span class="ref-tag">${escapeHtml(e.refId)}</span><span class="sub-text">${new Date(e.submittedAt).toLocaleDateString("en-IN")}</span></td>
                  <td><strong>${escapeHtml(e.fullName)}</strong><span class="sub-text">${escapeHtml(e.ageOrClass)} • ${escapeHtml(e.institution)}</span></td>
                  <td><strong>${escapeHtml(e.essayTitle)}</strong></td>
                  <td>${modeText}</td>
                  <td><span class="status-badge status-${escapeHtml(st)}">${escapeHtml(STATUS_LABELS[st] || st)}</span></td>
                  <td><span class="score-pill">${scoreText}</span></td>
                  <td><button type="button" class="btn btn-outline btn-sm" data-open-ref="${escapeHtml(e.refId)}">View</button></td>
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
        contentArea.innerHTML = `<div class="file-only-box">Preparing file link...</div>`;
        signedUrl = await window.SSB.createSignedFileUrl(entry.filePath);
      }
      contentArea.innerHTML = `
        <div class="file-only-box">
          <div style="font-size:2rem;margin-bottom:0.5rem">📎</div>
          <strong>${escapeHtml(entry.fileName || "Uploaded file")}</strong>
          <p style="margin-top:0.65rem;color:var(--ink-subtle);font-size:0.88rem">
            ${
              signedUrl
                ? `<a href="${escapeHtml(signedUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Open / download file ↗</a>`
                : `Demo mode saves only the file name in the browser. Connect Supabase to open PDF/DOCX files.`
            }
          </p>
        </div>`;
    }

    document.getElementById("evalTotalScore").textContent = hasAnyScore(entry)
      ? `${getScoreTotal(entry)} / 100`
      : "Not scored";

    const breakdownEl = document.getElementById("judgeBreakdownList");
    const evals = entry.evaluations || {};
    const judgeNames = Object.keys(evals);

    if (!judgeNames.length) {
      breakdownEl.innerHTML = `
        <div style="background:#fff;border:1px dashed var(--border-strong);border-radius:10px;padding:0.9rem;font-size:0.84rem;color:var(--ink-subtle);text-align:center">
          No judge has evaluated this essay yet.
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
                  <span>${escapeHtml(c.labelEn)}</span>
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
                <span>Total</span>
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
      showToast("There are no entries to download.");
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
        fullName: "Abdul Rahman K.",
        ageOrClass: "Da’wa 3rd year",
        phone: "+91 90000 11111",
        email: "sample1@demo.local",
        institution: "Markaz Malik Deenar, Parappalli",
        district: "Kasaragod",
        topicLabel: "Ulama Activism",
        essayLang: "Malayalam",
        essayTitle: "Social renewal and scholarly leadership",
        mode: "write",
        wordCount: 38,
        essayText:
          "Scholarly leadership has played a unique role in Kerala’s spiritual and social progress. Ulama activism bears fruit when knowledge and practical engagement come together.\n\nScholars have guarded the moral values of society while giving active leadership in education and service.",
        fileName: "",
        status: "shortlisted",
        scores: { 0: 27, 1: 22, 2: 23, 3: 18 },
        avgScore: 90,
        judgeNotes: "Judge 1: Excellent language and clear presentation.",
        evaluations: {
          "Judge 1": {
            judgeName: "Judge 1",
            scores: { 0: 27, 1: 22, 2: 23, 3: 18 },
            total: 90,
            status: "shortlisted",
            notes: "Excellent language and clear presentation."
          }
        }
      },
      {
        refId: "SSF-2027-1089",
        submittedAt: new Date(Date.now() - 3600000 * 14).toISOString(),
        fullName: "Muhammad Fahad P.",
        ageOrClass: "Shariah 2nd year",
        phone: "+91 90000 22222",
        email: "sample2@demo.local",
        institution: "Darul Uloom, Kannur",
        district: "Kannur",
        topicLabel: "Ulama Activism",
        essayLang: "Malayalam",
        essayTitle: "Contemporary challenges and the mission of the Ulama",
        mode: "write",
        wordCount: 28,
        essayText:
          "Scholars carry a great responsibility to face the challenges of a changing world with firm principles. Ulama activism plays a key role in guiding the young generation and building social harmony.",
        fileName: "",
        status: "pending",
        scores: {},
        evaluations: {}
      }
    ];
    saveLocalEntries();
    renderStats();
    renderTable();
    showToast("Sample entries added.");
  }

  function showDashboard() {
    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("dashboardApp").classList.remove("hidden");
    document.getElementById("adminSubtitle").textContent = `${CFG.organizer.en} • ${CFG.topic.en}`;
    loadEntries();
  }

  async function deleteCurrentEntry() {
    const entry = allEntries.find((e) => e.refId === activeRefId);
    if (!entry) return;
    if (!confirm("Permanently delete this essay?")) return;

    if (useSupabase()) {
      const sb = window.SSB.getClient();
      const { error } = await sb.from("essays").delete().eq("id", entry.dbId);
      if (error) {
        showToast("Could not delete.");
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
    showToast("Entry deleted.");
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
            errEl.textContent = "Incorrect email or password.";
            return;
          }
          const role = await window.SSB.getMyRole();
          if (role !== "admin") {
            await sb.auth.signOut();
            errEl.textContent = "This account does not have admin permission.";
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
          errEl.textContent = "Wrong PIN. Try again.";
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
      showToast("List refreshed.");
    });
    document.getElementById("loadDemoBtn").addEventListener("click", loadSampleEntries);
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("clearAllBtn").addEventListener("click", () => {
      if (!allEntries.length || useSupabase()) return;
      if (confirm("Delete all entries from this browser?")) {
        allEntries = [];
        saveLocalEntries();
        renderStats();
        renderTable();
        showToast("All entries deleted.");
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
    document.getElementById("judgeFormTitle").textContent = "Add new judge";
    document.getElementById("jfUsername").value = "";
    document.getElementById("jfDisplayName").value = "";
    document.getElementById("jfPassword").value = "";
    document.getElementById("jfPassword").required = true;
    document.getElementById("jfPasswordLabel").textContent = "Password *";
    document.getElementById("jfPassword").placeholder = "At least 4 characters";
    document.getElementById("jfActive").checked = true;
    document.getElementById("jfActiveWrap").style.display = "none";
    document.getElementById("judgeFormCancelBtn").classList.add("hidden");
    document.getElementById("judgeFormError").textContent = "";
    document.getElementById("judgeFormSubmitBtn").textContent = "Add judge";
  }

  function startEditJudge(id) {
    const j = judgesCache.find((x) => x.id === id);
    if (!j) return;
    document.getElementById("editJudgeId").value = j.id;
    document.getElementById("judgeFormTitle").textContent = `Edit: @${j.username}`;
    document.getElementById("jfUsername").value = j.username;
    document.getElementById("jfDisplayName").value = j.display_name;
    document.getElementById("jfPassword").value = "";
    document.getElementById("jfPassword").required = false;
    document.getElementById("jfPasswordLabel").textContent = "New password (leave blank to keep)";
    document.getElementById("jfPassword").placeholder = "Enter a new one to change it";
    document.getElementById("jfActive").checked = j.is_active !== false;
    document.getElementById("jfActiveWrap").style.display = "flex";
    document.getElementById("judgeFormCancelBtn").classList.remove("hidden");
    document.getElementById("judgeFormError").textContent = "";
    document.getElementById("judgeFormSubmitBtn").textContent = "Save changes";
    document.getElementById("jfPassword").focus();
  }

  async function loadJudges() {
    const wrap = document.getElementById("judgesListWrap");
    if (!useSupabase()) {
      wrap.innerHTML = `<div class="empty-state" style="padding:1.2rem">An active Supabase connection is needed to manage judge accounts.</div>`;
      return;
    }
    wrap.innerHTML = `<div style="padding:1rem;text-align:center;color:var(--ink-subtle)">Loading...</div>`;
    const { data, error } = await window.SSB.getClient().rpc("admin_list_judges");
    if (error) {
      wrap.innerHTML = `<div class="login-error">Could not load the judge list: ${escapeHtml(error.message)}</div>`;
      return;
    }
    judgesCache = data || [];
    if (!judgesCache.length) {
      wrap.innerHTML = `<div class="empty-state" style="padding:1rem">No judges added yet.</div>`;
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap">
        <table class="judges-mini-table">
          <thead>
            <tr>
              <th>Username</th>
              <th>Name</th>
              <th>Evaluated</th>
              <th>Status</th>
              <th>Edit</th>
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
                <td><span class="status-badge ${j.is_active ? "status-shortlisted" : "status-rejected"}">${j.is_active ? "Active" : "Disabled"}</span></td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-judge="${escapeHtml(j.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-ghost btn-sm" data-del-judge="${escapeHtml(j.id)}">Delete</button>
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
        showToast(password ? "Username and password changed. The old session has been logged out." : "Judge details updated.");
      } else {
        const { error } = await sb.rpc("admin_create_judge", {
          p_username: username,
          p_display_name: displayName,
          p_password: password
        });
        if (error) throw error;
        showToast(`New judge (@${username}) added.`);
      }
      resetJudgeForm();
      await loadJudges();
      await loadEntries();
    } catch (err) {
      errEl.textContent = String(err.message || "").includes("duplicate")
        ? "This username is already taken. Enter another."
        : err.message || "Could not save.";
    } finally {
      btn.disabled = false;
    }
  }

  async function handleDeleteJudge(id) {
    const j = judgesCache.find((x) => x.id === id);
    if (!j) return;
    if (!confirm(`Delete the judge account @${j.username}? (Scores already given will be kept.)`)) return;

    const { error } = await window.SSB.getClient().rpc("admin_delete_judge", { p_judge_id: id });
    if (error) {
      showToast("Could not delete.");
      return;
    }
    showToast(`@${j.username} deleted.`);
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

  // convert the ISO date to the datetime-local input format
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
    alert("Could not save!");
  } else {
    alert("✓ Changes saved successfully.");
  }
});

})();

// Show or hide Competition Settings from the header button
document.getElementById("settingsToggleBtn")?.addEventListener("click", (e) => {
  const section = document.getElementById("settingsSection");
  const open = !section.classList.toggle("hidden");
  e.currentTarget.setAttribute("aria-expanded", String(open));
  if (open) section.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById("settingsCloseBtn")?.addEventListener("click", () => {
  const toggle = document.getElementById("settingsToggleBtn");
  toggle.click();
  toggle.focus();
});
