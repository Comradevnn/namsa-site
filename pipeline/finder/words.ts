// The words the facts step looks for, in English and Malay. Each comment says what a match proves; what a match
// means for the page is decided in facts.ts. Texts are folded first (see `fold`), and every gap has a limit so a
// very long line can't slow a pattern down.

const re = (source: string) => new RegExp(source, "i");

/** Straight quotes, plain hyphens and single spaces, for matching only: the quote keeps the page's own characters. */
export const fold = (s: string) =>
  s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();

// ---- Language -------------------------------------------------------------------------------------------------

/** Common small words of Malay: two or more in a sentence prove it is Malay. */
export const MALAY_WORDS = /\b(?:yang|dan|untuk|bagi|adalah|hendaklah|mestilah|dengan|kepada|daripada|dalam|tidak|akan|atau|pada|telah|oleh|pemohon|permohonan|pelajar|pengajian|warganegara|tarikh|syarat|bayaran|sekurang|melebihi|hingga|boleh|beragama|berumur|biasiswa|pinjaman|yuran|elaun|bermastautin|kelahiran|mempunyai|ijazah|tahun|luar negara|sedang|terbuka|tutup|sebelum|bulan|negeri|layak|tawaran|keputusan)\b/gi;

/** A number, in figures or in words. */
const NUMBER = String.raw`(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|eighteen|twenty|thirty|sixty|satu|dua|tiga|empat|lima|enam|lapan|sepuluh)`;

// ---- Who: Malaysians ------------------------------------------------------------------------------------------

/** Malaysian people, in English. "Malaysian university" and "non-Malaysian" are not. */
const MALAYSIANS = String.raw`(?<!\bnon[\s-]?)\b(?:Malaysians\b|Malaysian\s+(?:citizens?|nationals?|citizenship|students?|undergraduates?|graduates?|youths?|applicants?|candidates?|scholars|bumiputeras?|IC\s+holders?)\b(?!\s+(?:association|society|council|office|department|union))|(?:citizens?|nationals?)(?:\s+(?:or|and)\s+permanent\s+residents?)?\s+of\s+(?:[^.;:]{0,120}?,\s*(?:(?:and|or)\s+)?)?Malaysia\b)`;
/** The same people, in Malay. */
const RAKYAT = String.raw`(?<!\bbukan[\s-])\b(?:(?:rakyat|warganegara|warga\s+negara|pelajar(?:-pelajar)?|belia|mahasiswa|anak|graduan|calon|pemohon)\s+Malaysia\b(?!\s+(?:di\s+)?(?:antarabangsa))|warganegara\b(?=\s*(?:malaysia\b|[.;,(]|$)))`;
/** The sentence names Malaysian people. */
export const NAMES_MALAYSIANS = re(`${MALAYSIANS}|${RAKYAT}`);

const ADJECTIVES = String.raw`(?:(?:all|any|only|the|young|bright|outstanding|deserving|eligible|qualified|talented|current|full-time|both)\s+){0,4}`;
/** What opens a list item about the applicant: "Be a", "Must be", "Applicants must be". */
const APPLICANT_IS = String.raw`(?:(?:the\s+|all\s+)?(?:applicants?|candidates?|students?|you|scholars?|participants?|nominees?|interns?)\s+)?(?:(?:must|should|need(?:s)?\s+to|ha(?:ve|s)\s+to|required\s+to|shall)\s+)?(?:be\s+|is\s+|are\s+|hold\s+|have\s+)?`;
/** A whole list item that says no more than "Malaysian citizen" (and limits on it): proves a yes only in a list of who may apply. */
export const ITEM_MALAYSIAN = [
  re(String.raw`^${APPLICANT_IS}(?:an?\s+)?${ADJECTIVES}(?:${MALAYSIANS}|Malaysian(?=\s*(?:[.;,(]|$|and\b|aged\b|by\b|with\b)))(?:\s*[,(]?\s*(?:and|or|with|who|aged|by|holding|residing|below|between|from|currently|pursuing|studying|enrolled|undertaking|undergoing|abroad|overseas|in|at|\().{0,140})?\s*[.;,)]*(?:\s*(?:and|or|&))?$`),
  re(String.raw`^(?:citizenship|nationality)\s*:?\s*(?:Malaysian?|Malaysian\s+citizens?)(?:\s+only)?\s*[.;]?$`),
  re(String.raw`^(?:(?:beragama\s+islam|bumiputera|muslim)\s*(?:,|dan|&)\s*)?(?:(?:pemohon|calon|pelajar)[^.;:]{0,40}?\b(?:adalah|mestilah|hendaklah|merupakan|ialah|perlu)\s+(?:terdiri\s+daripada\s+|seorang\s+)?)?${RAKYAT}(?:\s+malaysia)?(?:\s*[,(]?\s*(?:dan|atau|yang|serta|sedang|di|berumur|beragama|berketurunan|keturunan|bumiputera|sahaja|\().{0,140})?\s*[.;,)]*(?:\s*(?:dan|atau))?$`),
  re(String.raw`^(?:kewarganegaraan|warganegara)\s*:\s*(?:warganegara\s+)?malaysia\s*[.;]?$`),
];
/** A whole sentence that says Malaysians may, or must be the ones to, apply. */
export const SENTENCE_MALAYSIAN = [
  re(String.raw`\b(?:applicants?|candidates?|students?|you|participants?|nominees?|interns?)\s+(?:must|should|need\s+to|ha(?:ve|s)\s+to|are\s+required\s+to|shall)\s+(?:all\s+)?be\s+(?:an?\s+)?${ADJECTIVES}${MALAYSIANS}`),
  re(String.raw`\b(?:is|are|now)?\s*(?:open|available|offered|eligible|opened)\s+(?:only\s+|exclusively\s+)?(?:to|for)\s+[^.;:]{0,60}?${MALAYSIANS}`),
  re(String.raw`${MALAYSIANS}[^.;:]{0,140}?\b(?:(?:may|can)\s+(?:now\s+)?(?:apply|participate|join|enrol?l)\b|(?:are|is)\s+(?:eligible|encouraged|invited|welcomed?)(?:\s+to\s+(?:apply|participate|join|enrol?l|be\s+considered)|\s+for\s+(?:this|the|our)\b|\s*[.;,!]|\s*$))`),
  re(String.raw`\b(?:terbuka|dibuka|ditawarkan|diperuntukkan)\s+(?:hanya\s+)?(?:kepada|untuk|bagi)\s+[^.;:]{0,60}?${RAKYAT}`),
  re(String.raw`${RAKYAT}[^.;:]{0,120}?\b(?:layak|boleh|dipelawa|digalakkan|dijemput|dialu-alukan)\s+(?:untuk\s+)?(?:memohon|mohon|menyertai|mendaftar)\b`),
  re(String.raw`\b(?:pemohon|calon)\b[^.;:]{0,30}\b(?:mestilah|hendaklah|adalah|perlu)\s+(?:merupakan\s+|terdiri\s+daripada\s+|seorang\s+)?${RAKYAT}`),
];
/** A no, an exception, a question, a condition or another time in the sentence itself: it proves no yes. */
export const SPOILS_YES = /\?\s*$|\b(?:not|cannot|never|no|nor|neither|except|excluding|unless|other than|if|whether|until|was|were|had|used to|previous(?:ly)?|formerly|last year|in the past|closed|will be|would|hope|plans?|some|certain|tidak|tak|bukan|tiada|kecuali|selain|jika|sekiranya|sama ada|belum|tanpa|ditutup|pernah|dahulu|bakal|kebanyakan|sebahagian)\b|n't\b/i;
/** Someone beside the student: a guarantor or a parent being Malaysian says nothing about the applicant. */
export const NOT_THE_STUDENT = /\b(?:guarantors?|parents?|father|mother|spouses?|guardians?|employers?|mentors?|suret(?:y|ies)|referees?|compan(?:y|ies)|shareholders?|directors?|supervisors?|team leaders?|penjamin|ibu|bapa|waris|penjaga|pasangan|(?<!amerika\s)syarikat|majikan|suami|isteri)\b/i;
export const THE_STUDENT = /\b(?:pemohon|calon|applicants?|candidates?)\b/i;
/** Malaysians are turned away in so many words. */
export const SHUTS_OUT_MALAYSIANS = [
  re(String.raw`\b(?:not|no\s+longer)\s+(?:currently\s+)?(?:open|available|offered)\s+to\b[^.;:]{0,40}?${MALAYSIANS}`),
  re(String.raw`${MALAYSIANS}[^.;:]{0,60}?\b(?:(?:are|is)\s+(?:not\s+eligible|ineligible)|(?:cannot|may\s+not)\s+(?:apply|participate|join))\b`),
  re(String.raw`\btidak\s+(?:terbuka|dibuka|ditawarkan)\s+(?:kepada|untuk|bagi)\b[^.;:]{0,40}?${RAKYAT}`),
  re(String.raw`${RAKYAT}[^.;:]{0,60}?\btidak\s+(?:layak|boleh|dibenarkan)\b`),
  re(String.raw`\b(?:only|exclusively)\b[^.;:]{0,30}\b(?:non-?\s?Malaysians?|foreigners?|foreign\s+(?:nationals?|students?|citizens?))\b|\b(?:must|should)\s+(?:not\s+be\s+(?:an?\s+)?(?:Malaysian|citizens?\s+of\s+Malaysia)|be\s+(?:an?\s+)?(?:non-?\s?Malaysian|foreign\s+(?:national|citizen)))`),
  re(String.raw`\b(?:hanya|khas)\b[^.;:]{0,40}\bbukan\s+warganegara\b|\bbukan\s+warganegara(?:\s+malaysia)?\s+sahaja\b`),
];

// ---- What takes a yes back ------------------------------------------------------------------------------------

/** Study abroad is named as allowed: "dalam atau luar negara", "locally and globally". */
export const STUDY_ABROAD_OK = /\bdalam\b.{0,25}\b(?:atau|dan|mahupun|serta|\/)\s*(?:di\s+)?(?:ke\s+)?luar\s+negara\b|\bdalam\s*\/\s*luar\s+negara\b|\bluar\s+(?:atau|dan)\s+dalam\s+negara\b|\blocal(?:ly)?\s*(?:,|and|or|and\/or|\/|&|as well as)\s*(?:overseas|abroad|global(?:ly)?|international(?:ly)?|foreign)\b|\b(?:overseas|abroad|foreign)\s*(?:and|or|\/)\s*local\b|\b(?:in\s+)?malaysia\s+(?:or|and|and\/or)\s+(?:overseas|abroad)\b|\btempatan\b.{0,40}\b(?:luar negara|dunia|antarabangsa)\b|\b(?:study|studies|studying|pengajian|belajar|degrees?|universit(?:y|ies)|universiti|ipt)\b.{0,40}\b(?:overseas|abroad|luar negara|in the (?:united states|u\.?s\.?))\b|\b(?:top|leading|overseas|foreign|approved)\s+universities\s+(?:abroad|around the world|worldwide|overseas)\b/i;
/** "Dalam atau luar negara" said of sponsors, not of where to study: it proves nothing about the place. */
export const OF_SPONSORS = /\b(?:organisasi|organi[sz]ations?|agensi|agenc(?:y|ies)|badan|penaja(?:an)?|sponsors?|(?<!amerika\s)syarikat|compan(?:y|ies))\b/i;
/** A college's or university's own site in Malaysia: its scholarships are for studying there. */
export const MALAYSIAN_CAMPUS = /\.edu\.my$/;
/** Who or what an offer is for, so a sentence naming a place of study limits the offer. */
export const OFFER_FOR = /\b(?:permohonan|pemohon|tawaran|applicants?|candidates?|scholarships?|students?|biasiswa|pelajar|open)\b/i;
/** The place of study is in Malaysia. */
export const STUDY_LOCAL = /\b(?:di\s+)?dalam\s+negara\b|\b(?:ipt|ipta|ipts|ua|universiti|institusi(?:\s+pengajian\s+tinggi)?(?:\s+(?:awam|swasta))?|pengajian\s+tinggi)\b.{0,40}\btempatan\b|\bipt[as]\b|\blocal(?:\s+(?:public|private|higher|tertiary|learning|education(?:al)?|or|and|and\/or|\/)){0,5}\s+(?:universit(?:y|ies)|institutions?|colleges?|campus(?:es)?|ipts?)\b|\b(?:universit(?:y|ies)|institutions?|colleges?|campus(?:es)?|programmes?|degrees?|diploma|stud(?:y|ies|ying)|enrolled|course)\b.{0,60}\b(?:in|within)\s+malaysia\b|\bmalaysian\s+(?:(?:public|private|higher|learning|education(?:al)?|local)\s+){0,4}(?:universit(?:y|ies)|institutions?|colleges?|campus(?:es)?)\b|\bmqa[\s-](?:accredited|recogni[sz]ed|approved)\b|\bpublic\s+universit(?:y|ies)\s+(?:or|and)\s+private\s+universit(?:y|ies)\b/i;
/** On a Malaysian site, "public universities" are the ones in Malaysia. */
export const STUDY_LOCAL_THERE = /\b(?:public|private)\s+(?:(?:and|or|\/)\s+(?:public|private)\s+)?(?:universit(?:y|ies)|higher\s+(?:learning|education)\s+institutions?|institutions?\s+of\s+higher)\b/i;
/** The name of a university in Malaysia. A list of these and no word of studying abroad means the offer is for them. */
export const MALAYSIAN_UNIVERSITY = /\buniversiti\s+(?:malaya|kebangsaan|putra|sains|teknologi|utara|islam|pendidikan|malaysia|tun|tunku|tenaga|kuala|teknikal|pertahanan|sultan)\b|\buniversit(?:y|i)\s+(?:of\s+)?[\w\s]{0,20}\bmalaysia\b|\b(?:monash|nottingham|sunway|taylor's|ucsi|inti|help|heriot-watt)\b.{0,20}\b(?:universit|malaysia)/i;
/** The sentence is a rule on where to study, not a page's menu or a story. */
export const ABOUT_STUDYING = /\b(?:stud(?:y|ies|ying|ents?)|pursu\w+|enrol\w*|admi(?:t|ssion)\w*|offer\w*|accept\w*|sponsor\w*|scholar\w*|eligib\w*|appl\w+|open|must|only|courses?|degrees?|programmes?|undergraduates?|candidates?|mengikuti|melanjutkan|pengajian|pelajar|pemohon|permohonan|tajaan|kursus|hanya|sahaja|mendapat|ditawar\w*|terbuka|menerima)\b/i;
/** The limit is said to be one: "only", "hanya", "must". It stands even when studying abroad is named elsewhere. */
export const ONLY = /\b(?:only|solely|exclusively|must|hanya|sahaja|mestilah|hendaklah|wajib|tidak boleh)\b/i;
/** Students who have already started are turned away (read with TURNS_AWAY, or in a list of who is not eligible). */
export const ALREADY_STARTED = /\b(?:have|has|having|are|is|already|currently)\s+(?:\w+\s+){0,2}?(?:commenced|started|begun|enrol?led|registered|matriculated|pursuing|studying|undergoing)\b|\b(?:commenced|started|begun)\s+(?:their|a|the)\b|\b(?:sedang|telah|sudah)\s+(?:mengikuti|memulakan|mendaftar|berdaftar|melanjutkan|menuntut|belajar)\b/i;
const EXAMS = String.raw`(?:spm|stpm|stam|uec|igcse|o-?\s?levels?|a-?\s?levels?|matriculation|matrikulasi|foundation|asasi|pre-?university|high[\s-]school|secondary[\s-]school|sekolah(?:\s+menengah)?|sijil\s+pelajaran)`;
const STUDIES = String.raw`(?:stud(?:y|ies)|degrees?|courses?|programmes?|programs?|universit(?:y|ies)|colleges?|undergraduate|first\s+year|semester|pengajian|kursus|ijazah|universiti|ipt)`;
/** The applicant must not have started: "have not begun their degree", "yet to enrol", "belum mendaftar". */
export const NOT_STARTED = [
  re(String.raw`\b(?:not|never|n't)\b(?:\s+(?:yet|already|have|be|been|currently|previously)){0,4}\s+(?:start(?:ed)?|commenced?|beg[iu]n|enrol?l(?:ed)?|registered|matriculated|pursuing|studying|undergoing)\b(?:[^.;:]{0,60}\b${STUDIES}\b|\s*[.;,]?$|\s+(?:yet|at\s+the\s+time)\b)`),
  re(String.raw`\byet\s+to\s+(?:start|commence|begin|enrol?l|register|matriculate|embark)\b`),
  re(String.raw`\b(?:before|prior\s+to)\s+(?:starting|commencing|beginning|enrol?ling|the\s+(?:start|commencement)\s+of)\b[^.;:]{0,40}\b${STUDIES}\b`),
  re(String.raw`\bbelum\s+(?:lagi\s+|pernah\s+)?(?:memulakan|mula|bermula|mendaftar|berdaftar|mengikuti|melanjutkan|belajar)\b`),
  re(String.raw`\b(?:tidak|bukan)\s+(?:sedang\s+|pernah\s+|telah\s+)?(?:mengikuti|memulakan|menuntut|berdaftar|belajar)\b[^.;:]{0,40}\b${STUDIES}\b`),
  re(String.raw`\bsebelum\s+(?:memulakan|mendaftar|bermula)\b[^.;:]{0,40}\b${STUDIES}\b`),
];
/** Straight from school, with or without a year between the words: "SPM 2026 leavers", "lepasan SPM tahun 2026". */
export const SCHOOL_LEAVERS = [
  re(String.raw`\b${EXAMS}\b[^.;:]{0,30}\b(?:leavers?|candidates?|graduates?|holders\s+only)\b`),
  re(String.raw`\b(?:lepasan|calon|pelajar\s+tamat)\s+(?:\w+\s+){0,3}?${EXAMS}\b`),
  re(String.raw`\b(?:spm|stpm|stam|uec|igcse)\s+(?:(?:tahun|year|examinations?|exams?|results|in|pada|of)\s+){0,3}20\d\d\b|\b20\d\d\s+(?:spm|stpm|stam|uec|igcse)\b`),
  re(String.raw`\b(?:sat|sitting|sit|taken|took|menduduki)\s+(?:for\s+)?(?:the\s+|their\s+|peperiksaan\s+)*${EXAMS}\b`),
  /\bschool[\s-]leavers?\b|(?:^|\b(?:students?|pupils?|pelajar|murid)\s+(?:in\s+|of\s+)?)(?:form|tingkatan)\s+(?:[1-6]|one|two|three|four|five|six|satu|dua|tiga|empat|lima|enam)\b/i,
];
/** About to begin: "about to start a degree", "applicants starting first year", "bakal pelajar", "akan memulakan pengajian". */
export const ABOUT_TO_START = /\b(?:stud(?:y|ies)|degrees?|courses?|programmes?)\s+(?:must|should|has\s+to)\s+(?:begin|start|commence)\b|\bpengajian\s+(?:mesti|mestilah|hendaklah|perlu)\s+bermula\b/i;
/** The same said of the people. */
export const PEOPLE_ABOUT_TO_START =
  /\b(?:about|due|planning|preparing)\s+to\s+(?:start|begin|commence|enter|enrol?l)\b|\bentrants?\b|\b(?:bakal\s+(?:pelajar|penuntut|mahasiswa|siswa)|(?:akan|bakal)\s+(?:memulakan|mendaftar))\b|\b(?:freshm[ae]n|students?|applicants?|candidates?|those)\s+(?:who\s+(?:are|will\s+be)\s+)?(?:entering|starting|beginning|commencing)\b|\bwill\s+(?:be\s+)?(?:start|begin|commenc|enter)(?:e|ing)?\s+(?:the\s+|their\s+|a\s+)?(?:first|stud|degree|universit|undergraduate)|\bno\s+students?\s+already\b|\b(?:enrol\w*|regist\w+|enter\w*|stud\w+|universit\w+|admi\w+)\b.{0,40}\bfor\s+the\s+first\s+time\b|\bfirst[\s-]time\s+(?:students?|undergraduates?|enrol\w+|admissions?|university)\b|\bnew(?:ly)?[\s-]+(?:enrol\w+|admitted|registered|intakes?|entrants?|students?)\b|\b(?:kemasukan|pengambilan)\s+(?:baha?ru|pertama)\b|\b(?:mendaftar|berdaftar|masuk|pengajian)\b.{0,30}\bkali\s+pertama\b|\bpelajar\s+baha?ru\b/i;
/** The same line lets in those who have begun: "commencing or currently undergoing". */
export const OR_STARTED = /\b(?:currently|already\s+(?:enrolled|studying|started)|undergoing|sedang|atau\s+telah|or\s+(?:in|continuing))\b/i;
/** A job the applicant must already have in Malaysia: someone studying in the US can't. No place named proves nothing here. */
export const WORKS_THERE = [
  /\b(?:employed|working|in\s+(?:full-time\s+|permanent\s+)?employment|serving|employees?|staff)\b[^.;:]{0,50}\b(?:in|within|by|of|with|for)\s+(?:a\s+|an\s+|any\s+|the\s+)?(?:malaysian?\b|(?:their|your|his|her)\s+home\s+countr)/i,
  /\b(?:civil|public|government)[\s-](?:servants?|service\s+(?:officers?|employees?|staff)|officers?|employees?|staff)\b|\bpublic[\s-]sector\s+(?:employees?|staff|workers?)\b|\bin[\s-]service\s+(?:teachers?|officers?)\b/i,
  /\b(?:penjawat|kakitangan|pegawai|anggota)\s+(?:(?:perkhidmatan|perkhidmatan\s+)?\s*awam|kerajaan|tetap)\b|\bperkhidmatan\s+awam\b|\b(?:sedang|masih)\s+berkhidmat\b|\bbekerja\b[^.;:]{0,40}\bdi\s+(?:dalam\s+)?(?:malaysia|negara\s+ini)\b|\bdisahkan\s+dalam\s+(?:jawatan|perkhidmatan)\b|\bguru\s+(?:terlatih|siswazah|sandaran|kpm)\b/i,
  // One employer's people, or their children; teachers, soldiers and police; working adults.
  /\b(?:employees?|staff|workers|members)\s+(?:and\s+\w+\s+)?(?:of|at)\b|\b(?:kakitangan|pekerja|ahli)\s+(?!keluarga\b)[\p{L}]+|\b(?:employees?|staff|kakitangan|pekerja)'?s?'?\s+(?:children|sons?|daughters?|dependants?)\b|\bchildren\s+of\b.{0,60}\b(?:employees?|staff|members)\b|\bserving\s+\w+\b|\barmed\s+forces\b|\bangkatan\s+tentera\b|\bworking\s+(?:adults?|professionals?)\b|\bbekerja\s+(?:dengan|di|sebagai)\b/iu,
];
/** Work afterwards, work hoped for, or work as one way in among others: not a job the applicant must hold now. */
export const NOT_A_JOB_NOW = /\b(?:not|bukan|tidak|after|upon|willing|return\w*|selepas|setelah|bersedia|interested|keen|looking|hop(?:e|ing)|berminat|experience|pengalaman|right|authori[sz]\w+|abroad|overseas|luar\s+negara|(?:or|and|atau|dan)\s+(?:\w+\s+)?(?:students?|undergraduates?|pelajar|orang\s+awam|public))\b/i;
/** Kinds of college found in Malaysia. The English names mean that only when the offer is for Malaysians. */
export const LOCAL_KIND = /\b(?:kolej|institut|pusat)\s+(?:matrikulasi|komuniti|vokasional|tingkatan|mara|profesional|poly\w*|latihan|pendidikan\s+guru|kemahiran|asasi)\b|\bpoliteknik\b|\bipg\b|\bipt[as]\b|\bmrsm\b|\buitm\b|\bgiatmara\b|\bprogram\s+matrikulasi\b|\b(?:universiti|institusi|kolej)\s+(?:pengajian\s+tinggi\s+)?(?:awam|swasta)\b/i;
export const LOCAL_KIND_THERE = /\b(?:polytechnics?|tvet|(?:community|matriculation|vocational)\s+colleges?|matriculation\s+(?:programmes?|centres?|students?)|teacher\s+(?:training|education)\s+(?:institutes?|colleges?)|form\s+(?:six|6))\b/i;
/** Some of the study is at the giver's own campus. */
export const OWN_CAMPUS = /\b(?:at|on|in)\s+(?:our|the\s+(?:foundation|college|university)'s)\s+(?:\w+\s+)?(?:campus(?:es)?|college|university)\b|\bdi\s+(?:kampus|kolej|universiti)\s+kami\b/i;
/** The applicant is, or will be, at that place. */
export const AT_THAT_PLACE = /\b(?:enrolled|studying|students?|undergraduates?|pursuing|undergoing|attending|admitted|offers?|registered|menuntut|belajar|pelajar|mengikuti|berdaftar|melanjutkan|mendaftar|penuntut|siswa|mahasiswa|pengajian|tawaran|terbuka|open)\b/i;
/** They were there before: a result to show, not a place to be. */
export const WAS_THERE = /\b(?:completed|graduated|graduates?|obtained|holders?|leavers?|c?gpa|pngk|equivalent|lulusan|lepasan|tamat|memiliki|setaraf|memperoleh\w*)\b/i;
/** The programme itself is off, for now or for good. */
const OFFER = String.raw`(?:program(?:me)?s?|scholarships?|awards?|schemes?|fellowships?|internships?|bursar(?:y|ies)|grants?|loans?|offers?|intakes?|applications?|biasiswa|dermasiswa|skim|tawaran|pinjaman|bantuan|permohonan|pengambilan|inisiatif)`;
export const PROGRAMME_OFF = [
  re(String.raw`\b${OFFER}\b[^.;:]{0,80}\b(?:suspended|discontinued|paused|cancell?ed|postponed|deferred|on\s+(?:hold|hiatus|pause)|terminated|withdrawn|abolished|ended|ceased|no\s+longer\s+(?:\w+\s+)?(?:offered|available|running|run|open|active|accepting|awarded)|(?:will\s+not|won't)\s+(?:be\s+)?(?:offered|held|run|running|open|available|awarded|proceed|take\s+place)|(?:is|are)\s+not\s+(?:being\s+|currently\s+)?(?:offered|running|run|available|awarded)(?:\s+(?:this|in|for\s+20|until|at\s+(?:this|the))\b|\s*[.,;]|$))`),
  re(String.raw`\b${OFFER}\b[^.;:]{0,80}\b(?:ditangguhkan|digantung|dibatalkan|dihentikan|diberhentikan|dimansuhkan|ditamatkan|tidak\s+(?:lagi|akan)\s+(?:di\w+|tersedia)|telah\s+(?:tamat|berakhir))\b`),
  re(String.raw`\b(?:no\s+longer\s+(?:offer|run|award|provide)s?|(?:suspended|discontinued|paused|cancell?ed|stopped)|(?:tidak\s+lagi\s+menawarkan|menangguhkan|menghentikan|membatalkan))\b[^.;:]{0,30}\b${OFFER}\b`),
  re(String.raw`\b(?:no|tiada)\s+(?:new\s+|further\s+)?(?:intakes?|applications?|awards?|pengambilan|tawaran|permohonan)\b[^.;:]{0,60}\b(?:this\s+year|20\d\d|until|further|notice|tahun\s+ini|sehingga)\b`),
  // The last round has been: "no longer accepting new applicants", "the final cohort", "pengambilan terakhir".
  /\b(?:no\s+longer|not\s+(?:currently\s+|now\s+)?|stopped)\s*(?:accepting|taking|considering|inviting|receiving|recruiting|admitting)\b[^.;:]{0,30}\b(?:applica\w+|nominations?|candidates?|entries|students?|scholars?|members?)\b|\b(?:final|last)\s+(?:ever\s+)?(?:cohort|intake|batch|round|call|group\s+of)\b|\b(?:pengambilan|kohort|tawaran|kumpulan|ambilan|sesi)\s+(?:yang\s+)?terakhir\b|\btidak\s+(?:lagi\s+)?menerima\s+(?:sebarang\s+)?(?:permohonan|pemohon)\b/i,
  // Full, frozen, kept as a record, or put off to another year.
  /\b(?:places?|spots?|seats?|positions?|slots?|tempat)\b[^.;:]{0,60}\b(?:filled|full|taken|penuh)\b|\b(?:frozen|dibekukan|wound\s+up)\b|\b(?:archived?|kept\s+for\s+(?:our\s+|the\s+)?records?)\b|\bwill\s+not\s+(?:host|run|hold|offer|be\s+hosting)\b|\b(?:taking|having)\s+a\s+(?:year|break)\b|\b(?:funded|offered|open|available|resumes?|returns?|again|back)\s+(?:from|in)\s+20\d\d\b|\btaking\s+(?:nobody|no\s+one)\b/i,
  /\buntil\s+further\s+notice\b|\bsehingga\s+(?:diberitahu|dimaklumkan)\b|\bsehingga\s+(?:satu\s+)?(?:notis|makluman)\b/i,
];
/** What may happen to one student who breaks the rules is not the programme ending. ("may" in small letters: May is a month.) */
export const ONLY_IF = /\b(?:[Ii]f|[Ss]hould|[Ww]hen|[Ww]here|[Ii]n the event|may|might|can|reserves?|failure|recipients?|[Jj]ika|[Ss]ekiranya|[Aa]pabila|boleh|berhak|penerima|gagal)\b/;
/** For school pupils, school leavers or people who have not started a degree. */
export const NEW_ONLY = /\bbelum\s+(?:memulakan|mendaftar|mula)\b|\byet\s+to\s+(?:commence|start|begin|enrol?l)\b|\b(?:not|never)\s+(?:yet\s+)?(?:started|commenced|begun)\b.{0,40}\b(?:stud(?:y|ies)|degree|course|programme)|\b(?:spm|stpm|igcse|o-?levels?|a-?levels?|pre-?university|high school)[\s-]+(?:school[\s-]+)?(?:leavers?|graduates|candidates)\b|\blepasan\s+(?:sijil|spm|stpm|sekolah|matrikulasi|asasi|igcse)\b|\b(?:telah\s+)?menduduki\s+(?:peperiksaan\s+)?spm\b|\bspm\s+(?:of\s+the\s+)?current\s+year\b|\b(?:incoming|new(?:ly)?(?:[\s-]admitted)?|entering)\s+(?:international\s+)?(?:first[\s-]year|freshm[ae]n|undergraduate\s+students|students)\b|\b(?:before|prior\s+to)\s+(?:departure|departing|leaving\s+malaysia)\b|\bsebelum\s+(?:berlepas|bertolak)\b|\bpelajar\s+baha?ru\s+sahaja\b|\b(?:primary|secondary|high)[\s-]school\s+(?:students?|pupils?)\b|\b(?:murid|pelajar)\s+sekolah\b/i;
/** Students who have already started are named as welcome, so the school-leaver line is not the only way in. */
export const ALREADY_STUDYING_OK = /\b(?:currently|already|presently)\s+(?:undergoing|pursuing|enrolled|studying|in|doing)\b|\b(?:students?|undergraduates?)\s+(?:currently\s+)?(?:undergoing|pursuing|enrolled|studying|in\s+their\s+(?:first|second|third|final|penultimate))\b|\b(?:current|existing|continuing)\s+(?:undergraduate\s+|university\s+|college\s+)?students\b|\b(?:first|second|third|final|penultimate)[\s-]year\s+(?:undergraduates?|students?|of)\b|\b(?:sedang|telah)\s+(?:mengikuti|memulakan|belajar|melanjutkan)\b|\bpelajar\s+tahun\s+(?:satu|dua|tiga|akhir|kedua|ketiga|pertama)\b|\bcommencing\s+or\s+currently\b/i;
const AWAY = String.raw`(?:abroad|overseas|outside\s+(?:of\s+)?malaysia|in\s+the\s+(?:united\s+states|u\.?s\.?)|(?:american|u\.?s\.?)\s+(?:universit(?:y|ies)|colleges?|institutions?)|di\s+luar\s+negara|luar\s+negara|amerika(?:\s+syarikat)?|outside\s+of\s+participating\s+countries)`;
const BEING = String.raw`(?:study|studying|studies|enrolled|working|residing|living|resident|based|participating|attending|pengajian|belajar|bermastautin|menetap|tinggal|mengikuti|berada|universiti|student|students|pelajar)`;
/** Being abroad, or at a US university. In a list or a sentence of who is not eligible it shuts our reader out. */
export const IS_AWAY = re(String.raw`\b${BEING}\b(?:(?!\bke\s).){0,60}?\b${AWAY}(?!\w)|\b${AWAY}\s+.{0,30}\b${BEING}\b`);
/** The same inside a sentence, where the two must stand close: "studying overseas", "belajar di luar negara". */
export const IS_AWAY_CLOSE = re(String.raw`\b${BEING}\b(?:(?!\bke\s|\b(?:not|tidak)\b).){0,25}?\b${AWAY}(?!\w)`);
/** The sentence turns people away. */
export const TURNS_AWAY = /\b(?:not\s+(?:be\s+)?(?:eligible|open|considered|accepted|allowed|applicable|available)|ineligible|cannot\s+(?:apply|be\s+considered)|may\s+not\s+apply|not\s+apply|(?:be|are|is)\s+(?:rejected|disqualified|excluded|barred)|no\s+(?:students?|applicants?|candidates?)\s+(?:who|already|currently)|tidak\s+(?:layak|boleh|terbuka|dibenarkan|akan\s+(?:dipertimbangkan|diterima)|dipertimbangkan|diterima|ditawarkan)|ditolak|dikecualikan|tak\s+layak)\b/i;
/** The applicant must be living in Malaysia, now or lately. */
export const LIVES_IN_MALAYSIA = /\b(?:resid(?:e|es|ing|ent)|liv(?:e|es|ing|ed)|based|domiciled)\s+(?:permanently\s+|currently\s+)?in\s+malaysia\b|\bpresent\s+in\s+malaysia\b|\b(?:bermastautin|menetap|tinggal|berada)\s+(?:tetap\s+)?di\s+(?:dalam\s+)?(?:malaysia|negara\s+ini)\b/i;
/** The applicant must not be abroad: "not studying overseas", "tidak sedang belajar di luar negara". */
export const NOT_AWAY = re(String.raw`\b(?:not|never|tidak|bukan)\b.{0,25}\b(?:study\w*|enrolled|living|residing|education|belajar|menuntut|mengikuti|berada|tinggal|menetap)\b.{0,30}\b${AWAY}(?!\w)`);
/** Study in one named place that is not the US: "students in the United Kingdom", "pelajar di Mesir". */
export const NAMED_PLACE = /\b(?:stud(?:y|ying|ies|ents?)|enrolled|universit(?:y|ies)|colleges?|degrees?|pelajar|belajar|menuntut|pengajian|universiti)\b[^.;:]{0,40}\b(?:in|at|to|into|di|ke)\s+(?:the\s+)?(?:uk|united\s+kingdom|england|scotland|ireland|europe|germany|france|netherlands|australia|new\s+zealand|canada|japan|jepun|korea|south\s+korea|china|taiwan|hong\s+kong|india|indonesia|singapore|singapura|thailand|brunei|asean|egypt|mesir|jordan|morocco|maghribi|turkey|turkiye|turki|saudi|russia|rusia|kuala\s+lumpur|selangor|penang|pulau\s+pinang|johor|sabah|sarawak|perak|kedah|kelantan|terengganu|pahang|melaka|malacca|negeri\s+sembilan|perlis|putrajaya|cyberjaya)\b/i;
/** The US, or anywhere, is named as well. */
export const PLACE_OK = /\b(?:united\s+states|u\.?s\.?(?:a\b)?|america|amerika|abroad|overseas|luar\s+negara|any\s+country|worldwide|anywhere|international(?:ly)?|dunia)(?!\w)/i;

// ---- What a Malaysian yes needs beside it ----------------------------------------------------------------------

const STUDY = String.raw`(?:study|studying|studies|degrees?|undergraduates?|students?|universit(?:y|ies)|colleges?|institutions?|enrolled|education|courses?|pengajian|belajar|pelajar|menuntut|universiti|institusi|ipt|ijazah|kursus)`;
const THE_US = String.raw`(?:(?:the\s+)?(?:united\s+states(?:\s+of\s+america)?|u\.\s?s\.(?:\s?a\.?)?|usa|us)(?!\w|\$|\s?\d)|amerika(?:\s+syarikat)?\b)`;
/** Studying abroad, or in the US, is said to be fine. Naming only other countries proves nothing. */
export const STUDY_AWAY = [
  // "Local or overseas university", "di dalam atau luar negara", "at home and abroad".
  re(String.raw`\b(?:local(?:ly)?|malaysia|home|domestic(?:ally)?)\s*(?:,|and|or|and\/or|\/|&|as\s+well\s+as)\s*(?:in\s+|at\s+)?(?:overseas|abroad|global(?:ly)?|international(?:ly)?|foreign)\b`),
  re(String.raw`\b(?:overseas|abroad|foreign)\s*(?:and|or|\/)\s*local\b|\bdalam\b.{0,25}(?:\b(?:atau|dan|mahupun|serta)\b|\/)\s*(?:di\s+|ke\s+)?luar\s+negara\b|\bluar\s+(?:atau|dan)\s+dalam\s+negara\b`),
  // "Studying abroad", "universities outside Malaysia", "pengajian di luar negara".
  re(String.raw`\b${STUDY}\b[^.;:]{0,40}\b(?:abroad|overseas|outside\s+(?:of\s+)?malaysia|around\s+the\s+world|worldwide|luar\s+negara)\b`),
  // "Overseas universities", "leading world universities", "universiti terkemuka dunia".
  re(String.raw`\b(?:overseas|foreign)\s+(?:\w+\s+){0,2}(?:universit(?:y|ies)|institutions?|colleges?)\b|\b(?:world(?:'s)?|global)\b[^.;:]{0,30}\buniversities\b|\buniversiti\b[^.;:]{0,30}\bdunia\b`),
  // The US by name: "a degree in the UK, US or Australia", "American universities", "belajar di Amerika Syarikat".
  re(String.raw`\b${STUDY}\b[^.;:]{0,60}\b(?:in|at|to|for|di|ke|,|or|and|atau|dan)\s+${THE_US}|\b(?:american|u\.?\s?s\.?)\s+(?:universit(?:y|ies)|colleges?|institutions?)\b`),
];
/** A no or a doubt about it: "not covered", "subject to current policy", "tertakluk kepada dasar semasa". */
export const DOUBTS = /\b(?:not|no|never|cannot|except|excluding|excluded?|exclusion|without|unless|other\s+than|subject\s+to|depend\w*|suspend\w*|paused?|halted|restrict\w*|under\s+review|left\s+out|on\s+hold|temporar\w+|for\s+now|at\s+present|buat\s+(?:masa|sementara)|sementara|pending|until|unavailable|ineligible|withdrawn|discourag\w*|tidak|tiada|bukan|belum|kecuali|selain|tanpa|tertakluk|bergantung|ditangguhkan|digantung|dihentikan|dibekukan|dikecualikan|dihadkan|sehingga)\b|n't\b/i;
const NEGATES = /\b(?:not|no|none|nobody|never|neither|nor|cannot|except|excluding|excluded?|unless|tidak|tiada|bukan|belum|kecuali|selain)\b|n't\b/i;
/** Limits counted the other way round: "not more than 30". They are no "no". */
const COUNTED_DOWN = /\b(?:not\s+(?:exceed\w*|more\s+than|less\s+than|below|above|older|younger|be\s+(?:more|less|older|below))|no\s+(?:more|less|later|older)\s+than|not\s+later\s+than|tidak\s+(?:melebihi|kurang|lewat|lebih))\b/gi;
/** The sentence says no to something. */
export const saysNo = (s: string) => NEGATES.test(s.replace(COUNTED_DOWN, " "));
/** Only for people studying somewhere other than the US: "enrolled at a university outside the United States". */
export const ELSEWHERE_ONLY = /\b(?:enrolled|studying|attending|students?)\b.{0,60}\b(?:outside\s+(?:of\s+)?the\s+(?:united\s+states|u\.?s\.?)|in\s+their\s+home\s+countr(?:y|ies))|\bhome\s+(?:universit(?:y|ies)|institutions?)\s+(?:abroad|overseas|outside)\b/i;
/** The round is over, by the page's own words. */
export const ROUND_CLOSED = /\b(?:registrations?|nominations?|submissions?)\s+(?:is|are|has|have)\s+(?:now\s+)?closed\b|\bnot\s+(?:currently\s+)?(?:taking|receiving|inviting)\b.{0,20}\bapplications?\b|\b(?:come|came|drawn)\s+to\s+an\s+end\b|\bapplications?\b.{0,60}\b(?:(?:(?:is|are|has|have)\s+)?(?:now\s+|currently\s+|been\s+)?closed|(?:has|have)\s+(?:closed|ended|passed))\b|\b(?:no\s+longer|not\s+(?:currently\s+)?)\s*accepting\b.{0,20}\bapplications?\b|\bdeadline\s+has\s+passed\b|\b(?:permohonan|tawaran|pendaftaran|pengambilan)\b.{0,60}\b(?:telah|sudah|kini)\s+(?:di)?tutup\b|\b(?:permohonan|tawaran|pendaftaran)\s+(?:adalah\s+)?ditutup\b|\bdiscontinued\b|\btelah\s+tamat\b/i;
/** The round is running now. */
export const ROUND_OPEN = /\b(?:applications?|registration)\s+(?:is|are)\s+(?:now\s+|currently\s+)?open\b|\bnow\s+(?:open|accepting)\b|\bpermohonan\b.{0,30}\b(?:kini|sedang|masih)\s+(?:di)?buka\b/i;
/** There is a round every year, or no closing day at all. */
export const EVERY_YEAR = /\b(?:yearly|annually|every\s+year|each\s+year|year-round|all\s+year(?:\s+round)?|throughout\s+the\s+year|rolling|sepanjang\s+(?:tahun|masa)|setiap\s+tahun|pada\s+bila-bila\s+masa)\b/i;
/** A year stands beside a word for a round, so it is the round's year. */
export const ROUND_YEAR = /\b(?:permohonan|intake|applications?|tahun|sesi|pengambilan|cycle|round|batch|ambilan|program(?:me)?|scholarships?|awards?|bursar(?:y|ies)|fellowships?|grants?|internships?|biasiswa|dermasiswa|tajaan|pinjaman|bantuan|spm|year|summer|spring|fall|autumn|winter)\b[^.;:]{0,30}?\b(20\d\d(?:\s?[/-]\s?(?:20)?\d\d\b)?)|\b(20\d\d)\s+(?:intake|applications?|cycle|round|batch|spm|scholarships?|cohort|awards?|bursar(?:y|ies)|fellowships?|grants?|internships?|program(?:me)?)\b/gi;
/** A news story or a post: it tells what happened, not who may apply. */
export const NEWS_URL = /\/(?:news|berita|article|artikel|media-releases?|press(?:-releases?)?|blog|tag|stories)(?:[/.?-]|$)|\/20\d\d\/\d\d\/\d\d\/|\bnews\.php/i;
export const NEWS_LINE = /^(?:[A-Z][A-Z ]{2,30},\s+)?(?:\d{1,2}\s+\w{3,9}\.?|\w{3,9}\.?\s+\d{1,2})(?:,?\s+20\d\d)?\s*(?:\(\w+\)\s*)?(?:--?)\s+\S|\b(?:said|told reporters|katanya|kata beliau|menurut beliau|ujar beliau)\b/;

// ---- The closed world ------------------------------------------------------------------------------------------

/**
 * The sentence may set a rule or say how the round stands, so it has to be of a kind we know. Missing one is what a wrong
 * yes is made of, so the list is wide: a sentence caught here for nothing only sends the page to a person.
 */
export const MAY_BE_RULE = re(
  String.raw`\b(?:must|shall|should|need(?:s|ed)?|requir\w+|ha(?:s|ve)\s+to|only|solely|exclusively|restrict\w*|limited|reserved|priority|preference|eligib\w+|nominat\w+|select(?:s|ed)|chosen|chooses?|picks?|picked|(?:is|are|was|were)\s+(?:\w+\s+)?for|serves|everyone|every|each|all\s+(?:\w+\s+){0,2}(?:participants?|applicants?|students?|places?|spots?)|attend\w*|in\s+person|present|resid\w+|citizen\w*|employees?|incoming|home\s+(?:countr\w+|universit\w+|institutions?)|cpt|opt|sevis|filled|frozen|last|final|review\w*|archived?|records?|again|taking|ended|closed|missed|window|before|prior\s+to|sebelum|admissions?|americans?|where|countr(?:y|ies)|approved|accepted|participating|partners?|hanya|sahaja|khusus|khas|terhad|mesti\w*|hendaklah|perlu|wajib|dikehendaki|dicalonkan|dipilih|keutamaan|berada|tanah\s+air|bermastautin|penuh|terakhir|ditutup|dibekukan)\b`,
);
/** The sentence is about the people who take part, so what it says of them may be a rule: "Participants show an I-551". */
export const OF_THE_PEOPLE = /^(?:the\s+|our\s+|all\s+)?(?:participants?|applicants?|candidates?|fellows|scholars|interns?|students?|awardees?|recipients?|you|pemohon|calon|peserta|penerima|pelajar)\b/i;

/** Every word a rule may be made of. One word outside it, and we don't know what the rule says. */
const WORDS = new Set(
  `a an the and or of in at to for on by with from as is are be has have hold holds holding who you your their this any all both either another other must should need needs required may can also
  minimum maximum least most more less than not no only exceed exceeding above below over under up between and older younger higher lower better equal equivalent
  applicant applicants candidate candidates student students undergraduate undergraduates postgraduate postgraduates graduate scholars participant participants intern interns sophomore sophomores junior juniors senior seniors
  malaysian malaysians malaysia citizen citizens national nationals nationality nationalities youth youths bumiputera muslim muslims
  study studies studying enrolled pursuing undertaking undergoing attending taking admitted currently presently already full time place
  year years semester semesters term terms quarter quarters one two three four five six seven eight nine ten twelve eighteen twenty thirty sixty enrolment finished priority first second third fourth final penultimate bachelor bachelor's bachelors master master's masters phd doctoral degree degrees course courses program programs programme programmes level
  university universities college colleges institution institutions education higher tertiary academic accredited recognised recognized approved top leading world world's worldwide outside
  local locally overseas abroad foreign international globally united states kingdom uk us usa u s america american australia canada ireland zealand new europe f visa visas status valid
  apply applying application applications eligible eligibility open available offered welcome encouraged invited criteria requirement requirements qualification qualifications basic general who
  scholarship scholarships award awards fellowship fellowships bursary bursaries grant grants loan loans internship internships sponsorship sponsor sponsored funding summer research
  aged age ages old income household family gross monthly month annual financial low rm myr cgpa gpa pngk grade point average result results excellent good strong outstanding achievement achievements credit credits completed employed experience prior work working scale
  resident residents receiving received recipient recipients receive stipend stipends housing travel tuition allowance allowances fee fees airfare living cost costs insurance cover covers
  submit send upload attach complete form forms online letter letters recommendation reference transcript transcripts essay statement personal resume cv document documents supporting copy
  closing close closes deadline deadlines date dates due opens opening until later annually every rolling basis accepted
  willing serve return after graduation bond
  engineering science sciences medicine law business economics accounting finance mathematics computing computer technology biology chemistry physics arts humanities field fields majoring major
  ini itu dan atau yang di ke dari daripada dalam luar negara pada bagi untuk dengan adalah ialah mestilah hendaklah perlu seorang semua mana sahaja hanya terdiri merupakan sekurang kurangnya tidak melebihi kurang lebih atas bawah minimum serta mahupun
  pemohon calon pelajar mahasiswa belia rakyat warganegara warga anak kelahiran beragama islam berumur umur tahun bulan sebulan
  pengajian belajar menuntut mengikuti melanjutkan sedang ijazah sarjana muda doktor falsafah kursus universiti institusi tempatan peringkat penuh masa tahun semester pertama kedua ketiga akhir terkemuka dunia mendapat tempat diiktiraf amerika syarikat
  terbuka dibuka kepada layak boleh memohon mohon biasiswa tajaan pinjaman permohonan tarikh tutup sehingga hingga mulai sepanjang keputusan cemerlang pendapatan keluarga isi rumah
  bersedia berkhidmat selepas tamat kelayakan syarat siapa
  perlis kedah perak kelantan terengganu pahang selangor johor melaka sabah sarawak penang pulau pinang negeri sembilan`
    .split(/\s+/)
    .concat("january february march april may june july august september october november december januari februari mac mei jun julai ogos oktober disember jan feb mar apr jul aug sep sept oct nov dec dis".split(" ")),
);
/** The name of the offer: "the Meranti Scholarship", "Biasiswa Meranti". */
const OFFER_NAME = /(?:\p{Lu}[\p{L}'&-]*\s+){1,4}(?=(?:Scholarship|Award|Fellowship|Bursary|Internship|Grant|Loan|Program(?:me)?)s?\b)|(?<=\b(?:Biasiswa|Dermasiswa|Pinjaman|Tajaan)\s)(?:\p{Lu}[\p{L}'&-]*\s*){1,4}/gu;
/** Every word of the sentence is one a plain rule is made of. */
export const allKnownWords = (s: string) => (s.replace(OFFER_NAME, " ").toLowerCase().match(/[\p{L}]+(?:'[\p{L}]+)?/gu) ?? []).every((x) => WORDS.has(x) || x === "s");

/** The applicant studies there: read from the first word of the sentence. */
export const STUDIES_THERE =
  /^(?:(?:the\s+|all\s+)?(?:applicants?|candidates?|students?|undergraduates?|you|pemohon|calon|pelajar|mahasiswa)\s+)?(?:(?:who|yang|must|should|may|can|is|are|be|mestilah|hendaklah|perlu|boleh|currently|presently|already|sedang|full-time)\s+)*(?:study(?:ing)?|enrolled|pursuing|undertaking|undergoing|attending|admitted|(?:holds?|have|has)\s+a\s+place|at\s+(?:an?\s+|any\s+)?(?:\w+\s+){0,3}(?:universit|colleg|institut)|for\s+(?:(?:under|post)?graduate\s+)?(?:study|studies|degrees?)|(?:under|post)graduate\b|(?:local|overseas)\b|pengajian|belajar|menuntut|mengikuti|melanjutkan|mendapat\s+tempat|di\s+universiti)/i;
/** The sentence itself says who may apply, or take part. */
export const MAY_APPLY = /\b(?:may\s+(?:also\s+)?apply|can\s+(?:also\s+)?apply|eligible|open\s+to|layak|boleh\s+memohon|terbuka\s+kepada)\b/i;
/** Any student from abroad is let in: on a US page that takes nothing back. */
export const TAKES_ALL = /\b(?:international\s+students?|any\s+nationality|all\s+nationalities|f-?1)\b/i;
/** The place of study or work is one of our own: beside any other limit it may be the one that shuts our reader out. */
export const NAMES_LOCAL = /\b(?:malaysia|local(?:ly)?|tempatan|dalam\s+negara|kingdom|uk|australia|canada|ireland|zealand|europe)\b/i;
/** Something to hand in. */
export const HAND_IN = /\b(?:submit|send|upload|attach|complete)\b.{0,80}\b(?:forms?|letters?|transcripts?|essay|statement|resume|cv|documents?|applications?)\b/i;
/** Work promised for afterwards. */
export const AFTERWARDS = /^(?:(?:applicants?|scholars|recipients?|you|pemohon)\s+)?(?:must\s+|should\s+|perlu\s+|hendaklah\s+)?(?:be\s+)?(?:willing|bersedia|serve|berkhidmat)\b.{0,60}\b(?:after|bond|years?|selepas|tahun)\b/i;
/** Whole sentences with a no or an "only" in them that say nothing against anyone we care for. */
export const HARMLESS = [
  /^(?:the\s+)?(?:scholarship|award|loan|funding)\s+(?:may|can|will)\s+be\s+(?:terminated|withdrawn|stopped)\s+if\s+(?:your\s+|the\s+)?(?:results|grades)\s+(?:fall|drop)\W*$/i,
  /^only\s+(?:shortlisted|successful)\s+(?:applicants?|candidates?|students?)\s+will\s+be\s+(?:contacted|notified|informed)\W*$/i,
  /^hanya\s+(?:pemohon|calon)\s+yang\s+(?:berjaya|disenarai\s+pendek|layak)\s+akan\s+(?:dihubungi|dimaklumkan)\W*$/i,
  /^we\s+(?:do\s+not|don't|cannot)\s+(?:reply\s+to|answer|take|return)\s+(?:phone\s+)?(?:calls|emails|messages)\W*$/i,
  /^u\.?s\.?\s+citizenship\s+is\s+not\s+(?:required|needed|necessary)\W*$/i,
  /^(?:applicants?|students?|candidates?)\s+who\s+have\s+not\s+(?:yet\s+)?(?:started|begun|commenced)\s+(?:their|a)\s+(?:degree|stud(?:y|ies)|course)\s+(?:are\s+not\s+eligible|(?:cannot|may\s+not)\s+apply)\W*$/i,
];
/** A cell or an answer that is only a no. */
export const BARE_NO = /^\W*(?:no|n\/a|none|nil|tidak|tiada|x)\W*$|[\u2717\u2718\u2716\u274c\u00d7]/i;
/** A question answered by yes or no. */
export const YES_OR_NO = /^(?:q\s*\d*\s*[:.)]\s*)?(?:can|could|may|is|are|am|do|does|did|will|would|should|must|have|has|boleh(?:kah)?|adakah|perlukah|mestikah|layakkah)\b|\b(?:can|may|am|do|must|will|should)\s+(?:i|we|they)\b|\bboleh(?:kah)?\s+(?:saya|kami)\b/i;
/** The question is whether somebody may apply, so a yes to it lets them in. */
export const ASKS_WHO = /^(?:q\s*\d*\s*[:.)]\s*)?(?:can|may|are|am|boleh(?:kah)?|adakah|layakkah)\b.{0,120}\b(?:apply|eligible|memohon|mohon|layak)\W*$/i;
export const PLAIN_YES = /^(?:a\s*[:.)]\s*)?(?:yes|ya|boleh)\b/i;

// ---- Conditions that travel with a yes ------------------------------------------------------------------------

/** Each limit a yes must carry, by name. */
export const CONDITIONS: Record<string, RegExp> = {
  // How old the applicant may be.
  age: /\b(?:aged?|ages)\s+(?:of\s+)?(?:\w+\s+){0,3}\d\d\b|\b\d\d\s*(?:-|to|and)?\s*(?:\d\d\s*)?years?\s*(?:old|of\s+age|and\s+(?:below|above|under))\b|\bnot\s+exceed(?:ing)?\s+\d\d\s+years\b|\b(?:ber)?umur\b.{0,60}\d\d|\bhad\s+umur\b|\bage\s+limit\b|\b\d\d\s+tahun\s+(?:ke\s+(?:bawah|atas)|dan\s+ke)\b/i,
  // The same in other words: born after a day, under thirty, eighteen years old.
  born: re(String.raw`\bborn\s+(?:on\s+or\s+)?(?:after|before|between|from)\b|\b(?:di)?lahir(?:kan)?\s+(?:pada\s+)?(?:atau\s+)?(?:selepas|sebelum|antara|pada)\b|\b(?:under|below|over|above|older\s+than|younger\s+than)\s+(?:the\s+age\s+of\s+)?${NUMBER}(?:\s+years|\s*[.;,]|$)|\b${NUMBER}(?:-\w+)?\s+years\s+(?:old|of\s+age)\b|\bat\s+least\s+(?:18|21|eighteen|twenty-one)\b`),
  // The results the applicant needs.
  grade: /\b(?:c?gpa|pngk|pngs|hpnm|wam)\b|\bgrade\s+point\b|\b\d+\s*[A]s?(?:[+-]|\b)(?=.{0,60}\b(?:spm|stpm|igcse|level|minimum|grades?|subjects?|dalam|keputusan)\b)|\b(?:minimum|at\s+least|sekurang-kurangnya)\b.{0,25}\b\d+\s*As?\b|\b(?:first|second|1st|2nd)[\s-]class\b|\bkelas\s+(?:pertama|kedua)\b|\b(?:\d+|five|three|lima|tiga)(?:\s*\(\d\))?\s+(?:credits|kepujian|kredit)\b.{0,30}\b(?:spm|stpm|dalam|in)\b|\bdistinction\b|\bkeputusan\b.{0,50}\b(?:cemerlang|minimum|sekurang)|\b(?:excellent|outstanding|strong)\s+(?:and\s+\w+\s+)?academic\b|\bacademic\s+(?:achievements?|results|excellence)\b|\bacademic\b.{0,40}\bachievements?\b|\b(?:toefl|ielts|muet)\b.{0,30}\d|\b[1-4]\.\d{1,2}\b.{0,20}\b(?:average|scale|or\s+(?:above|better|higher)|ke\s+atas)\b|\b(?:minimum|at\s+least)\b.{0,25}\b[1-4]\.\d|\b[AB]\s+average\b/i,
  // Years, semesters or credits already done, in figures or in words.
  done: re(String.raw`\b(?:complet\w+|finish\w+|passed|at\s+least|minimum(?:\s+of)?|earned|more\s+than|menamatkan|menyelesaikan|tamat|selesai|telah|sekurang-kurangnya|lulus)\b[^.;:]{0,40}\b${NUMBER}\b(?:\s*\(\d+\))?[^.;:]{0,20}?\b(?:(?:academic\s+|full\s+)?years?|semesters?|quarters?|terms?|credits?|units|tahun|penggal|jam\s+kredit)\b|\b${NUMBER}\s+(?:complete(?:d)?\s+)?(?:years?|semesters?|quarters?|terms?)\s+(?:of\s+(?:college|universit|undergraduate|stud|full)|complet|or\s+more)|\b(?:year|tahun|semester)\s+${NUMBER}\b`),
  // How far into a degree the applicant is, or what kind of degree.
  year: /\b(?:first|second|third|fourth|final|penultimate|1st|2nd|3rd|last)[\s-](?:and\s+\w+[\s-])?year\b|\b(?:sophomores?|juniors?|seniors?|freshm[ae]n)\b(?!\s+(?:secondary|school|high|certificate|cambridge))|\btahun\s+(?:akhir|satu|dua|tiga|pertama|kedua|ketiga)\b|\bsemester\b.{0,30}\b(?:remaining|left|completed|of\s+\w*\s*study|pertama|kedua|pengajian)\b|\bat\s+least\s+(?:\w+)(?:\s+\w+){0,2}\s+(?:semesters?|quarters?|years?)\b.{0,40}\b(?:remaining|left|complete\w*|study|undergraduate)\b|\bfull[\s-]time\b.{0,60}\b(?:student|undergraduate|degree|programme|program|stud(?:y|ies)|course)|\bsepenuh\s+masa\b|\b(?:fresh|recent(?:ly)?)\s+graduat\w+|\blepasan\s+(?:spm|stpm|sijil|ijazah|diploma)\b|\b(?:commencing|undergoing|currently\s+(?:pursuing|enrolled|studying))\b|\b(?:telah|sedang|belum)\s+(?:memulakan|mengikuti)\b|\bmatriculated\b|\b(?:leavers?)\b|\bpengajian\s+kali\s+pertama\b|\b(?:masters?'?s?|bachelor'?s?|undergraduate|postgraduate)\s+(?:degree|studies|students?)\b.{0,40}\b(?:only|required|minimum)\b|\bminimum\s+of\s+a\s+bachelor/i,
  // Which level of study the offer is for.
  level: /\b(?:master'?s|ph\.?\s?d|doctora\w+|postgraduates?|undergraduates?|bachelor'?s?|first[\s-]degree|ijazah|sarjana|doktor\s+falsafah|diploma|pra-?siswazah|pasca\s?siswazah)\b/i,
  // Bumiputera only.
  bumiputera: /\bbumiputera\b/i,
  // One state's people only.
  state: /\b(?:anak\s+(?:kelahiran|jati|negeri)|bermastautin|(?:di)?lahir(?:kan)?\s+di|menetap\s+di)\b|\bborn\s+in\b|\b(?:state|permanent)\s+residents?\s+of\b|\bresidents?\s+of\s+(?!the\s+(?:u|united))|\b(?:sabahans?|sarawakians?|penangites?|selangorians?)\b|\bpengundi\b.{0,30}\bnegeri\b/i,
  // One religion only.
  religion: /\bberagama\b|\bmuallaf\b|\b(?:must\s+be|be\s+an?|for|practi[sc]ing)\s+(?:\w+\s+)?(?:muslims?|christians?|buddhists?|hindus?|methodists?|catholics?)\b|^(?:malaysian\s+)?muslims?\b/i,
  // How much the family may earn.
  income: /\b(?:household|family|gross|monthly|parents'?|combined)\s+(?:\w+\s+){0,2}incomes?\b|\bincome\s+(?:of|below|not|level|group|must)\b|\bfinancial\s+need\b|\blow(?:er)?-income\b|\bpendapatan\b|\bberpendapatan\b|\b[BM]40\b|\basnaf\b|\bfakir\b|\bmiskin\b|\bkeluarga\s+susah\b/i,
  // What the applicant studies.
  field: /\bfields?\s+of\s+(?:stud(?:y|ies)|speciali[sz]ation)\b|\bbidang\b.{0,60}\b(?:pengajian|kursus|berikut|kritikal|sains)\b|\bin\s+(?:the\s+following|selected|these)\s+(?:fields|courses|disciplines|majors)\b|\bmajoring\s+in\b|\bdisciplines?\s+(?:relevant|related)\b|\bkursus\s+(?:yang\s+)?(?:diiktiraf|kritikal|ditaja|terpilih)\b|\b(?:do|does)\s+not\s+sponsor\b/i,
  // Which universities count, and whether a place is needed first.
  university: /\b(?:approved|selected|recogni[sz]ed|accredited|participating|partner|top\s+\d+)\s+(?:\w+\s+){0,3}(?:universit(?:y|ies)|institutions?|colleges?)\b|\b(?:conditional|unconditional|firm)\b.{0,20}\b(?:offers?|admission)\b|\btawaran\s+tanpa\s+syarat\b|\b(?:universiti|institusi)\b.{0,60}\b(?:diiktiraf|disenaraikan|terpilih)\b|\b(?:obtained|secured|gained)\b.{0,30}\b(?:admission|offer|place)\b/i,
  // Work or research experience, or a job in general.
  experience: /\b(?:currently|presently|full-time|permanently)\s+employed\b|\bin\s+(?:full-time\s+|current\s+|permanent\s+)?employment\b|\bsedang\s+bekerja\b|\byears?\s+of\s+(?:\w+\s+)?(?:work(?:ing)?\s+)?experience\b|\b(?:prior|previous)\s+research\s+experience\b|\bpengalaman\s+(?:be)?kerja\b/i,
  // No second sponsor.
  sponsor: /\b(?:not|non|no)\b.{0,50}\b(?:hold\w*|receiv\w+|recipients?|sponsored)\b.{0,60}\b(?:scholarships?|loans?|sponsor\w*|financial)\b|\bnon-recipient\b|\btidak\b.{0,40}\b(?:menerima|mendapat|ditaja)\b.{0,60}\b(?:tajaan|penajaan|biasiswa|bantuan|pinjaman)\b|\bbelum\s+menerima\b.{0,40}\b(?:penajaan|tajaan)\b/i,
};
/** The sentence sets a rule: "must", "minimum", "hendaklah". */
export const RULE = /\b(?:must|should|need(?:s|ed)?\s+to|requir\w+|minimum|at least|not exceed\w*|no more than|only|eligib\w+|open to|limited to|maximum|below|above|priority|preference|hendaklah|mestilah|perlu|wajib|dikehendaki|sekurang\S*|tidak melebihi|sahaja|hanya|keutamaan|layak|terbuka kepada|mempunyai|telah|complet\w+)\b/i;

// ---- Headings -------------------------------------------------------------------------------------------------

/** Headings of the parts of a page: which kind of fact stands below them. */
export const HEADINGS: Record<"who" | "gives" | "asks" | "date" | "not", RegExp> = {
  // The list below says who may apply.
  who: /^(?:\W*|.{0,60}\b)(?:eligib\w+(?:\s*(?:&|and)?\s*(?:requirements?|criteria|details|conditions?))?|who\s+(?:can|may|is|should)\b.{0,40}|(?:general|entry|application|admission|minimum|scholarship|applicant|basic|program(?:me)?)\s+(?:requirements?|criteria|qualifications?)|requirements?|qualifications?|criteria|(?:applicants?|you|candidates?|students?)\s+(?:must|should|need\s+to)(?:\s+be)?(?:\s+\w+)?\*?|syarat(?:\W+syarat)?(?:\s+(?:utama|umum|khusus|kelayakan|permohonan|am|asas|dan|&|tajaan|pemohon))*|kelayakan(?:\s+(?:memohon|pemohon|permohonan))?|siapa\b.{0,40}\bmemohon|siapa\s+yang\s+layak)\W*(?:\(.{0,40}\)\W*)?$/i,
  // The list below says what the student gets.
  gives: /^(?:\W*|.{0,40}\b)(?:benefits?|coverage|(?:award|scholarship)\s+(?:value|benefits?|coverage|amount)|value\s+of\s+(?:the\s+)?(?:scholarship|award)|what\s+(?:you(?:'ll)?\s+(?:will\s+)?(?:get|receive)|is\s+covered|we\s+offer)|financial\s+(?:support|assistance)|kadar(?:\s+\w+){0,6}|kemudahan|manfaat|faedah|skop\s+(?:tajaan|pembiayaan)|tajaan\s+merangkumi|stipend|funding)\W*$/i,
  // The list below says what the student must do or bring.
  asks: /^(?:\W*|.{0,40}\b)(?:(?:service\s+)?bond(?:\s+period)?|obligations?|terms\s+(?:and|&)\s+conditions|commitments?|required\s+documents|documents?\s+(?:required|needed|checklist)|supporting\s+documents|what\s+to\s+bring|fees?|dokumen(?:\s+\w+){0,5}|ikatan|tanggungjawab|caj(?:\s+perkhidmatan)?|bayaran|fi)\W*:?$/i,
  // The lines below are the dates of the round.
  date: /^(?:\W*|.{0,40}\b)(?:deadlines?|(?:application|closing|opening|important|key)\s+(?:dates?|periods?|cycles?|deadlines?|timeline)|announcement\s+of\s+applications?|timeline|when\s+to\s+apply|tarikh(?:\s+(?:tutup|buka|permohonan|penting|akhir))*(?:\s*\(.{0,20}\))?|tempoh\s+permohonan)\W*$/i,
  // The list below is of who may not apply. Tested first, and before any line is read as a heading of who may.
  not: /\b(?:not\s+(?:be\s+)?eligible|ineligible|not\s+open\s+to|cannot\s+apply|excluded|tidak\s+layak|tidak\s+terbuka|fall\s+outside)\b|^\W*(?:exclu\w+|except\w*|restrictions?|disqualif\w+|pengecualian|kecuali)\b|^\W*(?:who|which|siapa|yang)\b.{0,60}(?:\b(?:not|cannot|never|no|exclu\w+|except|outside|unable|barred|tidak|tak|bukan|dikecualikan)\b|n't\b)/i,
};
/** A heading of who may not apply that says no more than that. */
export const ONLY_A_HEADING = /^(?:who|siapa)\b|^(?:not\s+eligible|ineligible|exclusions?|exceptions?|tidak\s+layak|pengecualian)\W*$/i;
/** Another part of the page starts here. */
export const OTHER_HEADING = /^\W*(?:how\s+to\s+apply|apply(?:\s+now)?|application\s+(?:process|procedures?|form|overview|guidelines)|contact(?:\s+us)?|about(?:\s+\w+){0,3}|selection\s+process|general\s+information|overview|useful\s+links|related\b.{0,30}|share\s+this\W*|testimonials?|our\s+(?:scholars|stories|alumni).{0,30}|cara\b.{0,40}|permohonan|tatacara\b.{0,30}|hubungi(?:\s+kami)?|maklumat\s+lanjut|prosedur\b.{0,30}|latar\s+belakang|pengenalan)\W*$/i;
/** Questions and answers start here: they speak for the whole page. */
export const FAQ_HEADING = /^\W*(?:(?:frequently\s+asked\s+questions|faqs?)\b.{0,20}|soalan\s+lazim.{0,60})$/i;
/** A short line that names one programme. */
export const PROGRAMME_NAME = /\b(?:scholarships?|bursar(?:y|ies)|fellowships?|awards?|grants?|internships?|traineeships?|(?:trainee|exchange|research|graduate|sponsorship|leadership)\s+program(?:me)?s?|biasiswa|dermasiswa|pinjaman(?:\s+\w+)?|skim|tajaan|program\s+(?:ijazah|penajaan|pembangunan|latihan)|wang\s+saku)\b/i;
/** A line that only looks like a programme's name. */
export const NOT_A_NAME = /[.?!:;]$|\b(?:apply|click|value|benefits?|eligibility|requirements?|criteria|period|deadlines?|download|application|home|faq|how|what|our|other|partner|recipients?|terms|syarat|permohonan|cara|kadar|borang|tarikh|soalan|muat|semak|documents?|information|maklumat|bahagian|unit)\b|\/|\|/i;

// ---- What it gives --------------------------------------------------------------------------------------------

/** An amount of money, in ringgit or dollars. */
export const AMOUNT = /(?:\bRM|\bMYR|\bUSD|\bUS\s?\$|\$|\bringgit\s)\s?\$?\s?\d[\d,.]*(?:\s?(?:million|juta|ribu|k)\b)?|\b\d[\d,]*\s?(?:ringgit|USD)\b/i;
/** Something paid for or handed to the student. */
export const BENEFIT = /\b(?:stipends?|allowances?|tuition|housing|accommodation|airfares?|(?:air|flight)\s+tickets?|flights?|travel|living\s+(?:expenses|costs?)|insurance|book|laptop|grants?|award(?:ed)?|scholarships?|bursar(?:y|ies)|funding|vouchers?|elaun|yuran|tiket|penerbangan|penginapan|sara\s+hidup|biasiswa|bantuan|wang\s+saku|tajaan|pembiayaan|pinjaman|exemption|pengecualian|relief)\b/i;
/** The sentence hands it over. */
export const HANDS_OVER = /\b(?:cover(?:s|ed|ing|age)?|provid(?:e|es|ed|ing)|receiv(?:e|es|ing)|awards?|awarded|offers?|paid|pays|fund(?:s|ed)|full(?:y)?|includ(?:e|es|ing)|reimburs\w+|entitled|given|sponsor(?:s|ship|ed)?|free|waived?|up\s+to|worth|valued?|exempt\w*|meliputi|merangkumi|diberi(?:kan)?|menerima|ditanggung|dibiayai|membiayai|disediakan|layak\s+menerima|sebanyak|sehingga|maksimum|penuh|dikecualikan)\b/i;
/** Paid to a student, never by one. */
export const PAID_OUT = /\b(?:stipends?|allowances?|elaun|wang\s+saku|exemptions?|pengecualian)\b/i;
/** How long the help lasts. */
export const HELP_LASTS = /\b(?:duration|period|tempoh)\b.{0,60}\b(?:scholarship|award|sponsorship|funding|grant|tajaan|penajaan|pembiayaan|pinjaman|penangguhan)\b|\b(?:scholarship|award|sponsorship|funding|grant|tajaan|penajaan|pembiayaan|penangguhan)\b.{0,60}\b(?:duration|full\s+course\s+of\s+study|renewable|renewed|tempoh)\b/i;

// ---- What it asks ---------------------------------------------------------------------------------------------

/** Work owed afterwards. */
export const BOND = /\b(?:bond(?:ed)?|serve\s+(?:the|with|for|a|at)\b|service\s+(?:obligation|commitment|agreement|years?)|berkhidmat|ikatan|terikat|kontrak\s+perkhidmatan|(?:commit(?:ted)?\s+to\s+)?return(?:ing)?\s+to\s+(?:malaysia|their\s+home))\b/i;
/** A duty while the help runs, or paying it back. */
export const DUTY = /\b(?:repay\w*|repaid|pay\s+back|bayaran\s+balik|membayar\s+balik|dikembalikan|penalt[iy]\w*|terminat\w+|ditamatkan|ditarik\s+balik|submit\b.{0,60}\b(?:reports?|results|transcripts?|abstract|plan)|laporan|maintain\b.{0,40}\b(?:gpa|cgpa|grade|average|full-time)|mengekalkan|change\s+(?:of\s+)?(?:course|universit\w+|major|programme)|(?:tukar|bertukar|menukar|pertukaran)\s+(?:kursus|universiti|tempat|program|institusi)|kebenaran|written\s+(?:permission|approval|consent)|pelanjutan|extension\s+of|not\s+undertake|full-time\s+employment|tidak\s+dibenarkan|dikehendaki|commit\s+to|willing\s+to|able\s+to\s+start|employment\s+authori[sz]ation|bersedia\s+untuk)\b/i;
/** Papers to bring, forms to fill in, who must file: the rules of a service. */
export const PAPERS = /^(?:please\s+)?(?:bring|submit|provide|attach|upload|complete|fill\s+in|file|renew|report|bawa|kemukakan|sertakan|lampirkan|lengkapkan|isi|hantar)\s+\S+\s+\S+|\b(?:must|need(?:s)?\s+to|required\s+to|have\s+to|should|perlu|hendaklah|mestilah|wajib|dikehendaki|sila)\b.{0,80}\b(?:submit|bring|provide|attach|upload|file|complete|register|apply|appear|present|declare|report|obtain|renew|kemukakan|mengemukakan|dikemukakan|disertakan|menyertakan|melampirkan|membawa|bawa|muat\s+naik|mendaftar|memohon|membuat\s+permohonan|dibuat|melaporkan|mengisi|hadir)\b/i;
/** Something to hand in, named as a list item: "Salinan kad pengenalan". */
export const PAPER_ITEM = /^\W*(?:\(?\w{1,4}[.)]\s*)?(?:salinan|a?\s*cop(?:y|ies)\s+of|original|asal|surat|borang|passport[\s-]size|gambar|sijil|certified|resit|police\s+report|laporan\s+polis|transcripts?|valid\s+passport|birth\s+certificate)\b/i;
/** What it costs. */
export const COST = /\b(?:fees?|costs?|charges?|tuition|payable|deposit|bayaran|fi|caj|yuran|kos|processing|pemprosesan)\b/i;
/** How long it takes, or how long something must last. */
export const TAKES = /\b(?:process(?:ing|ed)?|takes?|within|issued|ready|duration|minimum\s+of|at\s+least|ranges?|consecutive|tempoh|mengambil\s+masa|diproses|siap|dalam\s+masa)\b.{0,60}\b(?:\d+|one|two|three|four|six|satu|dua|tiga|enam)\b.{0,12}\b(?:working\s+days?|business\s+days?|days?|weeks?|months?|years?|hari(?:\s+bekerja)?|minggu|bulan|jam|tahun)\b/i;

// ---- Dates ----------------------------------------------------------------------------------------------------

export const MONTHS: Record<string, number> = {
  january: 1, januari: 1, jan: 1, february: 2, februari: 2, feb: 2, march: 3, mac: 3, mar: 3, april: 4, apr: 4, may: 5, mei: 5,
  june: 6, jun: 6, july: 7, julai: 7, jul: 7, august: 8, ogos: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oktober: 10,
  oct: 10, okt: 10, november: 11, nov: 11, december: 12, disember: 12, dec: 12, dis: 12,
};
const MONTH = `(?:${Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|")})`;
/** A month named beside a day or a year, or said to come round. */
export const MONTH_LINE = re(String.raw`\b${MONTH}\b`);
/** Day, month and perhaps year: "31 Disember 2026", "March 1", "31.12.2026". */
export const DAY_MONTH = new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th|hb)?\s+(?:of\s+)?(${MONTH})\b\.?,?(?:\s+(20\d\d)\b)?`, "gi");
export const MONTH_DAY = new RegExp(String.raw`\b(${MONTH})\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\d|:)(?:,?\s+(20\d\d)\b)?`, "gi");
export const NUMBERS = /\b(\d{1,2})[./](\d{1,2})[./](20\d\d)\b/g;
/** The date is one to act on: applying, opening, closing. */
export const DATE_CUE = /\b(?:appl(?:y|ied|ying|ications?)|deadlines?|due|clos(?:e|es|ed|ing)|open(?:s|ed|ing)?|submi(?:t|tted|ssions?)|regist(?:er|ration)|no\s+later\s+than|not\s+later\s+than|(?:last|final)\s+(?:day|date)|permohonan|memohon|mohon|tarikh\s+(?:tutup|akhir|buka)|tutup|ditutup|dibuka|dikemukakan|diterima|dihantar|selewat-lewatnya|sebelum\s+atau\s+pada|pendaftaran)\b/i;
/** A deadline counted from something else: "within six months of enrolling". */
export const COUNTED = /\b(?:appl\w+|submi\w+|file[ds]?|permohonan|dikemukakan|dihantar)\b.{0,80}\b(?:within|prior\s+to|before|dalam\s+tempoh|dalam\s+masa|sebelum)\b.{0,40}\b(?:days?|weeks?|months?|hari|minggu|bulan)\b|\b(?:appl\w+|submi\w+)\b.{0,40}\b(?:days?|weeks?|months?)\b.{0,20}\b(?:prior\s+to|before|after|of)\b/i;
/** Applications are taken all the time. */
export const ROLLING = /\b(?:appl\w+|admissions?|deadline)\b.{0,60}\b(?:rolling|year-round|all\s+year(?:\s+round)?|throughout\s+the\s+year|any\s+time)\b|\brolling\s+(?:basis|admissions?|deadlines?|applications?)\b|\bpermohonan\b.{0,60}\bsepanjang\s+(?:tahun|masa)\b|\b(?:dibuka|terbuka)\s+sepanjang\s+(?:tahun|masa)\b/i;
export const NOT_ROLLING = /\b(?:not|no|tidak)\b.{0,25}\b(?:rolling|year-round|sepanjang)\b/i;
/** The date is of something else: an age, a birth, a law, an office closed for a holiday, a page stamp. */
export const DATE_OF_ELSE = /\b(?:born|lahir|dilahirkan|umur|berumur|aged?|years\s+old|years\s+of\s+age|(?:last\s+)?updated|kemas\s?kini|dikemas|published|posted|diterbitkan|copyright|office\s+(?:will\s+be\s+|is\s+)?closed|pejabat\b.{0,20}\btutup|effective|amendment|gazett\w+|established|founded|since|sejak)\b|\u00a9/i;
/** An event has a day too: when it is over, so is the chance. */
export const EVENT = /\b(?:fair|event|conference|summit|workshop|session|programme\s+dates?|register|karnival|bengkel|majlis|intake)\b/i;

// ---- Other sentences a reviewer should see ----------------------------------------------------------------------

/** Malaysia or its school exams named outright: on a foreign site, the sentence written for our reader. */
export const NAMES_MALAYSIA = /\b(?:malaysians?|malaysia|spm|stpm|uec)\b/i;
/** The sentence is about who someone is or where they come from, with a rule in it. */
export const NAMES_PEOPLE = /\b(?:international\s+(?:students?|applicants?|scholars?)|foreign\s+(?:students?|nationals?|citizens?)|F-?1|non-?resident|students?\s+(?:from\s+malaysia|abroad|overseas|studying\s+(?:abroad|overseas))|malaysian\s+(?:students?|citizens?)|malaysians|pelajar\s+(?:tajaan|luar\s+negara|malaysia)|pelajar\s+di\s+luar\s+negara|warganegara|pemohon|tax\s+residents?|(?:pemastautin|bermastautin)|overseas\s+voters?|pengundi|graduates?|undergraduates?|practitioners?|applicants?)\b/i;
export const RULE_OF_WHO = /\b(?:eligible|ineligible|must|may|can|welcome[ds]?|open|required|need(?:s)?\s+to|only|appl(?:y|ies|ications?)|layak|boleh|perlu|hendaklah|mestilah|terbuka|dibenarkan|memohon|permohonan|wajib|reviewed|admitted|considered)\b/i;

// ---- Worth a look ---------------------------------------------------------------------------------------------

/**
 * A sentence that names people like our reader and speaks of applying or taking part. It proves nothing by itself: it only
 * puts a page on the list a person looks through, with the sentence that raises the doubt beside it.
 */
export const WELCOMES = [
  /\b(?:malaysian\s+(?:citizens?|nationals?|students?|undergraduates?|graduates?)|malaysians)\b.{0,200}\b(?:appl(?:y|ications?)|eligible|open|accept\w*|welcome|encouraged|invited|studying|abroad|overseas)\b/i,
  /\b(?:appl(?:y|ications?)|eligible|open|accept\w*|welcomes?|encouraged|invited)\b.{0,200}\b(?:malaysian\s+(?:citizens?|nationals?|students?|undergraduates?|graduates?)|malaysians)\b/i,
  /\b(?:rakyat|warganegara|pelajar)\s+malaysia\b.{0,200}\b(?:layak|mohon|memohon|terbuka|dipelawa|luar\s+negara)\b|\b(?:terbuka|dipelawa|tawaran)\b.{0,120}\b(?:rakyat|warganegara|pelajar)\s+malaysia\b/i,
  /\b(?:any|all)\s+nationalit(?:y|ies)\b|\b(?:students?|applicants?|undergraduates?|women)\b.{0,60}\b(?:worldwide|(?:from\s+)?around\s+the\s+world|outside\s+the\s+united\s+states)\b/i,
  /\b(?:international|f-?1)\b.{0,160}\b(?:eligible|may\s+apply|can\s+apply|welcome\s+to|encouraged\s+to|able\s+to\s+participate|can\s+participate|automatically\s+receive)\b/i,
  /\b(?:eligible|open\s+to)\b.{0,160}\binternational\s+(?:students?|applicants?|institutions?|undergraduates?)\b/i,
  /\b(?:degree|universit(?:y|ies)|undergraduates?|students?)\b.{0,120}\b(?:local(?:ly)?\s+(?:or|and)\s+(?:overseas|abroad|foreign)|(?:locally|malaysia)\s+or\s+(?:abroad|overseas))\b/i,
  /\b(?:di\s+)?dalam\s+(?:negara\s+)?(?:atau|dan|mahupun)\s+(?:di\s+)?luar\s+negara\b/i,
];
