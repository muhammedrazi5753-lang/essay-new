/**
 * പ്രബന്ധ രചന മത്സരം - കേന്ദ്രീകൃത ക്രമീകരണ ഫയൽ
 * SSF Da'wa Sector • Markaz Malik Deenar Parappalli
 */

const COMPETITION_CONFIG = {
  organizer: {
    ml: "SSF Da'wa Sector",
    en: "SSF Da'wa Sector",
    collegeMl: "മർകസ് മാലിക് ദീനാർ, പറപ്പള്ളി",
    collegeEn: "Markaz Malik Deenar, Parappalli"
  },
  eventName: {
    ml: "പ്രബന്ധ രചന മത്സരം",
    en: "Essay Writing Competition"
  },
  deadlineISO: "2027-01-05T18:00:00+05:30",

  topic: {
    ml: "ഉലമ ആക്ടിവിസം",
    en: "Ulama Activism"
  },
  essayLanguage: {
    code: "ml",
    labelMl: "മലയാളം",
    labelEn: "Malayalam"
  },
  wordLimit: {
    max: 1000,
    labelMl: "പരമാവധി 1,000 വാക്കുകൾ",
    labelEn: "Max 1,000 Words"
  },

  // Supabase ക്രമീകരണങ്ങൾ (Project Settings -> API -> Project URL & Publishable Key)
  supabaseUrl: "https://lspcrrdorwwqcshmrpuj.supabase.co",
  supabaseAnonKey: "sb_publishable_7gDcpOrochXFre2KKOToSA_fc1qWANf",

  // Demo Mode ലോഗിൻ പിൻ (Supabase ബന്ധിപ്പിക്കുന്നതുവരെ മാത്രം ഉപയോഗിക്കുന്നു)
  adminPin: "2027",
  judgePin: "judge2027",

  // ബന്ധപ്പെടാനുള്ള വിവരങ്ങൾ (പിന്നീട് ചേർക്കാൻ)
  contact: {
    phoneDisplay: "",
    whatsappNumber: "",
    email: ""
  },

  // നിയമാവലി (ഇവിടെ മാത്രമേ നിയമങ്ങൾ പട്ടികപ്പെടുത്തിയിട്ടുള്ളൂ)
  rules: [
    {
      ml: "സമസ്തയുടെ ആദർശം അംഗീകരിക്കുന്ന ദഅ്‌വ / ശരീഅത്ത് / ദർസ് വിദ്യാർത്ഥികൾക്കാണ് അവസരം.",
      en: "Open exclusively to Da'wa / Shariah / Dars students upholding Samastha's ideology."
    },
    {
      ml: "രചന പൂർണ്ണമായും മൗലികമായിരിക്കണം; കോപ്പിയടി അനുവദനീയമല്ല.",
      en: "The essay must be strictly original; plagiarism is not allowed."
    },
    {
      ml: "AI ഉപയോഗിച്ച് തയ്യാറാക്കിയ രചനകൾ അയോഗ്യമാക്കപ്പെടാം.",
      en: "Essays prepared using AI tools may be disqualified."
    },
    {
      ml: "നിഷ്പക്ഷ മൂല്യനിർണ്ണയത്തിനായി പ്രബന്ധത്തിനുള്ളിൽ പേരോ സ്ഥാപനത്തിന്റെ പേരോ എഴുതരുത്.",
      en: "Do not include your name or institution inside the essay document."
    },
    {
      ml: "PDF, DOC, DOCX, TXT ഫയലായോ (കൈയെഴുത്ത് സ്കാൻ ഉൾപ്പെടെ, പരമാവധി 500 KB) നേരിട്ട് ടൈപ്പ് ചെയ്തോ സമർപ്പിക്കാം.",
      en: "Submit as PDF, DOC, DOCX, or TXT (neat handwritten scans accepted, max 500 KB) or type directly below."
    }
  ],

  // മൂല്യനിർണ്ണയ മാനദണ്ഡങ്ങൾ
  criteria: [
    {
      labelMl: "ആശയവ്യക്തതയും ആഴവും",
      labelEn: "Clarity & Depth of Thought",
      percent: 30
    },
    {
      labelMl: "മൗലികതയും ആധികാരികതയും",
      labelEn: "Originality & Authenticity",
      percent: 25
    },
    {
      labelMl: "ഭാഷാശുദ്ധിയും ശൈലിയും",
      labelEn: "Language Purity & Style",
      percent: 25
    },
    {
      labelMl: "ഘടനയും അവതരണവും",
      labelEn: "Structure & Presentation",
      percent: 20
    }
  ],

  // പ്രധാന തീയതികൾ
  timeline: [
    {
      dateMl: "ഇപ്പോൾ തുറന്നിരിക്കുന്നു",
      dateEn: "Open Now",
      titleMl: "രജിസ്ട്രേഷനും സമർപ്പണവും",
      titleEn: "Registrations & Submissions"
    },
    {
      dateMl: "21/01/2027 • 6:00 PM",
      dateEn: "21 Jan 2027 • 6:00 PM",
      titleMl: "അവസാന തീയതി",
      titleEn: "Submission Deadline"
    },
    {
      dateMl: "പിന്നീട് അറിയിക്കും",
      dateEn: "To Be Announced",
      titleMl: "ഫലപ്രഖ്യാപനം",
      titleEn: "Results Announcement"
    }
  ]
};
