/**
 * SSF Da'wa Sector • Markaz Malik Deenar Parappalli
 * Dedicated Blind Judging Portal — Username + Password Auth (Admin-managed!)
 */

(function () {
  "use strict";

  const CFG = window.COMPETITION_CONFIG || COMPETITION_CONFIG;
  const STORAGE_ENTRIES_KEY = "essay_comp_ssf_entries_v1";
  const STORAGE_JUDGE_TOKEN = "essay_comp_ssf_judge_token";
  const STORAGE_JUDGE_INFO = "essay_comp_ssf_judge_info";

  let sessionToken = "";
  let judgeUsername = "";
  let judgeName = "";
  let allEntries = [];
  let queueFilter = "all";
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
    showToast._t = setTimeout(() => el.classList.remove("show"), 2500);
  }

  function forceLogout(msg) {
    sessionToken = "";
    judgeUsername = "";
    judgeName = "";
    sessionStorage.removeItem(STORAGE_JUDGE_TOKEN);
    sessionStorage.removeItem(STORAGE_JUDGE_INFO);
    document.getElementById("judgePinInput").value = "";
    document.getElementById("judgeApp").classList.add("hidden");
    document.getElementById("loginScreen").classList.remove("hidden");
    if (msg) {
      document.getElementById("loginError").textContent = msg;
    }
  }

  function getJudgeEval(entry) {
    if (!entry) return null;
    if (entry.myEval) return entry.myEval;
    if (entry.evaluations && entry.evaluations[judgeName]) {
      return entry.evaluations[judgeName];
    }
    return null;
  }

  function calcTotal(scores) {
    return CFG.criteria.reduce((sum, _, idx) => sum + (Number(scores?.[idx]) || 0), 0);
  }

  function getVisibleQueue() {
    return allEntries.filter((e) => {
      const hasEval = Boolean(getJudgeEval(e));
      if (queueFilter === "unjudged") return !hasEval;
      if (queueFilter === "judged") return hasEval;
      return true;
    });
  }

  async function loadEntries() {
    if (useSupabase()) {
      const sb = window.SSB.getClient();
      const { data: rows, error } = await sb.rpc("judge_get_essays", {
        p_token: sessionToken
      });
      if (error) {
        if (error.code === "28000" || String(error.message).includes("UNAUTHORIZED")) {
          forceLogout("സെഷൻ കാലാവധി കഴിഞ്ഞു അല്ലെങ്കിൽ പാസ്‌വേഡ് മാറ്റിയിട്ടുണ്ട്. വീണ്ടും ലോഗിൻ ചെയ്യുക.");
          return false;
        }
        throw error;
      }

      // STRICTLY BLIND: RPC never returns student name, phone, email, institution, or district!
      allEntries = (rows || []).map((row) => ({
        dbId: row.id,
        refId: row.ref_id,
        essayTitle: row.essay_title,
        mode: row.mode,
        wordCount: row.word_count,
        essayText: row.essay_text || "",
        filePath: row.file_path || "",
        fileName: row.file_name || "",
        submittedAt: row.submitted_at,
        myEval:
          row.eval_updated_at !== null && row.eval_updated_at !== undefined
            ? {
                scores: {
                  0: Number(row.eval_clarity) || 0,
                  1: Number(row.eval_originality) || 0,
                  2: Number(row.eval_language) || 0,
                  3: Number(row.eval_structure) || 0
                },
                total: Number(row.eval_total) || 0,
                status: row.eval_status || "reviewed",
                notes: row.eval_notes || "",
                savedAt: row.eval_updated_at
              }
            : null
      }));
      return true;
    }

    try {
      allEntries = JSON.parse(localStorage.getItem(STORAGE_ENTRIES_KEY) || "[]");
    } catch {
      allEntries = [];
    }
    return true;
  }

  function saveLocalEntries() {
    localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(allEntries));
  }

  async function fetchJudgeFileSignedUrl(filePath) {
    if (!useSupabase() || !filePath) return null;
    try {
      const sb = window.SSB.getClient();
      const { data, error } = await sb.functions.invoke("judge-file-url", {
        body: { token: sessionToken, filePath }
      });
      if (error || !data?.signedUrl) return null;
      return data.signedUrl;
    } catch {
      return null;
    }
  }

  function renderProgress() {
    const total = allEntries.length;
    const judged = allEntries.filter((e) => Boolean(getJudgeEval(e))).length;
    document.getElementById("progressLabel").textContent = `${judged} / ${total}`;
    document.getElementById("progressFill").style.width = `${total ? Math.round((judged / total) * 100) : 0}%`;
  }

  function renderQueue() {
    const listEl = document.getElementById("queueList");
    const visible = getVisibleQueue();

    if (!visible.length) {
      listEl.innerHTML = `<div style="text-align:center;color:var(--ink-subtle);font-size:0.84rem;padding:1.5rem 0.5rem">ഇവിടെ പ്രബന്ധങ്ങളില്ല.</div>`;
      return;
    }

    listEl.innerHTML = visible
      .map((entry) => {
        const myEval = getJudgeEval(entry);
        const badge = myEval
          ? `<span class="qi-score">✓ ${myEval.total}/100</span>`
          : `<span class="qi-pending">ബാക്കി</span>`;
        return `
          <button type="button" class="queue-item ${entry.refId === activeRefId ? "active" : ""}" data-ref="${escapeHtml(entry.refId)}">
            <div class="qi-top">
              <span class="qi-ref">${escapeHtml(entry.refId)}</span>
              ${badge}
            </div>
            <div class="qi-title">${escapeHtml(entry.essayTitle)}</div>
          </button>`;
      })
      .join("");
  }

  function buildCriteriaControls(existingScores) {
    const container = document.getElementById("criteriaControls");
    container.innerHTML = CFG.criteria
      .map((c, idx) => {
        const val = existingScores?.[idx] ?? 0;
        return `
          <div class="crit-box">
            <div class="crit-top">
              <label for="num_${idx}">${escapeHtml(c.labelMl)}</label>
              <span class="crit-num-wrap">
                <input type="number" id="num_${idx}" data-idx="${idx}" min="0" max="${c.percent}" value="${val}">
                <span>/ ${c.percent}</span>
              </span>
            </div>
            <input type="range" class="crit-slider" id="rng_${idx}" data-idx="${idx}" min="0" max="${c.percent}" value="${val}">
          </div>`;
      })
      .join("");
    updateTotal();
  }

  function updateTotal() {
    let sum = 0;
    let max = 0;
    CFG.criteria.forEach((c, idx) => {
      const val = Math.min(c.percent, Math.max(0, Number(document.getElementById(`num_${idx}`)?.value) || 0));
      sum += val;
      max += c.percent;
    });
    document.getElementById("totalScoreDisplay").textContent = `${sum} / ${max}`;
    return sum;
  }

  async function openEssay(refId) {
    const entry = allEntries.find((e) => e.refId === refId);
    if (!entry) {
      document.getElementById("emptyWorkspace").classList.remove("hidden");
      document.getElementById("essayContainer").classList.add("hidden");
      document.getElementById("scorePane").classList.add("hidden");
      return;
    }

    activeRefId = refId;
    document.getElementById("emptyWorkspace").classList.add("hidden");
    document.getElementById("essayContainer").classList.remove("hidden");
    document.getElementById("scorePane").classList.remove("hidden");

    document.getElementById("essayRefId").textContent = entry.refId;
    document.getElementById("essayWordTag").textContent =
      entry.mode === "write" ? `${entry.wordCount || 0} വാക്കുകൾ` : `ഫയൽ: ${entry.fileName || "Attachment"}`;
    document.getElementById("essayTitle").textContent = entry.essayTitle;

    const myEval = getJudgeEval(entry);
    const pill = document.getElementById("essayStatusPill");
    if (myEval) {
      pill.textContent = `വിലയിരുത്തി (${myEval.total}/100)`;
      pill.classList.add("done");
    } else {
      pill.textContent = "വിലയിരുത്തൽ ബാക്കി";
      pill.classList.remove("done");
    }

    const bodyEl = document.getElementById("essayBody");
    if (entry.mode === "write") {
      bodyEl.textContent = entry.essayText || "";
    } else {
      let signedUrl = null;
      if (useSupabase() && entry.filePath) {
        bodyEl.innerHTML = `<div class="file-only-box">ഫയൽ ലിങ്ക് തയ്യാറാക്കുന്നു...</div>`;
        signedUrl = await fetchJudgeFileSignedUrl(entry.filePath);
      }
      bodyEl.innerHTML = `
        <div class="file-only-box">
          <div style="font-size:2rem;margin-bottom:0.4rem">📎</div>
          <strong>${escapeHtml(entry.fileName || "അപ്‌ലോഡ് ചെയ്ത ഫയൽ")}</strong>
          <p style="margin-top:0.6rem;color:var(--ink-subtle);font-size:0.88rem">
            ${
              signedUrl
                ? `<a href="${escapeHtml(signedUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">ഫയൽ തുറക്കുക / വായിക്കുക ↗</a>`
                : `ഫയൽ ലിങ്ക് ലഭ്യമല്ല. വീണ്ടും ലോഗിൻ ചെയ്ത് ശ്രമിക്കുക.`
            }
          </p>
        </div>`;
    }

    document.getElementById("scoringJudgeNote").textContent = `വിധികർത്താവ്: ${judgeName} (@${judgeUsername})`;
    buildCriteriaControls(myEval?.scores || {});
    document.getElementById("judgeStatus").value = myEval?.status || "reviewed";
    document.getElementById("judgeRemarks").value = myEval?.notes || "";

    const idx = allEntries.findIndex((e) => e.refId === activeRefId);
    document.getElementById("prevBtn").disabled = idx <= 0;
    document.getElementById("nextBtn").disabled = idx >= allEntries.length - 1;

    renderQueue();
    document.getElementById("readerPane").scrollTop = 0;
    document.getElementById("queueSidebar").classList.remove("open");
  }

  function recomputeLocalAggregate(entry) {
    const evals = entry.evaluations || {};
    const names = Object.keys(evals);
    if (!names.length) return;
    const avgScores = {};
    CFG.criteria.forEach((_, idx) => {
      avgScores[idx] = Math.round((names.reduce((s, n) => s + (Number(evals[n].scores?.[idx]) || 0), 0) / names.length) * 10) / 10;
    });
    const avgTotal = Math.round((names.reduce((s, n) => s + (Number(evals[n].total) || 0), 0) / names.length) * 10) / 10;
    const statuses = names.map((n) => evals[n].status);
    entry.scores = avgScores;
    entry.avgScore = avgTotal;
    entry.status = statuses.includes("shortlisted") ? "shortlisted" : statuses.every((s) => s === "rejected") ? "rejected" : "reviewed";
    entry.judgeNotes = names.map((n) => (evals[n].notes ? `${n}: ${evals[n].notes}` : "")).filter(Boolean).join(" | ");
    entry.evaluatedAt = new Date().toISOString();
  }

  async function saveCurrentEvaluation(moveNext) {
    const idx = allEntries.findIndex((e) => e.refId === activeRefId);
    if (idx === -1) return;

    const scores = {};
    CFG.criteria.forEach((c, cIdx) => {
      scores[cIdx] = Math.min(c.percent, Math.max(0, Number(document.getElementById(`num_${cIdx}`).value) || 0));
    });
    const total = calcTotal(scores);
    const status = document.getElementById("judgeStatus").value;
    const notes = document.getElementById("judgeRemarks").value.trim();
    const entry = allEntries[idx];

    try {
      if (useSupabase()) {
        const sb = window.SSB.getClient();
        const { data: savedTotal, error } = await sb.rpc("judge_save_evaluation", {
          p_token: sessionToken,
          p_essay_id: entry.dbId,
          p_clarity: scores[0],
          p_originality: scores[1],
          p_language: scores[2],
          p_structure: scores[3],
          p_status: status,
          p_notes: notes
        });
        if (error) {
          if (error.code === "28000" || String(error.message).includes("UNAUTHORIZED")) {
            forceLogout("സെഷൻ കാലാവധി കഴിഞ്ഞു. വീണ്ടും ലോഗിൻ ചെയ്യുക.");
            return;
          }
          throw error;
        }
        entry.myEval = {
          scores,
          total: savedTotal ?? total,
          status,
          notes,
          savedAt: new Date().toISOString()
        };
      } else {
        if (!entry.evaluations) entry.evaluations = {};
        entry.evaluations[judgeName] = { judgeName, scores, total, status, notes, savedAt: new Date().toISOString() };
        recomputeLocalAggregate(entry);
        saveLocalEntries();
      }

      renderProgress();
      showToast(`✓ മാർക്ക് സേവ് ചെയ്തു (${total}/100)`);

      const totalEssays = allEntries.length;
      const judgedEssays = allEntries.filter((e) => Boolean(getJudgeEval(e))).length;
      const allDone = totalEssays > 0 && judgedEssays === totalEssays;

      if (allDone) {
        openEssay(entry.refId);
        document.getElementById("completedCountText").textContent = `${judgedEssays} / ${totalEssays}`;
        document.getElementById("completionModal").classList.add("open");
      } else if (moveNext) {
        const nextUnjudged = allEntries.find((e, i) => i > idx && !getJudgeEval(e)) || allEntries.find((e) => !getJudgeEval(e));
        if (nextUnjudged) {
          openEssay(nextUnjudged.refId);
        } else {
          openEssay(entry.refId);
        }
      } else {
        openEssay(entry.refId);
      }
    } catch (err) {
      console.error(err);
      showToast("മാർക്ക് സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.");
    }
  }

  async function startWorkspace() {
    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("judgeApp").classList.remove("hidden");
    document.getElementById("judgeIdentity").textContent = `${CFG.organizer.ml} • വിധികർത്താവ്: ${judgeName}`;

    // ആദ്യം ഹോം പേജ് കാണിക്കുക, വർക്ക്സ്പേസ് മറച്ചുവെക്കുക
    document.querySelector(".workspace").classList.add("hidden");
    document.getElementById("judgeHome").classList.remove("hidden");

    try {
      const ok = await loadEntries();
      if (!ok) return;
    } catch (err) {
      console.error(err);
      showToast("പ്രബന്ധങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.");
      allEntries = [];
    }

    renderProgress();
    renderQueue();

    // ഹോം പേജിലെ എണ്ണം അപ്‌ഡേറ്റ് ചെയ്യുക
    const total = allEntries.length;
    const judged = allEntries.filter((e) => Boolean(getJudgeEval(e))).length;
    document.getElementById("homeGreeting").textContent = `സ്വാഗതം, ${judgeName}!`;
    document.getElementById("homeTotalCount").textContent = total;
    document.getElementById("homeDoneCount").textContent = judged;
    document.getElementById("homePendingCount").textContent = Math.max(0, total - judged);

    if (allEntries.length) {
      const firstUnjudged = allEntries.find((e) => !getJudgeEval(e)) || allEntries[0];
      openEssay(firstUnjudged.refId);
    } else {
      openEssay(null);
    }
  }

  function bindEvents() {
    document.getElementById("judgeLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("loginError");
      const btn = document.getElementById("judgeLoginBtn");
      errEl.textContent = "";

      const username = document.getElementById("judgeUsernameInput").value.trim().toLowerCase();
      const password = document.getElementById("judgePinInput").value;

      if (!username || !password) {
        errEl.textContent = "യൂസർനെയിമും പാസ്‌വേഡും നൽകുക.";
        return;
      }

      if (useSupabase()) {
        btn.disabled = true;
        try {
          const sb = window.SSB.getClient();
          const { data, error } = await sb.rpc("judge_login", {
            p_username: username,
            p_password: password
          });
          if (error) {
            errEl.textContent = "ലോഗിൻ ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു.";
            return;
          }
          if (!data || !data.token) {
            errEl.textContent = "യൂസർനെയിം അല്ലെങ്കിൽ പാസ്‌വേഡ് തെറ്റാണ്.";
            return;
          }
          sessionToken = data.token;
          judgeUsername = data.username;
          judgeName = data.display_name || data.username;
          sessionStorage.setItem(STORAGE_JUDGE_TOKEN, sessionToken);
          sessionStorage.setItem(STORAGE_JUDGE_INFO, JSON.stringify({ username: judgeUsername, displayName: judgeName }));
          startWorkspace();
        } finally {
          btn.disabled = false;
        }
      } else {
        if (password !== String(CFG.judgePin || "judge2027")) {
          errEl.textContent = "തെറ്റായ പാസ്‌വേഡ്! (Demo PIN: judge2027)";
          return;
        }
        sessionToken = "demo";
        judgeUsername = username;
        judgeName = username;
        sessionStorage.setItem(STORAGE_JUDGE_TOKEN, sessionToken);
        sessionStorage.setItem(STORAGE_JUDGE_INFO, JSON.stringify({ username: judgeUsername, displayName: judgeName }));
        startWorkspace();
      }
    });

    document.getElementById("togglePinBtn").addEventListener("click", () => {
      const inp = document.getElementById("judgePinInput");
      inp.type = inp.type === "password" ? "text" : "password";
    });

    document.getElementById("logoutBtn").addEventListener("click", async () => {
      if (useSupabase() && sessionToken) {
        await window.SSB.getClient().rpc("judge_logout", { p_token: sessionToken });
      }
      forceLogout("");
    });

    document.getElementById("queueToggleBtn").addEventListener("click", () => {
      document.getElementById("queueSidebar").classList.toggle("open");
    });

    document.querySelectorAll(".q-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        queueFilter = pill.dataset.qfilter;
        document.querySelectorAll(".q-pill").forEach((p) => p.classList.toggle("active", p === pill));
        renderQueue();
      });
    });

    document.getElementById("queueList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ref]");
      if (btn) openEssay(btn.dataset.ref);
    });

    document.getElementById("criteriaControls").addEventListener("input", (e) => {
      const idx = e.target.dataset.idx;
      if (idx === undefined) return;
      const max = CFG.criteria[Number(idx)].percent;
      const val = Math.min(max, Math.max(0, Number(e.target.value) || 0));
      document.getElementById(`num_${idx}`).value = val;
      document.getElementById(`rng_${idx}`).value = val;
      updateTotal();
    });

    document.getElementById("saveNextBtn").addEventListener("click", () => saveCurrentEvaluation(true));
    document.getElementById("saveOnlyBtn").addEventListener("click", () => saveCurrentEvaluation(false));

    document.getElementById("prevBtn").addEventListener("click", () => {
      const idx = allEntries.findIndex((e) => e.refId === activeRefId);
      if (idx > 0) openEssay(allEntries[idx - 1].refId);
    });
    document.getElementById("nextBtn").addEventListener("click", () => {
      const idx = allEntries.findIndex((e) => e.refId === activeRefId);
      if (idx !== -1 && idx < allEntries.length - 1) openEssay(allEntries[idx + 1].refId);
    });

    document.getElementById("refreshBtn").addEventListener("click", startWorkspace);

    document.getElementById("reviewAgainBtn").addEventListener("click", () => {
      document.getElementById("completionModal").classList.remove("open");
    });

    document.getElementById("completionLogoutBtn").addEventListener("click", () => {
      document.getElementById("completionModal").classList.remove("open");
      document.getElementById("logoutBtn").click();
    });

    document.getElementById("seeEssaysBtn").addEventListener("click", () => {
      document.getElementById("judgeHome").classList.add("hidden");
      document.querySelector(".workspace").classList.remove("hidden");
    });

  }

  async function init() {
    bindEvents();
    const savedToken = sessionStorage.getItem(STORAGE_JUDGE_TOKEN);
    const savedInfo = sessionStorage.getItem(STORAGE_JUDGE_INFO);
    if (!savedToken || !savedInfo) {
     document.getElementById("loginScreen").classList.remove("hidden");
     return;
    }

    if (useSupabase()) {
      const { data } = await window.SSB.getClient().rpc("judge_verify", { p_token: savedToken });
      if (data && data.username) {
        sessionToken = savedToken;
        judgeUsername = data.username;
        judgeName = data.display_name || data.username;
        startWorkspace();
      } else {
        forceLogout("");
      }
    } else {
      const parsed = JSON.parse(savedInfo);
      sessionToken = savedToken;
      judgeUsername = parsed.username;
      judgeName = parsed.displayName;
      startWorkspace();
    }
  }

  init();
})();
