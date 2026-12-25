import { jsPDF } from 'jspdf';
import {
  buildPdfFilename,
  computeRosterSummary,
  formatTimerDisplay,
  parseDocumentBlocks,
  type MunRole,
  type RosterEntryItem,
} from './munLogic';
import {
  summarizeChairSessionLog,
  type ChairSessionLogEntry,
} from './securityAndBackup';

export interface PdfExportPayload {
  title: string;
  docType: string;
  conferenceName: string;
  committeeName?: string;
  delegation?: string;
  preparedBy?: string;
  role: MunRole;
  dateLabel?: string;
  bodyText: string;
  includeRoster?: boolean;
  roster?: RosterEntryItem[];
}

const ROLE_DISPLAY: Record<MunRole, string> = {
  delegate: 'Delegate',
  oc: 'Organizing Committee',
  chair: 'Committee Chair',
};

// Replace characters not supported by PDF standard WinAnsi Times font so output never shows garbled glyphs
function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, ' - ')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF•]/g, '');
}

export function exportCommitteePdf(payload: PdfExportPayload): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 612pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 792pt
  const marginX = 56;
  const contentWidth = pageWidth - marginX * 2;
  const topStart = 58;
  const bottomLimit = pageHeight - 58;

  const inkDark: [number, number, number] = [29, 34, 48];
  const inkMuted: [number, number, number] = [74, 68, 99];
  const calmBlue: [number, number, number] = [75, 118, 168];
  const softBorder: [number, number, number] = [212, 204, 226];
  const softTint: [number, number, number] = [247, 245, 251];

  let y = topStart;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = topStart;
    }
  };

  // Top formal accent bar
  doc.setFillColor(...calmBlue);
  doc.rect(marginX, y - 16, contentWidth, 3.5, 'F');

  // Eyebrow: docType & Debatably mark
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...calmBlue);
  doc.text(sanitizePdfText(payload.docType.toUpperCase()), marginX, y + 4);

  doc.setFont('times', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(...inkMuted);
  doc.text('Debatably Committee Dossier', pageWidth - marginX, y + 4, { align: 'right' });

  y += 28;

  // Document title
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...inkDark);
  const titleLines = doc.splitTextToSize(sanitizePdfText(payload.title || 'Committee Document'), contentWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 25 + 6;

  // Subtle conference subtitle line
  doc.setFont('times', 'italic');
  doc.setFontSize(12);
  doc.setTextColor(...inkMuted);
  const subtitleParts = [
    payload.conferenceName,
    payload.committeeName,
    payload.dateLabel || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
  ].filter(Boolean);
  doc.text(sanitizePdfText(subtitleParts.join('  ·  ')), marginX, y);
  y += 18;

  // Metadata card grid
  const metaItems: Array<{ label: string; value: string }> = [
    { label: 'CONFERENCE', value: payload.conferenceName || '—' },
    { label: 'COMMITTEE', value: payload.committeeName || 'General Committee' },
    {
      label: payload.role === 'delegate' ? 'DELEGATION' : payload.role === 'chair' ? 'DAIS ROLE' : 'OC TEAM',
      value: payload.delegation || ROLE_DISPLAY[payload.role],
    },
    {
      label: 'PREPARED BY',
      value: payload.preparedBy || ROLE_DISPLAY[payload.role],
    },
  ];

  const boxHeight = 52;
  doc.setFillColor(...softTint);
  doc.setDrawColor(...softBorder);
  doc.setLineWidth(0.75);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 4, 4, 'FD');

  const colWidth = contentWidth / 2;
  metaItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cellX = marginX + 14 + col * colWidth;
    const cellY = y + 17 + row * 21;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...calmBlue);
    doc.text(item.label, cellX, cellY);

    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(...inkDark);
    const truncated = doc.splitTextToSize(sanitizePdfText(item.value), colWidth - 96)[0] || '';
    doc.text(truncated, cellX + 74, cellY);
  });

  y += boxHeight + 24;

  // Render parsed Markdown body blocks
  const blocks = parseDocumentBlocks(payload.bodyText || '');

  for (const block of blocks) {
    if (block.type === 'spacer') {
      y += 8;
      continue;
    }

    if (block.type === 'divider') {
      ensureSpace(20);
      doc.setDrawColor(...softBorder);
      doc.setLineWidth(0.6);
      doc.line(marginX, y + 6, pageWidth - marginX, y + 6);
      y += 18;
      continue;
    }

    if (block.type === 'heading') {
      ensureSpace(34);
      y += 6;
      doc.setFont('times', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...inkDark);
      const lines = doc.splitTextToSize(sanitizePdfText(block.text), contentWidth) as string[];
      doc.text(lines, marginX, y);
      y += lines.length * 18;
      doc.setDrawColor(...calmBlue);
      doc.setLineWidth(0.8);
      doc.line(marginX, y - 10, marginX + 64, y - 10);
      y += 4;
      continue;
    }

    if (block.type === 'subheading') {
      ensureSpace(26);
      y += 4;
      doc.setFont('times', 'bolditalic');
      doc.setFontSize(11.8);
      doc.setTextColor(...inkDark);
      const lines = doc.splitTextToSize(sanitizePdfText(block.text), contentWidth) as string[];
      doc.text(lines, marginX, y);
      y += lines.length * 16 + 2;
      continue;
    }

    if (block.type === 'bullet' || block.type === 'clause') {
      const markerText = sanitizePdfText(block.marker || '•');
      const indentX = block.type === 'clause' ? marginX + 24 : marginX + 18;
      const bodyW = pageWidth - marginX - indentX;
      const fullText = block.boldPrefix
        ? `${block.boldPrefix} ${block.text}`.trim()
        : block.text;
      const safeFull = sanitizePdfText(fullText);

      doc.setFont('times', 'normal');
      doc.setFontSize(11);
      const wrapped = doc.splitTextToSize(safeFull, bodyW) as string[];
      ensureSpace(wrapped.length * 15.5 + 4);

      doc.setFont('times', 'bold');
      doc.setTextColor(...calmBlue);
      doc.text(markerText, marginX + 4, y);

      doc.setTextColor(...inkDark);
      if (block.boldPrefix && wrapped.length > 0) {
        const prefixSafe = sanitizePdfText(block.boldPrefix);
        doc.setFont('times', 'bold');
        doc.text(prefixSafe, indentX, y);
        const prefixW = doc.getTextWidth(prefixSafe + ' ');
        doc.setFont('times', 'normal');
        const remainderFirst = wrapped[0].slice(prefixSafe.length).trimStart();
        if (remainderFirst) {
          doc.text(remainderFirst, indentX + prefixW, y);
        }
        if (wrapped.length > 1) {
          doc.text(wrapped.slice(1), indentX, y + 15.5);
        }
      } else {
        doc.setFont('times', 'normal');
        doc.text(wrapped, indentX, y);
      }
      y += wrapped.length * 15.5 + 4;
      continue;
    }

    // Standard paragraph
    const fullText = block.boldPrefix
      ? `${block.boldPrefix}: ${block.text}`.trim()
      : block.text;
    const safeText = sanitizePdfText(fullText);
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    const wrapped = doc.splitTextToSize(safeText, contentWidth) as string[];
    ensureSpace(wrapped.length * 15.5 + 4);

    doc.setTextColor(...inkDark);
    if (block.boldPrefix && wrapped.length > 0) {
      const prefixSafe = sanitizePdfText(`${block.boldPrefix}:`);
      doc.setFont('times', 'bold');
      doc.text(prefixSafe, marginX, y);
      const prefixW = doc.getTextWidth(prefixSafe + ' ');
      doc.setFont('times', 'normal');
      const remainderFirst = wrapped[0].slice(prefixSafe.length).trimStart();
      if (remainderFirst) {
        doc.text(remainderFirst, marginX + prefixW, y);
      }
      if (wrapped.length > 1) {
        doc.text(wrapped.slice(1), marginX, y + 15.5);
      }
    } else {
      doc.text(wrapped, marginX, y);
    }
    y += wrapped.length * 15.5 + 4;
  }

  // Optional Committee Roster Appendix
  if (payload.includeRoster && payload.roster && payload.roster.length > 0) {
    const summary = computeRosterSummary(payload.roster);
    const sortedRoster = [...payload.roster].sort((a, b) => a.country.localeCompare(b.country));

    y += 22;
    ensureSpace(120);

    doc.setDrawColor(...softBorder);
    doc.setLineWidth(0.75);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 20;

    doc.setFont('times', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...inkDark);
    doc.text('Committee Roster & Quorum Summary', marginX, y);
    y += 16;

    doc.setFont('times', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(...inkMuted);
    doc.text(
      `Total: ${summary.total}  ·  Present & Voting: ${summary.presentAndVoting}  ·  Present: ${summary.present}  ·  Absent: ${summary.absent}  ·  Simple Majority: ${summary.simpleMajority}  ·  Two-Thirds: ${summary.twoThirdsMajority}`,
      marginX,
      y
    );
    y += 18;

    const colCountry = marginX + 8;
    const colDelegate = marginX + 165;
    const colBloc = marginX + 300;
    const colStatus = marginX + 412;

    const drawRosterHeader = () => {
      doc.setFillColor(...calmBlue);
      doc.rect(marginX, y - 11, contentWidth, 19, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(255, 255, 255);
      doc.text('COUNTRY', colCountry, y + 1);
      doc.text('DELEGATE', colDelegate, y + 1);
      doc.text('BLOC', colBloc, y + 1);
      doc.text('STATUS', colStatus, y + 1);
      y += 18;
    };

    drawRosterHeader();

    sortedRoster.forEach((entry, idx) => {
      if (y + 20 > bottomLimit) {
        doc.addPage();
        y = topStart + 10;
        drawRosterHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...softTint);
        doc.rect(marginX, y - 11, contentWidth, 18, 'F');
      }
      doc.setFont('times', 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(...inkDark);
      doc.text(sanitizePdfText(entry.country).slice(0, 28), colCountry, y + 1);
      doc.text(sanitizePdfText(entry.delegateName || '—').slice(0, 22), colDelegate, y + 1);
      doc.text(sanitizePdfText(entry.bloc || '—').slice(0, 18), colBloc, y + 1);
      doc.text(sanitizePdfText(entry.status), colStatus, y + 1);
      y += 18;
    });
  }

  // Running headers (pages 2+) and footers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFont('times', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(...inkMuted);
      doc.text(sanitizePdfText(payload.title || 'Committee Document'), marginX, 34);
      doc.text(sanitizePdfText(payload.conferenceName || 'Debatably'), pageWidth - marginX, 34, { align: 'right' });
      doc.setDrawColor(...softBorder);
      doc.setLineWidth(0.5);
      doc.line(marginX, 40, pageWidth - marginX, 40);
    }

    doc.setDrawColor(...softBorder);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 40, pageWidth - marginX, pageHeight - 40);

    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...inkMuted);
    doc.text(
      sanitizePdfText(`Page ${p} of ${totalPages}  ·  ${payload.conferenceName || 'Debatably'}  ·  Exported via Debatably`),
      pageWidth / 2,
      pageHeight - 26,
      { align: 'center' }
    );
  }

  const filename = buildPdfFilename(payload.conferenceName, payload.title || payload.docType);
  doc.save(filename);
  return filename;
}

export interface ChairSessionLogPdfPayload {
  conferenceName: string;
  committeeName?: string;
  entries: ChairSessionLogEntry[];
  recentSpeakers?: string[];
  preparedBy?: string;
}

const LOG_KIND_LABELS: Record<ChairSessionLogEntry['kind'], string> = {
  speech_started: 'Speech started',
  speech_completed: 'Speech completed',
  motion_started: 'Motion started',
  motion_paused: 'Motion paused',
  motion_expired: 'Motion expired',
  motion_reset: 'Timer reset',
  template_loaded: 'Template loaded',
};

export function exportChairSessionLogPdf(payload: ChairSessionLogPdfPayload): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const topStart = 58;
  const bottomLimit = pageHeight - 58;

  const inkDark: [number, number, number] = [29, 34, 48];
  const inkMuted: [number, number, number] = [74, 68, 99];
  const calmBlue: [number, number, number] = [75, 118, 168];
  const softBorder: [number, number, number] = [212, 204, 226];
  const softTint: [number, number, number] = [247, 245, 251];

  const summary = summarizeChairSessionLog(payload.entries);
  let y = topStart;

  doc.setFillColor(...calmBlue);
  doc.rect(marginX, y - 16, contentWidth, 3.5, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...calmBlue);
  doc.text('COMMITTEE RECORD · SPEECH & MOTION LOG', marginX, y + 4);

  doc.setFont('times', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(...inkMuted);
  doc.text('Debatably Dais Summary', pageWidth - marginX, y + 4, { align: 'right' });

  y += 28;
  doc.setFont('times', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(...inkDark);
  doc.text(
    sanitizePdfText(payload.committeeName ? `${payload.committeeName} Session Log` : 'Chair Speech & Motion Log'),
    marginX,
    y
  );

  y += 20;
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.setTextColor(...inkMuted);
  const dateStr = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  doc.text(sanitizePdfText(`${payload.conferenceName || 'Debatably'}  ·  Exported ${dateStr}`), marginX, y);

  y += 20;
  // Summary metric band
  const boxHeight = 52;
  doc.setFillColor(...softTint);
  doc.setDrawColor(...softBorder);
  doc.setLineWidth(0.75);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 4, 4, 'FD');

  const stats = [
    { label: 'TOTAL EVENTS', value: String(summary.totalEntries) },
    { label: 'SPEECHES DONE', value: String(summary.speechesCompleted) },
    { label: 'MOTIONS STARTED', value: String(summary.motionsStarted) },
    { label: 'TIMED DURATION', value: formatTimerDisplay(summary.totalTimedSeconds) },
  ];
  const statColW = contentWidth / stats.length;
  stats.forEach((stat, idx) => {
    const cellX = marginX + 14 + idx * statColW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...calmBlue);
    doc.text(stat.label, cellX, y + 19);
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...inkDark);
    doc.text(stat.value, cellX, y + 38);
  });

  y += boxHeight + 24;

  const colTime = marginX + 6;
  const colEvent = marginX + 68;
  const colMode = marginX + 178;
  const colSpeaker = marginX + 242;
  const colDuration = marginX + 340;
  const colDetail = marginX + 390;

  const drawHeader = () => {
    doc.setFillColor(...calmBlue);
    doc.rect(marginX, y - 11, contentWidth, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(255, 255, 255);
    doc.text('TIME', colTime, y + 2);
    doc.text('EVENT', colEvent, y + 2);
    doc.text('MODE', colMode, y + 2);
    doc.text('SPEAKER', colSpeaker, y + 2);
    doc.text('DUR.', colDuration, y + 2);
    doc.text('NOTES / TOPIC', colDetail, y + 2);
    y += 19;
  };

  if (payload.entries.length === 0) {
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(...inkMuted);
    doc.text('No speech or motion countdown events were recorded during this session.', marginX, y);
    y += 24;
  } else {
    drawHeader();
    payload.entries.forEach((entry, idx) => {
      const detailText = sanitizePdfText(entry.topic ? `${entry.detail} (${entry.topic})` : entry.detail);
      const wrappedDetail = doc.splitTextToSize(detailText, pageWidth - marginX - colDetail - 4) as string[];
      const rowHeight = Math.max(19, wrappedDetail.length * 12 + 7);
      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        y = topStart + 8;
        drawHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...softTint);
        doc.rect(marginX, y - 10, contentWidth, rowHeight, 'F');
      }
      const timeLabel = (() => {
        const d = new Date(entry.timestampIso);
        return Number.isNaN(d.getTime())
          ? '--:--'
          : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      })();

      doc.setFont('times', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(...inkDark);
      doc.text(timeLabel, colTime, y + 2);
      doc.text(LOG_KIND_LABELS[entry.kind] || entry.kind, colEvent, y + 2);
      doc.text(entry.mode.toUpperCase(), colMode, y + 2);
      doc.text(sanitizePdfText(entry.speaker || '—').slice(0, 18), colSpeaker, y + 2);
      doc.text(formatTimerDisplay(entry.durationSeconds), colDuration, y + 2);
      doc.text(wrappedDetail, colDetail, y + 2);
      y += rowHeight;
    });
  }

  if (payload.recentSpeakers && payload.recentSpeakers.length > 0) {
    y += 18;
    if (y + 36 > bottomLimit) {
      doc.addPage();
      y = topStart;
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...inkDark);
    doc.text('Recent Speakers Order', marginX, y);
    y += 15;
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...inkMuted);
    const speakerLines = doc.splitTextToSize(sanitizePdfText(payload.recentSpeakers.join(', ')), contentWidth) as string[];
    doc.text(speakerLines, marginX, y);
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('times', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(...inkMuted);
      doc.text(sanitizePdfText(`${payload.committeeName || 'Committee'} Speech & Motion Log`), marginX, 34);
      doc.text(sanitizePdfText(payload.conferenceName || 'Debatably'), pageWidth - marginX, 34, { align: 'right' });
      doc.setDrawColor(...softBorder);
      doc.setLineWidth(0.5);
      doc.line(marginX, 40, pageWidth - marginX, 40);
    }
    doc.setDrawColor(...softBorder);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 40, pageWidth - marginX, pageHeight - 40);
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...inkMuted);
    doc.text(
      sanitizePdfText(`Page ${p} of ${totalPages}  ·  ${payload.conferenceName || 'Debatably'}  ·  Committee Record`),
      pageWidth / 2,
      pageHeight - 26,
      { align: 'center' }
    );
  }

  const filename = buildPdfFilename(
    payload.conferenceName || 'debatably',
    `${payload.committeeName || 'chair'}-speech-motion-log`
  );
  doc.save(filename);
  return filename;
}
