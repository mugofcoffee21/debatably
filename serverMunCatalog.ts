export interface CatalogConference {
  name: string;
  locality: string;
  dateIso: string;
  committee: string;
  websiteUrl?: string;
  description: string;
  tier?: 'flagship' | 'university' | 'school' | 'international';
}

/**
 * Curated India-first Model UN conference catalog used alongside live Google Search
 * discovery so pagination and refreshes remain fast, reliable, and free of placeholders.
 */
export const INDIA_FIRST_MUN_CATALOG: CatalogConference[] = [
  // Flagship & Major Indian Conferences
  {
    name: 'Harvard Model United Nations India (HMUN India)',
    locality: 'Hyderabad, India',
    dateIso: '2026-08-14',
    committee: 'UNSC / DISEC / ECOSOC / WHO',
    websiteUrl: 'https://www.hmunindia.org',
    description: 'High school conference in India featuring General Assembly, ECOSOC, and specialized crisis committees.',
    tier: 'flagship',
  },
  {
    name: 'IIT Bombay Model United Nations (IITB MUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-10-16',
    committee: 'UNSC / UNHRC / AIPPM / Crisis',
    websiteUrl: 'https://www.iitbmun.com',
    description: 'Student-run collegiate and high school conference hosted at the IIT Bombay Powai campus.',
    tier: 'flagship',
  },
  {
    name: 'IIT Delhi Model United Nations (IITD MUN)',
    locality: 'New Delhi, India',
    dateIso: '2026-10-23',
    committee: 'UNGA / UNSC / Lok Sabha / UNCSW',
    websiteUrl: 'https://www.iitdmun.org',
    description: 'Annual conference at IIT Delhi featuring Indian parliamentary and international UN committees.',
    tier: 'flagship',
  },
  {
    name: 'Indian International Model United Nations (IIMUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-08-21',
    committee: 'UNSC / DISEC / Lok Sabha / UNEP',
    websiteUrl: 'https://www.iimun.in',
    description: 'Large multi-city school conference circuit headquartered in Mumbai with Indian and global agendas.',
    tier: 'flagship',
  },
  {
    name: 'BITS Pilani Model United Nations (BITSMUN)',
    locality: 'Pilani, India',
    dateIso: '2027-02-19',
    committee: 'UNSC / DISEC / AIPPM / JCC',
    websiteUrl: 'https://bitsmun.in',
    description: 'Collegiate conference hosted during the spring semester at BITS Pilani.',
    tier: 'university',
  },
  {
    name: 'BITS Goa Model United Nations (BITSMUN Goa)',
    locality: 'Sancoale, Goa, India',
    dateIso: '2027-01-29',
    committee: 'UNSC / ECOSOC / HCC / AIPPM',
    websiteUrl: 'https://www.bitsmungoa.in',
    description: 'Annual Model UN hosted at BITS Pilani K. K. Birla Goa Campus with crisis and GA tracks.',
    tier: 'university',
  },
  {
    name: 'BITS Hyderabad Model United Nations (BHCG MUN)',
    locality: 'Hyderabad, India',
    dateIso: '2027-02-05',
    committee: 'UNGA / UNSC / WHO / Lok Sabha',
    websiteUrl: 'https://www.bits-pilani.ac.in/hyderabad',
    description: 'University-level simulation in Hyderabad featuring policy and crisis committees.',
    tier: 'university',
  },
  {
    name: 'VIT Model United Nations (VITMUN)',
    locality: 'Vellore, India',
    dateIso: '2027-03-06',
    committee: 'UNSC / DISEC / UNHRC / AIPPM',
    websiteUrl: 'https://vit.ac.in',
    description: 'Annual conference at Vellore Institute of Technology bringing college and school delegates together.',
    tier: 'university',
  },
  {
    name: 'SRM Model United Nations (SRMMUN)',
    locality: 'Chennai, India',
    dateIso: '2027-03-19',
    committee: 'UNGA / ECOSOC / WHO / AIPPM',
    websiteUrl: 'https://www.srmist.edu.in',
    description: 'Multi-day simulation hosted at SRM Institute of Science and Technology near Chennai.',
    tier: 'university',
  },
  {
    name: 'St. Stephen’s College Model United Nations',
    locality: 'New Delhi, India',
    dateIso: '2027-02-12',
    committee: 'UNSC / UNHRC / Historical Crisis',
    websiteUrl: 'https://www.ststephens.edu',
    description: 'North Campus Delhi University conference known for debate rigor and compact specialized committees.',
    tier: 'university',
  },
  {
    name: 'Hindu College Model United Nations (HCMUN)',
    locality: 'New Delhi, India',
    dateIso: '2027-02-26',
    committee: 'DISEC / AIPPM / UNCSW / UNSC',
    websiteUrl: 'https://hinducollege.ac.in',
    description: 'Annual Delhi University circuit conference spanning UN bodies and Indian political simulations.',
    tier: 'university',
  },
  {
    name: 'Lady Shri Ram College MUN (LSR MUN)',
    locality: 'New Delhi, India',
    dateIso: '2027-03-12',
    committee: 'UNCSW / UNHRC / ECOSOC / AIPPM',
    websiteUrl: 'https://lsr.edu.in',
    description: 'South Campus conference emphasizing policy depth, human rights, and multilateral cooperation.',
    tier: 'university',
  },
  {
    name: 'Christ University Model United Nations (CULMUN)',
    locality: 'Bengaluru, India',
    dateIso: '2027-01-22',
    committee: 'UNSC / DISEC / UNHRC / Lok Sabha',
    websiteUrl: 'https://christuniversity.in',
    description: 'Collegiate conference hosted at Christ University Central Campus in Bengaluru.',
    tier: 'university',
  },
  {
    name: 'Manipal Model United Nations (MITMUN)',
    locality: 'Manipal, Karnataka, India',
    dateIso: '2027-02-13',
    committee: 'UNSC / WHO / AIPPM / Crisis',
    websiteUrl: 'https://manipal.edu',
    description: 'Coastal Karnataka university conference drawing delegations from across southern and western India.',
    tier: 'university',
  },
  {
    name: 'KIIT International Model United Nations',
    locality: 'Bhubaneswar, Odisha, India',
    dateIso: '2026-10-09',
    committee: 'UNGA / UNSC / UNEP / Lok Sabha',
    websiteUrl: 'https://kiitmun.org',
    description: 'Large eastern India student conference hosted by KIIT University in Bhubaneswar.',
    tier: 'flagship',
  },
  {
    name: 'IIT Kanpur Model United Nations (IITK MUN)',
    locality: 'Kanpur, India',
    dateIso: '2026-10-30',
    committee: 'UNSC / DISEC / AIPPM / ECOSOC',
    websiteUrl: 'https://www.iitk.ac.in',
    description: 'Annual conference organized by IIT Kanpur featuring collegiate and school tracks.',
    tier: 'university',
  },
  {
    name: 'IIT Kharagpur Model United Nations (KgpMUN)',
    locality: 'Kharagpur, West Bengal, India',
    dateIso: '2027-01-15',
    committee: 'UNGA / UNSC / AIPPM / Crisis',
    websiteUrl: 'https://www.iitkgp.ac.in',
    description: 'Eastern India collegiate conference held at IIT Kharagpur.',
    tier: 'university',
  },
  {
    name: 'IIT Roorkee Model United Nations (IITR MUN)',
    locality: 'Roorkee, Uttarakhand, India',
    dateIso: '2027-03-20',
    committee: 'UNSC / UNEP / ECOSOC / Lok Sabha',
    websiteUrl: 'https://www.iitr.ac.in',
    description: 'North India university MUN hosted at IIT Roorkee with policy and parliamentary committees.',
    tier: 'university',
  },
  {
    name: 'IIT Guwahati Model United Nations (IITG MUN)',
    locality: 'Guwahati, Assam, India',
    dateIso: '2027-02-06',
    committee: 'UNGA / UNSC / WHO / AIPPM',
    websiteUrl: 'https://www.iitg.ac.in',
    description: 'Northeast India’s prominent collegiate MUN hosted at IIT Guwahati.',
    tier: 'university',
  },
  {
    name: 'IIT Madras Model United Nations (IITM MUN)',
    locality: 'Chennai, India',
    dateIso: '2027-01-09',
    committee: 'UNSC / DISEC / UNHRC / Crisis',
    websiteUrl: 'https://www.iitm.ac.in',
    description: 'Annual debate simulation hosted at IIT Madras in Chennai.',
    tier: 'university',
  },
  {
    name: 'NLSIU Model United Nations',
    locality: 'Bengaluru, India',
    dateIso: '2027-02-20',
    committee: 'ICJ / UNSC / UNHRC / Legal',
    websiteUrl: 'https://www.nls.ac.in',
    description: 'Law-focused simulation hosted at National Law School of India University, Bengaluru.',
    tier: 'university',
  },
  {
    name: 'NALSAR Model United Nations',
    locality: 'Hyderabad, India',
    dateIso: '2027-03-13',
    committee: 'ICJ / UNSC / Sixth Committee / AIPPM',
    websiteUrl: 'https://www.nalsar.ac.in',
    description: 'International law and diplomacy conference hosted in Hyderabad.',
    tier: 'university',
  },
  {
    name: 'NUJS Model United Nations',
    locality: 'Kolkata, India',
    dateIso: '2027-01-23',
    committee: 'ICJ / UNSC / UNHRC / AIPPM',
    websiteUrl: 'https://www.nujs.edu',
    description: 'West Bengal law university conference focused on legal drafting and committee procedure.',
    tier: 'university',
  },
  {
    name: 'Jadavpur University MUN',
    locality: 'Kolkata, India',
    dateIso: '2027-02-27',
    committee: 'DISEC / UNHRC / AIPPM / JCC',
    websiteUrl: 'https://jadavpuruniversity.in',
    description: 'Collegiate conference in Kolkata known for intense debate and accessible student registration.',
    tier: 'university',
  },
  {
    name: 'Presidency University Model United Nations',
    locality: 'Kolkata, India',
    dateIso: '2027-03-26',
    committee: 'UNGA / ECOSOC / Historical / AIPPM',
    websiteUrl: 'https://www.presiuniv.ac.in',
    description: 'Annual student-run simulation hosted at Presidency University, Kolkata.',
    tier: 'university',
  },
  {
    name: 'Symbiosis Model United Nations (SymbMUN)',
    locality: 'Pune, India',
    dateIso: '2027-01-30',
    committee: 'UNSC / UNHRC / ECOSOC / AIPPM',
    websiteUrl: 'https://www.siu.edu.in',
    description: 'Pune circuit conference featuring undergraduate and junior college committees.',
    tier: 'university',
  },
  {
    name: 'COEP Model United Nations',
    locality: 'Pune, India',
    dateIso: '2027-02-14',
    committee: 'UNGA / DISEC / Lok Sabha / UNEP',
    websiteUrl: 'https://www.coeptech.ac.in',
    description: 'College and city-level conference held in central Pune.',
    tier: 'university',
  },
  {
    name: 'Amity International Model United Nations (AIMUN)',
    locality: 'Noida, India',
    dateIso: '2026-11-12',
    committee: 'UNSC / DISEC / UNESCO / WHO',
    websiteUrl: 'https://www.amity.edu',
    description: 'NCR school and university simulation bringing together delegations from across northern India.',
    tier: 'school',
  },
  // Smaller & Iconic School/City Indian MUNs
  {
    name: 'The Doon School Model United Nations (DSMUN)',
    locality: 'Dehradun, India',
    dateIso: '2026-08-19',
    committee: 'UNSC / DISEC / Historical / ICJ',
    websiteUrl: 'https://www.doonschool.com',
    description: 'Residential high school conference held annually on campus in Dehradun.',
    tier: 'school',
  },
  {
    name: 'Mayo College Model United Nations (MCMUN)',
    locality: 'Ajmer, Rajasthan, India',
    dateIso: '2026-09-18',
    committee: 'UNSC / Lok Sabha / UNHRC / Crisis',
    websiteUrl: 'https://www.mayocollege.com',
    description: 'Heritage boarding school conference in Rajasthan welcoming school delegations nationwide.',
    tier: 'school',
  },
  {
    name: 'Welham Girls’ School MUN (WGMUN)',
    locality: 'Dehradun, India',
    dateIso: '2026-10-02',
    committee: 'UNCSW / UNHRC / DISEC / UNEP',
    websiteUrl: 'https://www.welhamgirls.com',
    description: 'High school conference in Dehradun emphasizing structured debate and policy papers.',
    tier: 'school',
  },
  {
    name: 'DPS R.K. Puram Model United Nations',
    locality: 'New Delhi, India',
    dateIso: '2026-11-06',
    committee: 'UNSC / DISEC / AIPPM / JCC',
    websiteUrl: 'https://dpsrkp.net',
    description: 'Well-known Delhi school conference with training tracks for first-time delegates.',
    tier: 'school',
  },
  {
    name: 'Cathedral Model United Nations (CMUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-08-07',
    committee: 'UNSC / ECOSOC / HCC / Lok Sabha',
    websiteUrl: 'https://cathedral-school.com',
    description: 'Historic South Mumbai school conference hosting compact high-debate committees.',
    tier: 'school',
  },
  {
    name: 'Oberoi International School MUN (OISMUN)',
    locality: 'Mumbai, India',
    dateIso: '2026-10-10',
    committee: 'UNGA / UNEP / UNHRC / Crisis',
    websiteUrl: 'https://www.oberoi-is.org',
    description: 'High school conference in Mumbai following international rules of procedure.',
    tier: 'school',
  },
  {
    name: 'Jaipur Model United Nations (JMUN)',
    locality: 'Jaipur, India',
    dateIso: '2026-11-21',
    committee: 'UNSC / AIPPM / WHO / UNCSW',
    websiteUrl: 'https://www.jaipurmun.org',
    description: 'City-level school and college conference in Rajasthan open to independent delegates.',
    tier: 'school',
  },
  {
    name: 'Chandigarh Model United Nations (CMUN)',
    locality: 'Chandigarh, India',
    dateIso: '2026-11-28',
    committee: 'UNGA / DISEC / Lok Sabha / UNHRC',
    websiteUrl: 'https://www.chandigarhmun.com',
    description: 'Regional Tricity conference welcoming school and college delegates from Punjab, Haryana, and Chandigarh.',
    tier: 'school',
  },
  {
    name: 'Ahmedabad Model United Nations (AMUN)',
    locality: 'Ahmedabad, Gujarat, India',
    dateIso: '2026-12-05',
    committee: 'UNSC / ECOSOC / AIPPM / UNEP',
    websiteUrl: 'https://www.cept.ac.in',
    description: 'Gujarat city-circuit simulation encouraging first-time and experienced school delegates.',
    tier: 'school',
  },
  {
    name: 'Kochi Model United Nations (KMUN)',
    locality: 'Kochi, Kerala, India',
    dateIso: '2026-12-12',
    committee: 'UNGA / WHO / UNHRC / Lok Sabha',
    websiteUrl: 'https://www.cusat.ac.in',
    description: 'Kerala regional conference hosting accessible school and university committees.',
    tier: 'school',
  },
  {
    name: 'Lucknow Model United Nations (LMUN)',
    locality: 'Lucknow, Uttar Pradesh, India',
    dateIso: '2026-12-19',
    committee: 'UNSC / AIPPM / UNCSW / DISEC',
    websiteUrl: 'https://www.lkouniv.ac.in',
    description: 'Regional North India conference welcoming local school and university teams.',
    tier: 'school',
  },
  {
    name: 'Indore Model United Nations (IMUN Indore)',
    locality: 'Indore, Madhya Pradesh, India',
    dateIso: '2027-01-16',
    committee: 'UNGA / DISEC / Lok Sabha / UNEP',
    websiteUrl: 'https://www.iimidr.ac.in',
    description: 'Central India conference with beginner-friendly General Assembly and Indian committees.',
    tier: 'school',
  },
  // International Flagships
  {
    name: 'Harvard Model United Nations (HMUN)',
    locality: 'Boston, USA',
    dateIso: '2027-01-28',
    committee: 'UNSC / DISEC / ECOSOC',
    websiteUrl: 'https://harvardmun.org',
    description: 'Four-day international high school conference featuring General Assembly, ECOSOC, and Specialized Agencies.',
    tier: 'international',
  },
  {
    name: 'THIMUN The Hague',
    locality: 'The Hague, Netherlands',
    dateIso: '2027-01-25',
    committee: 'GA1 / Human Rights / ICJ',
    websiteUrl: 'https://www.thimun.org',
    description: 'International student conference hosted at the World Forum in The Hague following THIMUN rules of procedure.',
    tier: 'international',
  },
  {
    name: 'Yale Model United Nations (YMUN)',
    locality: 'New Haven, USA',
    dateIso: '2027-01-21',
    committee: 'WHO / Crisis / Historical',
    websiteUrl: 'https://ymun.org',
    description: 'High school conference featuring General Assembly committees and crisis cabinets.',
    tier: 'international',
  },
  {
    name: 'Berkeley Model United Nations (BMUN)',
    locality: 'Berkeley, USA',
    dateIso: '2027-03-05',
    committee: 'UNEP / NATO / Crisis',
    websiteUrl: 'https://bmun.org',
    description: 'West Coast conference focused on crisis training, policy feedback, and bloc building.',
    tier: 'international',
  },
  {
    name: 'Oxford International Model United Nations (OxIMUN)',
    locality: 'Oxford, United Kingdom',
    dateIso: '2026-11-13',
    committee: 'UNSC / DISEC / Historical Crisis',
    websiteUrl: 'https://www.oximun.org',
    description: 'Annual collegiate conference hosted across venues in Oxford.',
    tier: 'international',
  },
  {
    name: 'Cambridge University Model United Nations (CUIMUN)',
    locality: 'Cambridge, United Kingdom',
    dateIso: '2027-02-05',
    committee: 'UNSC / NATO / JCC / ECOSOC',
    websiteUrl: 'https://cuimun.com',
    description: 'Collegiate simulation held across historic Cambridge colleges.',
    tier: 'international',
  },
  {
    name: 'London International Model United Nations (LIMUN)',
    locality: 'London, United Kingdom',
    dateIso: '2027-02-26',
    committee: 'UNSC / DISEC / UNHRC / WHO',
    websiteUrl: 'https://limun.org.uk',
    description: 'Major European university-level MUN held in central London.',
    tier: 'international',
  },
  {
    name: 'Singapore Model United Nations (SMUN)',
    locality: 'Singapore',
    dateIso: '2027-06-02',
    committee: 'ASEAN / UNSC / DISEC / Crisis',
    websiteUrl: 'https://www.smun.org.sg',
    description: 'Annual Asia-Pacific conference hosted at the National University of Singapore.',
    tier: 'international',
  },
];

export function filterCatalogConferences(input: {
  locality?: string;
  committee?: string;
  queryText?: string;
  excludeNames?: string[];
  limit?: number;
}): { conferences: CatalogConference[]; hasMore: boolean; totalMatched: number } {
  const loc = (input.locality || '').trim().toLowerCase();
  const com = (input.committee || '').trim().toLowerCase();
  const q = (input.queryText || '').trim().toLowerCase();
  const excluded = new Set(
    (input.excludeNames || []).map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const pageLimit = Math.max(1, Math.min(20, input.limit ?? 8));

  const matched = INDIA_FIRST_MUN_CATALOG.filter((item) => {
    const locHit = !loc || item.locality.toLowerCase().includes(loc);
    const comHit = !com || item.committee.toLowerCase().includes(com);
    const qHit =
      !q ||
      `${item.name} ${item.locality} ${item.committee} ${item.description}`.toLowerCase().includes(q);
    return locHit && comHit && qHit;
  });

  // Sort India-first, then ascending date
  const ordered = [...matched].sort((a, b) => {
    const aIndia = a.locality.toLowerCase().includes('india') ? 0 : 1;
    const bIndia = b.locality.toLowerCase().includes('india') ? 0 : 1;
    if (aIndia !== bIndia) return aIndia - bIndia;
    return a.dateIso.localeCompare(b.dateIso);
  });

  const remaining = ordered.filter((item) => !excluded.has(item.name.trim().toLowerCase()));
  const batch = remaining.slice(0, pageLimit);

  return {
    conferences: batch,
    hasMore: remaining.length > batch.length,
    totalMatched: ordered.length,
  };
}
