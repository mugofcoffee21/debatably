import type { PublicResource, ResourceCategory } from './src/utils/resourcesLogic.ts';

/**
 * Curated index of verified, permanent public official archives, UN library portals,
 * landmark passed UN resolutions, economic surveys, drafting guides, and public debate forums.
 * Zero fabricated citations or unofficial URLs.
 */
export const PUBLIC_RESOURCES_CATALOG: PublicResource[] = [
  // UN Resolutions & Official Docs
  {
    id: 'un-digital-library',
    title: 'United Nations Digital Library',
    category: 'un_resolutions',
    sourceName: 'UN Digital Library',
    url: 'https://digitallibrary.un.org/',
    description:
      'Official repository for UN documents, voting records, speeches, maps, General Assembly and Security Council resolutions, and public publications.',
    referenceCode: 'UN Primary Archive',
    yearLabel: '1946–Present',
  },
  {
    id: 'un-ods',
    title: 'Official Document System of the United Nations (ODS)',
    category: 'un_resolutions',
    sourceName: 'United Nations',
    url: 'https://documents.un.org/',
    description:
      'Full-text public search across all types of official UN documentation, including passed resolutions, drafts, meeting records, and Secretariat reports since 1993.',
    referenceCode: 'ODS Portal',
    yearLabel: 'Live Archive',
  },
  {
    id: 'un-charter',
    title: 'Charter of the United Nations (Full Text)',
    category: 'un_resolutions',
    sourceName: 'United Nations',
    url: 'https://www.un.org/en/about-us/un-charter/full-text',
    description:
      'The foundational treaty of the United Nations, covering Chapters I–XIX including sovereign equality, Security Council powers, and peaceful dispute settlement.',
    referenceCode: 'UN Charter',
    yearLabel: '1945',
  },
  {
    id: 'un-udhr',
    title: 'Universal Declaration of Human Rights (UDHR)',
    category: 'un_resolutions',
    sourceName: 'United Nations',
    url: 'https://www.un.org/en/about-us/universal-declaration-of-human-rights',
    description:
      'Landmark General Assembly resolution establishing fundamental human rights universally protected across UN member states.',
    referenceCode: 'A/RES/217(III)',
    yearLabel: '1948',
  },
  {
    id: 'un-sc-resolutions',
    title: 'UN Security Council Resolutions Archive',
    category: 'un_resolutions',
    sourceName: 'UN Security Council',
    url: 'https://www.un.org/securitycouncil/content/resolutions-0',
    description:
      'Chronological public index of adopted Security Council resolutions organized by year with direct links to official multilingual PDF texts.',
    referenceCode: 'S/RES Archive',
    yearLabel: '1946–Present',
  },
  {
    id: 'un-ga-resolutions',
    title: 'UN General Assembly Resolutions by Session',
    category: 'un_resolutions',
    sourceName: 'UN General Assembly',
    url: 'https://www.un.org/en/ga/documents/resolutions.shtml',
    description:
      'Session-by-session archive of General Assembly adopted resolutions, ideal for citing precedent and operative clause language in GA committees.',
    referenceCode: 'A/RES Archive',
    yearLabel: 'All Sessions',
  },
  {
    id: 'un-agenda-2030',
    title: 'Transforming Our World: 2030 Agenda for Sustainable Development',
    category: 'un_resolutions',
    sourceName: 'UN SDGs',
    url: 'https://sdgs.un.org/2030agenda',
    description:
      'Passed General Assembly resolution defining the 17 Sustainable Development Goals and 169 targets cited across ECOSOC, UNEP, and UNDP committees.',
    referenceCode: 'A/RES/70/1',
    yearLabel: '2015',
  },
  {
    id: 'un-treaty-collection',
    title: 'United Nations Treaty Collection',
    category: 'un_resolutions',
    sourceName: 'UN Office of Legal Affairs',
    url: 'https://treaties.un.org/',
    description:
      'Authoritative public database of multilateral treaties deposited with the Secretary-General, ratification statuses, declarations, and reservations.',
    referenceCode: 'UNTS',
    yearLabel: 'Live Registry',
  },
  {
    id: 'icj-cases',
    title: 'International Court of Justice — Cases & Advisory Opinions',
    category: 'un_resolutions',
    sourceName: 'ICJ',
    url: 'https://www.icj-cij.org/cases',
    description:
      'Public judgments, orders, pleadings, and advisory opinions from the principal judicial organ of the United Nations.',
    referenceCode: 'ICJ Docket',
    yearLabel: '1947–Present',
  },

  // UN Library & Reports
  {
    id: 'dag-hammarskjold-library',
    title: 'Dag Hammarskjöld Library Research Guides',
    category: 'un_agencies',
    sourceName: 'UN Library',
    url: 'https://research.un.org/en',
    description:
      'Curated official guides explaining how to research UN documentation, resolutions, Security Council vetoes, international law, and member state voting.',
    referenceCode: 'Research Guides',
    yearLabel: 'Updated Ongoing',
  },
  {
    id: 'un-sdg-reports',
    title: 'UN Sustainable Development Goals Report Hub',
    category: 'un_agencies',
    sourceName: 'UN DESA',
    url: 'https://unstats.un.org/sdgs/report/',
    description:
      'Annual global progress reports and statistical indicators tracking poverty, climate action, education, health, and infrastructure across regions.',
    referenceCode: 'UNSD Annual',
    yearLabel: 'Annual',
  },
  {
    id: 'undp-hdr',
    title: 'UNDP Human Development Reports',
    category: 'un_agencies',
    sourceName: 'UNDP',
    url: 'https://hdr.undp.org/',
    description:
      'Global Human Development Index (HDI) rankings, inequality datasets, and flagship annual analysis papers on health, education, and living standards.',
    referenceCode: 'HDR Archive',
    yearLabel: 'Annual',
  },
  {
    id: 'unhcr-global-trends',
    title: 'UNHCR Global Trends & Refugee Data Finder',
    category: 'un_agencies',
    sourceName: 'UNHCR',
    url: 'https://www.unhcr.org/global-trends',
    description:
      'Official annual displacement figures, asylum statistics, and legal protection briefs for Human Rights, UNGA Third Committee, and crisis debates.',
    referenceCode: 'Global Trends',
    yearLabel: 'Annual',
  },
  {
    id: 'who-publications',
    title: 'World Health Organization — Data & Global Health Reports',
    category: 'un_agencies',
    sourceName: 'WHO',
    url: 'https://www.who.int/data',
    description:
      'Public epidemiological datasets, World Health Statistics reports, and official policy briefs supporting WHO and ECOSOC committees.',
    referenceCode: 'WHO Data Hub',
    yearLabel: 'Live Data',
  },
  {
    id: 'ipcc-reports',
    title: 'IPCC Climate Change Assessment Reports',
    category: 'un_agencies',
    sourceName: 'IPCC',
    url: 'https://www.ipcc.ch/reports/',
    description:
      'Peer-reviewed scientific synthesis reports, AR6 summaries for policymakers, and climate mitigation pathways relied on in UNEP and UNFCCC simulations.',
    referenceCode: 'AR6 / Special Reports',
    yearLabel: 'Official Archive',
  },
  {
    id: 'un-disarmament-library',
    title: 'UN Office for Disarmament Affairs (UNODA) Publications',
    category: 'un_agencies',
    sourceName: 'UNODA',
    url: 'https://disarmament.unoda.org/publications/',
    description:
      'Disarmament yearbooks, treaty factsheets (NPT, CTBT, ATT, CWC), and policy papers tailored for DISEC committees.',
    referenceCode: 'UNODA Library',
    yearLabel: 'Archive',
  },

  // Economic Surveys & Data
  {
    id: 'india-economic-survey',
    title: 'Economic Survey of India (Union Budget Archive)',
    category: 'economic_surveys',
    sourceName: 'Ministry of Finance, India',
    url: 'https://www.indiabudget.gov.in/economicsurvey/',
    description:
      'Official annual flagship review of India’s macroeconomic performance, inflation, trade, agriculture, energy, and digital infrastructure—essential for AIPPM, Lok Sabha, and Indian economy committees.',
    referenceCode: 'Gov of India',
    yearLabel: 'Annual',
  },
  {
    id: 'imf-weo',
    title: 'IMF World Economic Outlook (WEO) Reports',
    category: 'economic_surveys',
    sourceName: 'IMF',
    url: 'https://www.imf.org/en/Publications/WEO',
    description:
      'Twice-yearly global GDP growth forecasts, sovereign debt assessments, inflation projections, and fiscal policy chapters.',
    referenceCode: 'IMF WEO',
    yearLabel: 'Bi-Annual',
  },
  {
    id: 'world-bank-okr',
    title: 'World Bank Open Knowledge Repository & WDR',
    category: 'economic_surveys',
    sourceName: 'World Bank',
    url: 'https://openknowledge.worldbank.org/',
    description:
      'Open-access archive of World Development Reports, working papers, regional economic updates, and development policy research.',
    referenceCode: 'WDR / OKR',
    yearLabel: 'Open Access',
  },
  {
    id: 'world-bank-data',
    title: 'World Bank Open Data Indicators',
    category: 'economic_surveys',
    sourceName: 'World Bank',
    url: 'https://data.worldbank.org/',
    description:
      'Free country-by-country macro indicators covering GDP, literacy, emissions, poverty rates, debt, and demographics for evidence-backed speeches.',
    referenceCode: 'WDI Dataset',
    yearLabel: 'Live Data',
  },
  {
    id: 'oecd-economic-outlook',
    title: 'OECD Economic Outlook & Policy Surveys',
    category: 'economic_surveys',
    sourceName: 'OECD',
    url: 'https://www.oecd.org/en/publications/oecd-economic-outlook.html',
    description:
      'Comparative economic surveys, trade forecasts, and structural policy recommendations covering OECD and major partner economies.',
    referenceCode: 'OECD Outlook',
    yearLabel: 'Bi-Annual',
  },
  {
    id: 'wto-world-trade-report',
    title: 'WTO World Trade Reports',
    category: 'economic_surveys',
    sourceName: 'WTO',
    url: 'https://www.wto.org/english/res_e/publications_e/wtr_e.htm',
    description:
      'Annual flagship reports examining global supply chains, tariffs, digital trade, subsidies, and multilateral trade governance.',
    referenceCode: 'WTO Annual',
    yearLabel: 'Annual',
  },
  {
    id: 'rbi-publications',
    title: 'Reserve Bank of India — Annual Report & Publications',
    category: 'economic_surveys',
    sourceName: 'RBI',
    url: 'https://www.rbi.org.in/Scripts/AnnualReportPublications.aspx',
    description:
      'Monetary policy reviews, banking stability assessments, forex reserve trends, and Indian macroeconomic statistics.',
    referenceCode: 'RBI Archive',
    yearLabel: 'Annual',
  },

  // Position Papers & Drafting
  {
    id: 'unausa-mun-prep',
    title: 'UNA-USA Model UN Preparation & Position Papers Guide',
    category: 'position_papers',
    sourceName: 'UNA-USA',
    url: 'https://unausa.org/model-un/',
    description:
      'Official educational framework covering position paper structure, country policy research, resolution writing, and diplomatic formatting.',
    referenceCode: 'UNA-USA',
    yearLabel: 'Guide',
  },
  {
    id: 'best-delegate-position-paper',
    title: 'Best Delegate — How to Write a Winning Position Paper',
    category: 'position_papers',
    sourceName: 'Best Delegate',
    url: 'https://bestdelegate.com/how-to-write-a-winning-position-paper/',
    description:
      'Step-by-step guide covering topic background, past UN actions, country policy alignment, and actionable proposed solutions.',
    referenceCode: 'Drafting Guide',
    yearLabel: 'Reference',
  },
  {
    id: 'un-official-mun-guide',
    title: 'United Nations Official Model UN Guide',
    category: 'position_papers',
    sourceName: 'United Nations',
    url: 'https://www.un.org/en/mun',
    description:
      'Official UN guide describing authentic General Assembly and Security Council drafting practices, consensus building, and committee workflows.',
    referenceCode: 'UN4MUN',
    yearLabel: 'Official Guide',
  },
  {
    id: 'wisemee-resolution-guide',
    title: 'WiseMee — How to Write a Model UN Resolution',
    category: 'position_papers',
    sourceName: 'WiseMee',
    url: 'https://www.wisemee.com/how-to-write-a-mun-resolution/',
    description:
      'Practical breakdown of preambulatory and operative clauses, formatting conventions, sub-clauses, and sponsors vs. signatories.',
    referenceCode: 'Resolution Guide',
    yearLabel: 'Reference',
  },

  // MUN Procedure & Guides
  {
    id: 'un-rules-of-procedure',
    title: 'UN General Assembly Rules of Procedure',
    category: 'mun_guides',
    sourceName: 'UN General Assembly',
    url: 'https://www.un.org/en/ga/about/ropga/',
    description:
      'Official parliamentary rules governing plenary debate, voting majorities, amendments, points of order, and committee governance.',
    referenceCode: 'A/520',
    yearLabel: 'Official Rules',
  },
  {
    id: 'best-delegate-rop',
    title: 'Best Delegate — Rules of Procedure Cheat Sheet',
    category: 'mun_guides',
    sourceName: 'Best Delegate',
    url: 'https://bestdelegate.com/model-un-made-easy-how-to-make-motions-and-points/',
    description:
      'Quick reference covering points of personal privilege, order, parliamentary inquiry, moderated/unmoderated caucuses, and voting motions.',
    referenceCode: 'RoP Guide',
    yearLabel: 'Reference',
  },
  {
    id: 'wisemee-crisis-guide',
    title: 'WiseMee — Crisis Committee & Directive Guide',
    category: 'mun_guides',
    sourceName: 'WiseMee',
    url: 'https://www.wisemee.com/crisis-mun/',
    description:
      'Guide to portfolio powers, joint crisis committees, action-oriented directives, and backroom note strategy.',
    referenceCode: 'Crisis Guide',
    yearLabel: 'Reference',
  },
  {
    id: 'thimun-rules',
    title: 'THIMUN Foundation Resources & Procedure Notes',
    category: 'mun_guides',
    sourceName: 'THIMUN',
    url: 'https://www.thimun.org/',
    description:
      'Official THIMUN conference framework widely used across international and Indian school circuits for lobbying and clause debate.',
    referenceCode: 'THIMUN',
    yearLabel: 'Framework',
  },

  // Debate Forums & Archives
  {
    id: 'reddit-mun-forum',
    title: 'r/MUN — Public Student Debate & MUN Community Forum',
    category: 'debate_forums',
    sourceName: 'Reddit Forum',
    url: 'https://www.reddit.com/r/MUN/',
    description:
      'Large public discussion forum where delegates, chairs, and secretariat teams trade position paper feedback, research tips, and circuit advice.',
    referenceCode: 'Public Forum',
    yearLabel: 'Community',
  },
  {
    id: 'reddit-debate-forum',
    title: 'r/Debate — Public Competitive Debate Forum',
    category: 'debate_forums',
    sourceName: 'Reddit Forum',
    url: 'https://www.reddit.com/r/Debate/',
    description:
      'Active public forum for parliamentary, policy, Lincoln-Douglas, and public forum debaters sharing cases, rebuttals, and judging insights.',
    referenceCode: 'Public Forum',
    yearLabel: 'Community',
  },
  {
    id: 'wudc-resources',
    title: 'World Universities Debating Championship (WUDC) Hub',
    category: 'debate_forums',
    sourceName: 'World Debate',
    url: 'https://www.worlddebate.com/',
    description:
      'Global hub for British Parliamentary debating rules, equity guides, adjudication standards, and past tournament motion archives.',
    referenceCode: 'BP / WUDC',
    yearLabel: 'Archive',
  },
  {
    id: 'wsdc-debate-guide',
    title: 'World Schools Debating Championships (WSDC)',
    category: 'debate_forums',
    sourceName: 'WSDC',
    url: 'https://www.schoolsdebate.com/',
    description:
      'Official international schools debating championship rules, speaker role breakdowns, and judging rubrics useful across all debate formats.',
    referenceCode: 'WSDC Format',
    yearLabel: 'Official Hub',
  },
  {
    id: 'best-delegate-blog',
    title: 'Best Delegate — Strategy & Global MUN Forum Articles',
    category: 'debate_forums',
    sourceName: 'Best Delegate',
    url: 'https://bestdelegate.com/',
    description:
      'Long-running public MUN knowledge hub featuring delegate prep guides, chair advice, research checklists, and circuit insights.',
    referenceCode: 'MUN Hub',
    yearLabel: 'Updated Ongoing',
  },
];

export function filterCatalogResources(options: {
  category?: string;
  queryText?: string;
  excludeUrls?: string[];
  limit?: number;
}): { resources: PublicResource[]; totalMatched: number } {
  const cat = (options.category || 'all').trim().toLowerCase();
  const q = (options.queryText || '').trim().toLowerCase();
  const exclude = new Set((options.excludeUrls || []).map((u) => u.trim().toLowerCase()));
  const limit = Math.max(1, Math.min(60, options.limit || 40));

  const matched = PUBLIC_RESOURCES_CATALOG.filter((item) => {
    if (exclude.has(item.url.toLowerCase())) return false;
    if (cat !== 'all' && item.category !== (cat as ResourceCategory)) return false;
    if (!q) return true;
    const hay = `${item.title} ${item.sourceName} ${item.description} ${item.referenceCode || ''} ${item.yearLabel || ''}`.toLowerCase();
    return hay.includes(q);
  });

  return {
    resources: matched.slice(0, limit),
    totalMatched: matched.length,
  };
}
