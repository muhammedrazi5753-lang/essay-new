/**
 * SSF Da'wa Sector • Markaz Malik Deenar Parappalli
 * പ്രബന്ധ രചന മത്സരം — Participant Registration App
 * (Admin / Organizer dashboard will live on a separate page.)
 */

(function () {
  "use strict";

  const CFG = window.COMPETITION_CONFIG || COMPETITION_CONFIG;
  const STORAGE_ENTRIES_KEY = "essay_comp_ssf_entries_v1";
  const STORAGE_DRAFT_KEY = "essay_comp_ssf_draft_v1";
  const STORAGE_LANG_KEY = "essay_comp_ssf_lang_v1";

  let currentLang = localStorage.getItem(STORAGE_LANG_KEY) || "ml";
  let submissionMode = "write";
  let selectedFile = null;
  let lastRefId = "";
  let draftTimer = null;

  const I18N = {
    ml: {
      navTopic: "വിഷയം",
      navRules: "നിയമാവലി",
      navSchedule: "സമയക്രമം",
      navRegister: "സമർപ്പിക്കൂ",
      heroTitle: "പ്രബന്ധ രചന മത്സരം",
      heroDesc: "അറിവും ചിന്തയും തൂലികയിലൂടെ അടയാളപ്പെടുത്താം. നിങ്ങളുടെ മൗലിക രചന ഓൺലൈനായി സമർപ്പിക്കൂ.",
      ctaSubmit: "രജിസ്റ്റർ ചെയ്ത് സമർപ്പിക്കൂ",
      ctaRules: "നിയമാവലി കാണുക",
      countdownTitle: "സമർപ്പണം അവസാനിക്കാൻ",
      countdownClosed: "സമർപ്പണ സമയപരിധി അവസാനിച്ചു",
      cdDays: "ദിവസം",
      cdHours: "മണിക്കൂർ",
      cdMins: "മിനിറ്റ്",
      cdSecs: "സെക്കൻഡ്",
      featuredBadge: "പ്രബന്ധ വിഷയം",
      rulesEyebrow: "നിയമാവലി",
      rulesTitle: "മത്സര നിയമങ്ങളും മൂല്യനിർണ്ണയ മാനദണ്ഡങ്ങളും",
      rulesBoxTitle: "പ്രധാന നിയമങ്ങൾ",
      criteriaBoxTitle: "മൂല്യനിർണ്ണയ മാനദണ്ഡങ്ങൾ",
      scheduleEyebrow: "സമയക്രമം",
      scheduleTitle: "പ്രധാന തീയതികൾ",
      awardsBanner: "✦ മത്സരഫലത്തിന്റെ തീയതി പിന്നീട് അറിയിക്കുന്നതാണ്.",
      formEyebrow: "ഓൺലൈൻ സമർപ്പണം",
      formTitle: "പ്രബന്ധം സമർപ്പിക്കൂ",
      formStep1: "മത്സരാർത്ഥിയുടെ വിവരങ്ങൾ",
      formStep2: "പ്രബന്ധം",
      lblName: "പൂർണ്ണമായ പേര്",
      phName: "ഉദാ: മുഹമ്മദ്",
      lblAge: "ക്ലാസ് / വർഷം",
      phAge: "ഉദാ: ദഅ്‌വ 2-ാം വർഷം",
      lblPhone: "ഫോൺ / വാട്സ്ആപ്പ് നമ്പർ",
      lblEmail: "ഇമെയിൽ വിലാസം",
      lblInstitution: "സ്ഥാപനം / ദർസ് / കോളേജ്",
      phInstitution: "ഉദാ: മർകസ് മാലിക് ദീനാർ, പറപ്പള്ളി",
      lblDistrict: "ജില്ല / സ്ഥലം",
      phDistrict: "ഉദാ: കാസർഗോഡ്",
      lblEssayTitle: "പ്രബന്ധത്തിന്റെ തലക്കെട്ട്",
      phEssayTitle: "നിങ്ങളുടെ രചനയ്ക്ക് നൽകുന്ന തലക്കെട്ട്",
      modeWrite: "നേരിട്ട് ഇവിടെ എഴുതാം",
      modeUpload: "ഫയൽ അപ്‌ലോഡ് ചെയ്യാം",
      phEssayBody: "മലയാളത്തിൽ ഇവിടെ എഴുതുകയോ പേസ്റ്റ് ചെയ്യുകയോ ചെയ്യാം...",
      dropTitle: "ഫയൽ തിരഞ്ഞെടുക്കാൻ ക്ലിക്ക് ചെയ്യുക അല്ലെങ്കിൽ ഇവിടെ ഡ്രാഗ് ചെയ്ത് ഇടുക",
      dropSub: "PDF, DOC, DOCX, TXT (പരമാവധി 500 KB)",
      declarationText: "മുകളിൽ നൽകിയ നിയമാവലി ഞാൻ വായിച്ച് അംഗീകരിക്കുന്നു; ഇത് എന്റെ സ്വന്തം മൗലിക രചനയാണ്.",
      btnSubmitFinal: "പ്രബന്ധം സമർപ്പിക്കുക",
      btnSubmitting: "സമർപ്പിക്കുന്നു...",
      receiptHeading: "അപേക്ഷ വിജയകരമായി ലഭിച്ചു!",
      receiptSub: "ഭാവിയിലെ അന്വേഷണങ്ങൾക്കായി ഈ റഫറൻസ് ഐഡി സൂക്ഷിച്ചുവെക്കുക.",
      receiptIdLabel: "റഫറൻസ് ഐഡി (Reference ID)",
      btnCopyId: "ഐഡി കോപ്പി ചെയ്യൂ",
      btnPrintReceipt: "രസീത് പ്രിന്റ് ചെയ്യൂ",
      btnClose: "അടയ്ക്കുക",
      wordCountWord: "വാക്കുകൾ",
      draftSaved: "ഡ്രാഫ്റ്റ് സേവ് ചെയ്തു",
      copiedToast: "റഫറൻസ് ഐഡി കോപ്പി ചെയ്തു!",
      errRequired: "ദയവായി ഈ വിവരം പൂരിപ്പിക്കുക.",
      errPhone: "സാധുവായ ഒരു 10 അക്ക ഫോൺ നമ്പർ നൽകുക.",
      errEmail: "സാധുവായ ഒരു ഇമെയിൽ വിലാസം നൽകുക.",
      errDeclaration: "മുന്നോട്ട് പോകാൻ ഇത് അംഗീകരിക്കുക.",
      errFile: "ദയവായി PDF, DOC, DOCX അല്ലെങ്കിൽ TXT ഫയൽ അപ്‌ലോഡ് ചെയ്യുക.",
      errFileSize: "ഫയലിന്റെ വലുപ്പം 500 KB-ൽ കൂടരുത്.",
      errFileType: "PDF, DOC, DOCX, TXT ഫയലുകൾ മാത്രമേ സ്വീകരിക്കൂ.",
      errEssayEmpty: "ദയവായി നിങ്ങളുടെ പ്രബന്ധം എഴുതുക.",
      errWordMax: (max, actual) => `പരമാവധി ${max} വാക്കുകളേ പാടുള്ളൂ (ഇപ്പോൾ ${actual} വാക്കുകൾ).`,
      submitError: "സമർപ്പിക്കുന്നതിൽ പ്രശ്നം നേരിട്ടു. ദയവായി വീണ്ടും ശ്രമിക്കുക."
    },
    en: {
      navTopic: "Topic",
      navRules: "Rules",
      navSchedule: "Schedule",
      navRegister: "Submit",
      heroTitle: "Essay Writing Competition",
      heroDesc: "Express your knowledge and reflection through the written word. Submit your original essay online.",
      ctaSubmit: "Register & Submit",
      ctaRules: "View Rules",
      countdownTitle: "Submissions close in",
      countdownClosed: "Submissions are now closed",
      cdDays: "Days",
      cdHours: "Hours",
      cdMins: "Minutes",
      cdSecs: "Seconds",
      featuredBadge: "Official Topic",
      rulesEyebrow: "Rules & Guidelines",
      rulesTitle: "Competition Rules & Evaluation Criteria",
      rulesBoxTitle: "Rules",
      criteriaBoxTitle: "Evaluation Criteria",
      scheduleEyebrow: "Schedule",
      scheduleTitle: "Key Dates",
      awardsBanner: "✦ The result announcement date will be announced later.",
      formEyebrow: "Online Submission",
      formTitle: "Submit Your Essay",
      formStep1: "Participant Details",
      formStep2: "Essay",
      lblName: "Full Name",
      phName: "e.g. Muhammed Razi",
      lblAge: "Class / Year",
      phAge: "e.g. Da'wa 2nd Year",
      lblPhone: "Phone / WhatsApp Number",
      lblEmail: "Email Address",
      lblInstitution: "Institution / Dars / College",
      phInstitution: "e.g. Markaz Malik Deenar, Parappalli",
      lblDistrict: "District / Place",
      phDistrict: "e.g. Kasaragod",
      lblEssayTitle: "Essay Title",
      phEssayTitle: "Give your essay a title",
      modeWrite: "Write Directly Here",
      modeUpload: "Upload File",
      phEssayBody: "Write or paste your Malayalam essay here...",
      dropTitle: "Click to choose a file or drag and drop it here",
      dropSub: "PDF, DOC, DOCX, TXT (Max 500 KB)",
      declarationText: "I have read and agree to the rules above; this essay is my original work.",
      btnSubmitFinal: "Submit Essay",
      btnSubmitting: "Submitting...",
      receiptHeading: "Submission Received!",
      receiptSub: "Please save this Reference ID for future correspondence.",
      receiptIdLabel: "Reference ID",
      btnCopyId: "Copy ID",
      btnPrintReceipt: "Print Receipt",
      btnClose: "Close",
      wordCountWord: "words",
      draftSaved: "Draft auto-saved",
      copiedToast: "Reference ID copied!",
      errRequired: "This field is required.",
      errPhone: "Please enter a valid 10-digit phone number.",
      errEmail: "Please enter a valid email address.",
      errDeclaration: "Please accept this declaration to continue.",
      errFile: "Please upload a PDF, DOC, DOCX, or TXT file.",
      errFileSize: "File size must not exceed 500 KB.",
      errFileType: "Only PDF, DOC, DOCX, or TXT files are allowed.",
      errEssayEmpty: "Please enter your essay text.",
      errWordMax: (max, actual) => `Maximum limit is ${max} words (currently ${actual}).`,
      submitError: "Could not submit your entry. Please try again."
    }
  };

  function t(key) {
    return I18N[currentLang][key] ?? I18N.ml[key] ?? "";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function countWords(text) {
    const cleaned = (text || "").trim();
    return cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function renderBrandAndLabels() {
    const isMl = currentLang === "ml";
    document.documentElement.lang = isMl ? "ml" : "en";
    document.body.classList.toggle("lang-en", !isMl);

    document.getElementById("navOrganizer").textContent = isMl ? CFG.organizer.ml : CFG.organizer.en;
    document.getElementById("navSubtitle").textContent = isMl ? CFG.organizer.collegeMl : CFG.organizer.collegeEn;
    document.getElementById("heroEdition").textContent = `${CFG.organizer.ml} • ${isMl ? CFG.organizer.collegeMl : CFG.organizer.collegeEn}`;
    document.getElementById("heroTitle").textContent = t("heroTitle");
    document.getElementById("heroDesc").textContent = t("heroDesc");
    document.getElementById("footerBrand").textContent = CFG.organizer.ml;
    document.getElementById("footerTagline").textContent = `Annaba Students' Union • ${isMl ? CFG.organizer.collegeMl : CFG.organizer.collegeEn}`;
    document.getElementById("footerCopy").textContent = `© 2027 ${CFG.organizer.ml} • ${isMl ? CFG.organizer.collegeMl : CFG.organizer.collegeEn}`;

    document.getElementById("fullName").placeholder = t("phName");
    document.getElementById("ageOrClass").placeholder = t("phAge");
    document.getElementById("institution").placeholder = t("phInstitution");
    document.getElementById("district").placeholder = t("phDistrict");
    document.getElementById("essayTitle").placeholder = t("phEssayTitle");
    document.getElementById("essayText").placeholder = t("phEssayBody");

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && typeof I18N[currentLang][key] === "string") {
        el.textContent = I18N[currentLang][key];
      }
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === currentLang);
    });

    // Optional contact links in footer when added to config.js
    const footerLinks = document.getElementById("footerContactLinks");
    const extras = [];
    if (CFG.contact?.phoneDisplay) {
      extras.push(`<a href="tel:${escapeHtml(CFG.contact.phoneDisplay)}">${escapeHtml(CFG.contact.phoneDisplay)}</a>`);
    }
    if (CFG.contact?.whatsappNumber) {
      extras.push(`<a href="https://wa.me/${escapeHtml(CFG.contact.whatsappNumber)}" target="_blank" rel="noopener">WhatsApp</a>`);
    }
    if (CFG.contact?.email) {
      extras.push(`<a href="mailto:${escapeHtml(CFG.contact.email)}">${escapeHtml(CFG.contact.email)}</a>`);
    }
    footerLinks.innerHTML = [
      `<a href="#topic">${escapeHtml(t("navTopic"))}</a>`,
      `<a href="#rules">${escapeHtml(t("navRules"))}</a>`,
      `<a href="#submit">${escapeHtml(t("navRegister"))}</a>`,
      ...extras
    ].join("");
  }

  function renderFeaturedTopic() {
    const isMl = currentLang === "ml";
    document.getElementById("featuredTopicCard").innerHTML = `
      <div class="featured-topic-label">✦ ${escapeHtml(t("featuredBadge"))}</div>
      <h2 class="featured-topic-title">${escapeHtml(isMl ? CFG.topic.ml : `${CFG.topic.ml} — ${CFG.topic.en}`)}</h2>
      <div class="featured-specs">
        <span class="spec-pill">🌐 ${escapeHtml(isMl ? `ഭാഷ: ${CFG.essayLanguage.labelMl}` : `Language: ${CFG.essayLanguage.labelEn}`)}</span>
        <span class="spec-pill">📝 ${escapeHtml(isMl ? CFG.wordLimit.labelMl : CFG.wordLimit.labelEn)}</span>
        <span class="spec-pill">⏰ ${escapeHtml(isMl ? "21/01/2027 • 6:00 PM" : "21 Jan 2027 • 6:00 PM IST")}</span>
      </div>
    `;
  }

  function renderRulesAndCriteria() {
    const isMl = currentLang === "ml";
    document.getElementById("rulesList").innerHTML = CFG.rules
      .map(
        (r, i) => `
      <li>
        <span class="rule-num">${i + 1}</span>
        <span>${escapeHtml(isMl ? r.ml : r.en)}</span>
      </li>`
      )
      .join("");

    document.getElementById("criteriaList").innerHTML = CFG.criteria
      .map(
        (c) => `
      <div class="criteria-item">
        <div class="criteria-head">
          <span class="criteria-title">${escapeHtml(isMl ? c.labelMl : c.labelEn)}</span>
          <span class="criteria-pct">${c.percent}%</span>
        </div>
        <div class="criteria-bar">
          <div class="criteria-fill" data-width="${c.percent}%"></div>
        </div>
      </div>`
      )
      .join("");

    if (document.getElementById("criteriaCard")?.classList.contains("visible")) {
      animateCriteriaBars();
    }
  }

  function renderSchedule() {
    const isMl = currentLang === "ml";
    document.getElementById("scheduleRow").innerHTML = CFG.timeline
      .map(
        (item, i) => `
      <div class="schedule-card">
        <span class="schedule-step">0${i + 1}</span>
        <h3>${escapeHtml(isMl ? item.titleMl : item.titleEn)}</h3>
        <div class="schedule-date">${escapeHtml(isMl ? item.dateMl : item.dateEn)}</div>
      </div>`
      )
      .join("");
  }

  function animateCriteriaBars() {
    document.querySelectorAll(".criteria-fill").forEach((bar) => {
      bar.style.width = bar.dataset.width || "0%";
    });
  }

  function updateWordCounter() {
    const count = countWords(document.getElementById("essayText").value);
    const max = CFG.wordLimit.max;
    const badge = document.getElementById("wordCountBadge");
    badge.textContent = `${count} / ${max} ${t("wordCountWord")}`;
    badge.classList.remove("ok", "warn");
    if (count > 0) {
      badge.classList.add(count <= max ? "ok" : "warn");
    }
  }

  function renderAll() {
    renderBrandAndLabels();
    renderFeaturedTopic();
    renderRulesAndCriteria();
    renderSchedule();
    renderPrizes();
    updateWordCounter();
    updateCountdown();
  }

  function updateCountdown() {
    const target = new Date(CFG.deadlineISO).getTime();
    const diff = target - Date.now();
    if (isNaN(target) || diff <= 0) {
      document.getElementById("countdownGrid").innerHTML = `<span style="font-weight:700;color:var(--danger)">${escapeHtml(t("countdownClosed"))}</span>`;
      return;
    }
    const pad = (n) => String(n).padStart(2, "0");
    const dEl = document.getElementById("cdDays");
    if (!dEl) return;
    dEl.textContent = pad(Math.floor(diff / 86400000));
    document.getElementById("cdHours").textContent = pad(Math.floor((diff % 86400000) / 3600000));
    document.getElementById("cdMins").textContent = pad(Math.floor((diff % 3600000) / 60000));
    document.getElementById("cdSecs").textContent = pad(Math.floor((diff % 60000) / 1000));
  }

  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const payload = {
        essayTitle: document.getElementById("essayTitle").value,
        essayText: document.getElementById("essayText").value,
        savedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(payload));
      const status = document.getElementById("draftStatus");
      if (status && payload.essayText.trim()) {
        status.textContent = `✓ ${t("draftSaved")} (${payload.savedAt})`;
      }
    }, 500);
  }

  function restoreDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(STORAGE_DRAFT_KEY) || "null");
      if (!draft) return;
      if (draft.essayTitle) document.getElementById("essayTitle").value = draft.essayTitle;
      if (draft.essayText) {
        document.getElementById("essayText").value = draft.essayText;
        document.getElementById("draftStatus").textContent = `✓ ${t("draftSaved")} (${draft.savedAt || ""})`;
      }
      updateWordCounter();
    } catch {
      // ignore
    }
  }

  function setMode(mode) {
    submissionMode = mode;
    document.querySelectorAll(".mode-btn").forEach((b) => {
      const active = b.dataset.mode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("writePanel").classList.toggle("hidden", mode !== "write");
    document.getElementById("uploadPanel").classList.toggle("hidden", mode !== "upload");
    clearFieldError("essayText");
    clearFieldError("essayFile");
  }

  function handleFileSelected(file) {
    clearFieldError("essayFile");
    if (!file) return;
    const allowed = [".pdf", ".doc", ".docx", ".txt"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!allowed.includes(ext)) {
      setFieldError("essayFile", t("errFileType"));
      return;
    }
    if (file.size > 500 * 1024) {
      setFieldError("essayFile", t("errFileSize"));
      return;
    }
    selectedFile = file;
    const sizeText = file.size < 1024 * 1024 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    document.getElementById("filePreview").innerHTML = `
      <div class="file-chip">
        <span>📎 ${escapeHtml(file.name)} (${sizeText})</span>
        <button type="button" class="file-remove" id="removeFileBtn" aria-label="Remove file">✕</button>
      </div>`;
    document.getElementById("removeFileBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      selectedFile = null;
      document.getElementById("essayFile").value = "";
      document.getElementById("filePreview").innerHTML = "";
    });
  }

  function setFieldError(name, message) {
    const errEl = document.querySelector(`[data-err="${name}"]`);
    if (errEl) errEl.textContent = message;
    const field = document.querySelector(`[name="${name}"]`);
    if (field) field.classList.add("invalid");
  }

  function clearFieldError(name) {
    const errEl = document.querySelector(`[data-err="${name}"]`);
    if (errEl) errEl.textContent = "";
    const field = document.querySelector(`[name="${name}"]`);
    if (field) field.classList.remove("invalid");
  }

  function clearAllErrors() {
    document.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
    document.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
  }

  function generateRefId() {
    const year = new Date().getFullYear();
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 0, O, 1, I എന്നിവ ഒഴിവാക്കിയിട്ടുണ്ട്
    let randomPart = "";
    for (let i = 0; i < 6; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `SSF-${year}-${randomPart}`;
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    clearAllErrors();

    const fullName = document.getElementById("fullName").value.trim();
    const ageOrClass = document.getElementById("ageOrClass").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const email = document.getElementById("email").value.trim();
    const institution = document.getElementById("institution").value.trim();
    const district = document.getElementById("district").value.trim();
    const essayTitle = document.getElementById("essayTitle").value.trim();
    const essayText = document.getElementById("essayText").value.trim();
    const declaration = document.getElementById("declaration").checked;

    let valid = true;
    let firstInvalid = null;
    const mark = (name, msg) => {
      setFieldError(name, msg);
      if (!firstInvalid) firstInvalid = document.querySelector(`[name="${name}"]`) || document.getElementById("dropzone");
      valid = false;
    };

    if (!fullName) mark("fullName", t("errRequired"));
    if (!ageOrClass) mark("ageOrClass", t("errRequired"));
    if (phone.replace(/\D/g, "").length < 10) mark("phone", t("errPhone"));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) mark("email", t("errEmail"));
    if (!institution) mark("institution", t("errRequired"));
    if (!district) mark("district", t("errRequired"));
    if (!essayTitle) mark("essayTitle", t("errRequired"));

    if (submissionMode === "write") {
      const wc = countWords(essayText);
      if (!essayText) mark("essayText", t("errEssayEmpty"));
      else if (wc > CFG.wordLimit.max) mark("essayText", t("errWordMax")(CFG.wordLimit.max, wc));
    } else if (!selectedFile) {
      mark("essayFile", t("errFile"));
    }

    if (!declaration) mark("declaration", t("errDeclaration"));

    if (!valid) {
      firstInvalid?.scrollIntoView({ behavior: "smooth", block: "center" });
      firstInvalid?.focus?.();
      return;
    }

    const refId = generateRefId();
    const entry = {
      refId,
      submittedAt: new Date().toISOString(),
      fullName,
      ageOrClass,
      phone,
      email,
      institution,
      district,
      topicLabel: CFG.topic.ml,
      essayLang: CFG.essayLanguage.labelMl,
      essayTitle,
      mode: submissionMode,
      wordCount: submissionMode === "write" ? countWords(essayText) : null,
      essayText: submissionMode === "write" ? essayText : "",
      fileName: submissionMode === "upload" && selectedFile ? selectedFile.name : ""
    };

    const btn = document.getElementById("submitBtn");
    const btnSpan = btn.querySelector("span");
    btn.disabled = true;
    btnSpan.textContent = t("btnSubmitting");

    try {
      const sb = window.SSB && window.SSB.getClient();
       if (sb) {
  let saved = false;
  let attempts = 0;
  let uploadedPath = null;

  // പരമാവധി 3 തവണ പുതിയ ID വെച്ച് ശ്രമിക്കും
  while (!saved && attempts < 3) {
    attempts++;
    entry.refId = generateRefId(); // ഓരോ തവണയും പുതിയ ID
    uploadedPath = null;

    if (submissionMode === "upload" && selectedFile) {
      const ext = selectedFile.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "pdf";
      uploadedPath = `submissions/${entry.refId}.${ext}`;
      const { error: uploadErr } = await sb.storage
        .from("essay-files")
        .upload(uploadedPath, selectedFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: selectedFile.type || undefined
        });

      // ഫയൽ പേര് മുമ്പേ ഉണ്ടെങ്കിൽ അടുത്ത ലൂപ്പിലേക്ക് പോകും
      if (uploadErr && uploadErr.statusCode === "409") continue;
      if (uploadErr) throw uploadErr;
    }

    const { error: insertErr } = await sb.from("essays").insert({
      ref_id: entry.refId,
      full_name: entry.fullName,
      class_or_year: entry.ageOrClass,
      phone: entry.phone,
      email: entry.email,
      institution: entry.institution,
      district: entry.district,
      topic: entry.topicLabel,
      language: entry.essayLang,
      essay_title: entry.essayTitle,
      mode: entry.mode,
      word_count: entry.wordCount,
      essay_text: entry.mode === "write" ? entry.essayText : null,
      file_path: uploadedPath,
      file_name: entry.mode === "upload" && selectedFile ? `${entry.refId}.${selectedFile.name.split(".").pop().toLowerCase()}` : null,
      file_size: entry.mode === "upload" && selectedFile ? selectedFile.size : null
    });

    if (insertErr) {
      // അപ്‌ലോഡ് ചെയ്ത ഫയൽ മായ്ച്ചുകളയുക
      if (uploadedPath) {
        await sb.storage.from("essay-files").remove([uploadedPath]);
      }
      // 23505 എന്നാൽ 'ref_id' ഡ്യൂപ്ലിക്കേറ്റ് ആണെന്നാണ് അർത്ഥം
      if (insertErr.code === "23505") {
        continue; // പുതിയ ID ഉണ്ടാക്കി വീണ്ടും ശ്രമിക്കും
      }
      throw insertErr;
    }

    saved = true;
  }

  if (!saved) {
    throw new Error("Could not generate a unique Reference ID. Please try again.");
  }

    } else {
        // Demo Mode: persist locally until Supabase URL & key are added to config.js
        const entries = JSON.parse(localStorage.getItem(STORAGE_ENTRIES_KEY) || "[]");
        entries.unshift(entry);
        localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(entries));
      }

      localStorage.removeItem(STORAGE_DRAFT_KEY);
      document.getElementById("essayForm").reset();
      selectedFile = null;
      document.getElementById("filePreview").innerHTML = "";
      document.getElementById("draftStatus").textContent = "";
      updateWordCounter();
      showReceipt(entry);
    } catch (err) {
      console.error("Submission error:", err);
      showToast(t("submitError"));
    } finally {
      btn.disabled = false;
      btnSpan.textContent = t("btnSubmitFinal");
    }
  }

  function showReceipt(entry) {
    lastRefId = entry.refId;
    document.getElementById("receiptRefId").textContent = entry.refId;
    const isMl = currentLang === "ml";
    const rows = [
      [isMl ? "പേര്" : "Name", entry.fullName],
      [isMl ? "ക്ലാസ് / വർഷം" : "Class / Year", entry.ageOrClass],
      [isMl ? "സ്ഥാപനം" : "Institution", entry.institution],
      [isMl ? "തലക്കെട്ട്" : "Essay Title", entry.essayTitle],
      [isMl ? "സമർപ്പണം" : "Submission", entry.mode === "write" ? `${entry.wordCount} ${t("wordCountWord")}` : entry.fileName],
      [isMl ? "സമയം" : "Submitted At", new Date(entry.submittedAt).toLocaleString()]
    ];
    document.getElementById("receiptTable").innerHTML = rows
      .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
      .join("");
    openModal("receiptModal");
  }

  function openModal(id) {
    document.getElementById(id)?.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove("open");
    document.body.style.overflow = "";
  }

  function bindEvents() {
    window.addEventListener("scroll", () => {
      document.getElementById("siteHeader").classList.toggle("scrolled", window.scrollY > 12);
    });

    const menuToggle = document.getElementById("menuToggle");
    const mobileNav = document.getElementById("mobileNav");
    menuToggle.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.lang === currentLang) return;
        currentLang = btn.dataset.lang;
        localStorage.setItem(STORAGE_LANG_KEY, currentLang);
        renderAll();
      });
    });

    document.getElementById("essayTitle").addEventListener("input", scheduleDraftSave);
    document.getElementById("essayText").addEventListener("input", () => {
      updateWordCounter();
      clearFieldError("essayText");
      scheduleDraftSave();
    });

    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => setMode(btn.dataset.mode));
    });

    const dropzone = document.getElementById("dropzone");
    const fileInput = document.getElementById("essayFile");
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener("change", (e) => handleFileSelected(e.target.files[0]));
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      handleFileSelected(e.dataTransfer.files[0]);
    });

    document.getElementById("essayForm").addEventListener("submit", handleFormSubmit);

    document.getElementById("copyRefBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(lastRefId);
        showToast(t("copiedToast"));
      } catch {
        showToast(lastRefId);
      }
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.open").forEach((m) => closeModal(m.id));
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((ent) => {
          if (ent.isIntersecting) {
            ent.target.classList.add("visible");
            if (ent.target.id === "criteriaCard") animateCriteriaBars();
            observer.unobserve(ent.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  }

  async function loadDynamicSettings() {
    const sb = window.SSB && window.SSB.getClient();
    if (!sb) return;
    try {
      const { data, error } = await sb
        .from("competition_settings")
        .select("*")
        .eq("id", 1)
        .single();
      if (error || !data) return;

      if (data.topic_ml) CFG.topic.ml = data.topic_ml;
      if (data.topic_en) CFG.topic.en = data.topic_en;
      if (data.deadline_iso) CFG.deadlineISO = data.deadline_iso;
      if (data.word_limit_max) {
        CFG.wordLimit.max = Number(data.word_limit_max);
        CFG.wordLimit.labelMl = `പരമാവധി ${data.word_limit_max} വാക്കുകൾ`;
        CFG.wordLimit.labelEn = `Max ${data.word_limit_max} words`;
      }
      if (Array.isArray(data.rules) && data.rules.length) {
        CFG.rules = data.rules;
      }
    } catch {
      // എറർ വന്നാൽ config.js-ലെ ഡിഫോൾട്ട് വിവരങ്ങൾ തന്നെ കാണിക്കും
    }
  }

  renderAll();
  restoreDraft();
  bindEvents();
  setInterval(updateCountdown, 1000);
  loadDynamicSettings().then(() => renderAll());

  function renderPrizes() {
    const list = document.getElementById("prizesGrid");
    if (!list) return;
    const isMl = currentLang === "ml";
    document.getElementById("prizesTitle").textContent = isMl ? "സമ്മാനങ്ങൾ" : "Prizes";
    document.querySelector(".prizes-total").innerHTML = isMl
      ? "ആകെ <strong>₹6,000</strong> ക്യാഷ് പ്രൈസ്"
      : "<strong>₹6,000</strong> in total cash prizes";
    const prizes = [
      { place: 1, ml: "ഒന്നാം സ്ഥാനം", en: "First prize", amount: "₹3,000" },
      { place: 2, ml: "രണ്ടാം സ്ഥാനം", en: "Second prize", amount: "₹2,000" },
      { place: 3, ml: "മൂന്നാം സ്ഥാനം", en: "Third prize", amount: "₹1,000" }
    ];
    list.innerHTML = prizes.map((p) => `
      <li class="step step-${p.place}">
        <span class="step-amount">${p.amount}</span>
        <span class="step-label">${isMl ? p.ml : p.en}</span>
        <span class="step-block" aria-hidden="true">${p.place}</span>
      </li>`).join("");
  }

})();
