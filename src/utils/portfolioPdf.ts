import { jsPDF } from 'jspdf';
import { formatDateDDMMYYYY, sanitizeExternalUrl } from './munLogic';
import {
  computePortfolioStats,
  groupEntriesForResume,
  LEAD_STATUS_LABELS,
  ROLE_LABELS,
  type PortfolioEntry,
} from './portfolioLogic';

export function exportPortfolioResumePdf(options: {
  displayName: string;
  entries: PortfolioEntry[];
}): string {
  const { displayName, entries } = options;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const contentWidth = pageWidth - marginX * 2;
  let y = 54;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 54;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(17, 16, 24);
  doc.text(displayName || 'Debatably Portfolio', marginX, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(75, 85, 99);
  const stats = computePortfolioStats(entries);
  doc.text(
    `Debate & MUN Resume Portfolio · ${stats.totalEntries} milestones · ${stats.conferencesCount} conferences · Exported ${formatDateDDMMYYYY(new Date().toISOString().slice(0, 10))}`,
    marginX,
    y
  );
  y += 12;

  doc.setDrawColor(210, 210, 220);
  doc.setLineWidth(0.75);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 22;

  // Compact stats bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 16, 24);
  doc.text(
    `Awards: ${stats.awardsCount}   |   Verbal Mentions: ${stats.mentionsCount}   |   Best Position Papers: ${stats.papersCount}   |   Appreciations: ${stats.appreciationsCount}   |   Links: ${stats.linksCount}   |   Leads: ${stats.leadsCount}`,
    marginX,
    y
  );
  y += 22;

  const groups = groupEntriesForResume(entries);
  if (groups.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(80, 80, 95);
    doc.text('No achievements or entries have been logged yet.', marginX, y);
  } else {
    for (const group of groups) {
      ensureSpace(46);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(17, 16, 24);
      doc.text(`${group.category.label} (${group.items.length})`, marginX, y);
      y += 6;
      doc.setDrawColor(230, 230, 236);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 14;

      for (const item of group.items) {
        ensureSpace(56);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(17, 16, 24);
        const dateText = formatDateDDMMYYYY(item.dateIso);
        doc.text(item.title, marginX, y);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(85, 85, 100);
        doc.text(dateText, pageWidth - marginX, y, { align: 'right' });
        y += 13;

        const metaParts = [
          item.conferenceName,
          item.committee ? item.committee : null,
          ROLE_LABELS[item.role],
          item.category === 'lead' && item.leadStatus ? LEAD_STATUS_LABELS[item.leadStatus] : null,
        ].filter(Boolean);
        doc.setFontSize(9.5);
        doc.setTextColor(70, 68, 90);
        doc.text(metaParts.join(' · '), marginX, y);
        y += 12;

        if (item.summary?.trim()) {
          doc.setFontSize(9.5);
          doc.setTextColor(45, 45, 58);
          const wrapped = doc.splitTextToSize(item.summary.trim(), contentWidth);
          ensureSpace(wrapped.length * 12 + 8);
          doc.text(wrapped, marginX, y);
          y += wrapped.length * 12;
        }

        const safeUrl = sanitizeExternalUrl(item.externalUrl);
        const extraLineParts: string[] = [];
        if (item.leadContact?.trim()) extraLineParts.push(`Contact: ${item.leadContact.trim()}`);
        if (safeUrl) extraLineParts.push(`Link: ${safeUrl}`);
        if (extraLineParts.length > 0) {
          doc.setFontSize(9);
          doc.setTextColor(45, 114, 210);
          const wrappedExtra = doc.splitTextToSize(extraLineParts.join('  |  '), contentWidth);
          ensureSpace(wrappedExtra.length * 11 + 6);
          doc.text(wrappedExtra, marginX, y);
          y += wrappedExtra.length * 11;
        }

        y += 10;
      }
      y += 8;
    }
  }

  // Footer
  doc.setFontSize(8.5);
  doc.setTextColor(120, 120, 135);
  doc.text('Generated with Debatably — Your conference—three ways.', marginX, pageHeight - 28);

  const slug = (displayName || 'debatably')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'debatably';
  const filename = `${slug}-portfolio-resume.pdf`;
  doc.save(filename);
  return filename;
}
