import JSZip from 'jszip';
import { Activity, Category, DailyLog, DayKey } from '../types';
import { calculateMinutes } from './storage';

interface ExportZipOptions {
  startDate: string; // 'YYYY-MM-DD'
  endDate: string;   // 'YYYY-MM-DD'
  activities: Activity[];
  categories: Category[];
  dailyLogs: Record<string, DailyLog>;
}

const DAY_NAMES_IT: Record<DayKey, string> = {
  lun: 'Lunedì',
  mar: 'Martedì',
  mer: 'Mercoledì',
  gio: 'Giovedì',
  ven: 'Venerdì',
  sab: 'Sabato',
  dom: 'Domenica'
};

const STRESS_LABELS: Record<number, string> = {
  1: 'Molto Basso / Rilassato (1/5)',
  2: 'Basso (2/5)',
  3: 'Medio / Normale (3/5)',
  4: 'Alto (4/5)',
  5: 'Molto Alto / Intenso (5/5)'
};

export async function generateAndDownloadZip({
  startDate,
  endDate,
  activities,
  categories,
  dailyLogs
}: ExportZipOptions): Promise<void> {
  const zip = new JSZip();

  // 1. Filter activities within the selected range [startDate, endDate]
  const periodActivities = activities.filter(act => {
    if (!act.date) return false;
    return act.date >= startDate && act.date <= endDate;
  }).sort((a, b) => {
    const cmp = (a.date || '').localeCompare(b.date || '');
    if (cmp !== 0) return cmp;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  // 2. Filter daily logs within the selected range
  const periodLogs: DailyLog[] = Object.values(dailyLogs)
    .filter(log => log.date >= startDate && log.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const catMap = new Map(categories.map(c => [c.id, c.name]));

  // 3. Build CSV content for all activities in the period
  const csvHeaders = [
    'Data (AAAA-MM-GG)',
    'Giorno',
    'Ora Inizio',
    'Ora Fine',
    'Durata (Minuti)',
    'Durata (Ore)',
    'Attività',
    'Categoria',
    'Stato',
    'Note'
  ];

  const csvRows = periodActivities.map(act => {
    const mins = calculateMinutes(act.startTime, act.endTime);
    const hours = (mins / 60).toFixed(2).replace('.', ',');
    const catName = catMap.get(act.categoryId) || 'Generale';
    const statusName = act.status === 'completed' ? 'Completata' : 'Pianificata';
    const cleanTitle = `"${(act.title || '').replace(/"/g, '""')}"`;
    const cleanNotes = `"${(act.notes || act.description || '').replace(/"/g, '""')}"`;

    return [
      act.date || '',
      DAY_NAMES_IT[act.day] || act.day,
      act.startTime,
      act.endTime,
      mins,
      hours,
      cleanTitle,
      `"${catName}"`,
      statusName,
      cleanNotes
    ].join(';');
  });

  // CSV Summary stats
  const categoryStats: Record<string, { minutes: number; count: number; completedCount: number }> = {};
  let totalMinutes = 0;
  let totalCompleted = 0;

  periodActivities.forEach(act => {
    const mins = calculateMinutes(act.startTime, act.endTime);
    totalMinutes += mins;
    if (act.status === 'completed') totalCompleted++;

    const catName = catMap.get(act.categoryId) || 'Senza Categoria';
    if (!categoryStats[catName]) {
      categoryStats[catName] = { minutes: 0, count: 0, completedCount: 0 };
    }
    categoryStats[catName].minutes += mins;
    categoryStats[catName].count++;
    if (act.status === 'completed') {
      categoryStats[catName].completedCount++;
    }
  });

  const summaryHeaders = ['', '', '', '', '', '', '', '', ''];
  const summaryTitle = ['--- RIEPILOGO STATISTICHE PERIODO ---', '', '', '', '', '', '', '', ''].join(';');
  const summaryTableHeaders = ['Categoria', 'Attività Totali', 'Attività Completate', 'Ore Totali', '% Completamento', '', '', '', ''].join(';');
  
  const summaryRows = Object.entries(categoryStats).map(([catName, stats]) => {
    const hours = (stats.minutes / 60).toFixed(2).replace('.', ',');
    const rate = stats.count > 0 ? Math.round((stats.completedCount / stats.count) * 100) : 0;
    return [`"${catName}"`, stats.count, stats.completedCount, hours, `${rate}%`, '', '', '', ''].join(';');
  });

  const totalHours = (totalMinutes / 60).toFixed(2).replace('.', ',');
  const overallRate = periodActivities.length > 0 ? Math.round((totalCompleted / periodActivities.length) * 100) : 0;
  const totalRow = ['TOTALE GENERALE', periodActivities.length, totalCompleted, totalHours, `${overallRate}%`, '', '', '', ''].join(';');

  const csvContent = '\uFEFF' + [
    csvHeaders.join(';'),
    ...csvRows,
    summaryHeaders.join(';'),
    summaryTitle,
    summaryTableHeaders,
    ...summaryRows,
    totalRow
  ].join('\r\n');

  zip.file('attivita_calendario.csv', csvContent);

  // 4. Calculate health averages for markdown reports
  const validSleepHours = periodLogs.filter(l => typeof l.sleepHours === 'number' && l.sleepHours > 0);
  const avgSleep = validSleepHours.length > 0 
    ? (validSleepHours.reduce((sum, l) => sum + (l.sleepHours || 0), 0) / validSleepHours.length).toFixed(1)
    : null;

  const validStress = periodLogs.filter(l => typeof l.stressLevel === 'number' && l.stressLevel > 0);
  const avgStress = validStress.length > 0
    ? (validStress.reduce((sum, l) => sum + (l.stressLevel || 0), 0) / validStress.length).toFixed(1)
    : null;

  let totalAttachmentsCount = 0;
  periodLogs.forEach(l => {
    totalAttachmentsCount += l.attachments?.length || 0;
  });

  // 5. Build global Markdown Journal Report (diario_completo_periodo.md)
  let mdGlobalContent = `# Diario e Programmazione Completa\n`;
  mdGlobalContent += `**Periodo:** Dal ${startDate} al ${endDate}\n`;
  mdGlobalContent += `**Data Esportazione:** ${new Date().toLocaleString('it-IT')}\n\n`;
  mdGlobalContent += `---\n\n`;
  mdGlobalContent += `### Sintesi del Benessere nel Periodo\n`;
  if (avgSleep) mdGlobalContent += `- 🌙 **Media Ore di Sonno:** ${avgSleep} ore a notte (${validSleepHours.length} giorni registrati)\n`;
  if (avgStress) mdGlobalContent += `- ⚡ **Livello Medio di Stress:** ${avgStress}/5 (${validStress.length} giorni registrati)\n`;
  mdGlobalContent += `- 📝 **Note Giornaliere Scritte:** ${periodLogs.filter(l => l.note?.trim()).length}\n`;
  mdGlobalContent += `- 📎 **File e Allegati Totali:** ${totalAttachmentsCount}\n`;
  mdGlobalContent += `- ⏱️ **Ore di Attività Svolte:** ${totalHours}h (${totalCompleted}/${periodActivities.length} attività completate)\n\n`;
  mdGlobalContent += `> 💡 **Nota organizzazione:** I file, i singoli diari e le attività di ciascun giorno sono suddivisi all'interno delle rispettive cartelle giornaliere (\`AAAA-MM-GG_giorno/\`).\n\n`;
  mdGlobalContent += `---\n\n`;

  // 6. Map all dates that have data (either log or activities)
  const dateMap = new Map<string, { log?: DailyLog; acts: Activity[] }>();

  // Add logs
  periodLogs.forEach(log => {
    dateMap.set(log.date, { log, acts: [] });
  });

  // Add activities
  periodActivities.forEach(act => {
    if (!act.date) return;
    const entry = dateMap.get(act.date) || { acts: [] };
    entry.acts.push(act);
    dateMap.set(act.date, entry);
  });

  // Sort dates chronologically
  const sortedDates = Array.from(dateMap.keys()).sort();

  // If no data at all in the period
  if (sortedDates.length === 0) {
    mdGlobalContent += `*Nessuna attività o nota registrata in questo intervallo di date.*\n`;
  }

  // 7. Process each day: create dedicated day folders and daily files
  sortedDates.forEach(dateStr => {
    const { log, acts } = dateMap.get(dateStr)!;
    const d = new Date(dateStr + 'T12:00:00');
    const dayNameLong = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const capitalizedDayName = dayNameLong.charAt(0).toUpperCase() + dayNameLong.slice(1);
    
    // Clean day name for folder name (e.g. "lunedi", "martedi")
    const dayOfWeekClean = d.toLocaleDateString('it-IT', { weekday: 'long' })
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    
    // Day folder name at root of zip: e.g. "2026-10-26_lunedi"
    const dayFolderName = `${dateStr}_${dayOfWeekClean}`;
    const dayFolder = zip.folder(dayFolderName);

    // --- A. Save attachments inside this specific day's folder ---
    const savedAttachmentNames: string[] = [];
    if (dayFolder && log?.attachments && log.attachments.length > 0) {
      const usedFilenamesInDay = new Set<string>();

      for (const att of log.attachments) {
        if (!att.dataUrl || !att.dataUrl.includes(',')) continue;

        try {
          const parts = att.dataUrl.split(',');
          const base64Data = parts[1];
          if (!base64Data) continue;

          // Clean original name and category prefix
          const safeCat = (att.category || 'allegato').toLowerCase().replace(/[^a-z0-9]/g, '');
          const cleanOriginal = att.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          
          let targetFileName = `${safeCat}_${cleanOriginal}`;
          let collisionCounter = 1;

          // Prevent collision if two files have the same name in the same day
          while (usedFilenamesInDay.has(targetFileName)) {
            collisionCounter++;
            const dotIdx = cleanOriginal.lastIndexOf('.');
            if (dotIdx > 0) {
              const base = cleanOriginal.slice(0, dotIdx);
              const ext = cleanOriginal.slice(dotIdx);
              targetFileName = `${safeCat}_${base}_${collisionCounter}${ext}`;
            } else {
              targetFileName = `${safeCat}_${cleanOriginal}_${collisionCounter}`;
            }
          }
          usedFilenamesInDay.add(targetFileName);

          // Add file directly into this day's folder
          dayFolder.file(targetFileName, base64Data, { base64: true });
          savedAttachmentNames.push(targetFileName);
        } catch (e) {
          console.warn(`Impossibile esportare l'allegato ${att.name} per ${dateStr}:`, e);
        }
      }
    }

    // --- B. Build Markdown content for this specific day ---
    let mdDay = `# 📅 ${capitalizedDayName} (${dateStr})\n\n`;

    if (log) {
      // Metrics
      const metrics: string[] = [];
      if (log.sleepHours) {
        const qual = log.sleepQuality ? ` (Qualità: ${log.sleepQuality})` : '';
        metrics.push(`🌙 **Sonno:** ${log.sleepHours}h${qual}`);
      }
      if (log.stressLevel) {
        metrics.push(`⚡ **Stress:** ${STRESS_LABELS[log.stressLevel] || log.stressLevel + '/5'}`);
      }
      if (log.energyLevel) {
        metrics.push(`🔋 **Energia:** ${log.energyLevel}/5`);
      }

      if (metrics.length > 0) {
        mdDay += `### Indicatori di Benessere\n> ${metrics.join('  |  ')}\n\n`;
      }

      // Note text
      if (log.note && log.note.trim()) {
        mdDay += `### 📝 Nota della Giornata\n${log.note}\n\n`;
      } else {
        mdDay += `### 📝 Nota della Giornata\n*Nessuna nota scritta per questa giornata.*\n\n`;
      }

      // Files in this day's folder
      if (log.attachments && log.attachments.length > 0) {
        mdDay += `### 📎 File e Documenti Inclusi in Questa Cartella (${log.attachments.length})\n`;
        log.attachments.forEach(att => {
          const kb = (att.size / 1024).toFixed(1);
          mdDay += `- **[${att.category.toUpperCase()}]** \`${att.name}\` (${kb} KB)\n`;
        });
        mdDay += `\n`;
      }
    } else {
      mdDay += `*Nessuna annotazione di benessere o diario registrata per oggi.*\n\n`;
    }

    // Scheduled activities
    if (acts && acts.length > 0) {
      mdDay += `### ⏱️ Attività della Giornata (${acts.length})\n`;
      acts.forEach(a => {
        const catName = catMap.get(a.categoryId) || 'Generale';
        const check = a.status === 'completed' ? 'x' : ' ';
        const noteStr = a.notes ? ` *(Nota: ${a.notes})*` : '';
        mdDay += `- [${check}] **${a.startTime} - ${a.endTime}** : ${a.title} \`[${catName}]\`${noteStr}\n`;
      });
      mdDay += `\n`;
    }

    // Save day-specific markdown inside the day folder
    if (dayFolder) {
      dayFolder.file('nota_e_diario.md', mdDay);

      // --- C. Build plain text activities file for the day ---
      let txtDay = `ATTIVITÀ DEL GIORNO: ${capitalizedDayName} (${dateStr})\n`;
      txtDay += `=================================================================\n\n`;
      if (acts && acts.length > 0) {
        acts.forEach(a => {
          const catName = catMap.get(a.categoryId) || 'Generale';
          const status = a.status === 'completed' ? '[COMPLETATA]' : '[PIANIFICATA]';
          const notes = a.notes ? ` | Note: ${a.notes}` : '';
          txtDay += `${a.startTime} - ${a.endTime} ${status} ${a.title} [${catName}]${notes}\n`;
        });
      } else {
        txtDay += `Nessuna attività programmata a calendario per questa data.\n`;
      }

      if (log?.note?.trim()) {
        txtDay += `\nNOTA GIORNALIERA:\n${log.note}\n`;
      }

      dayFolder.file('attivita_del_giorno.txt', txtDay);
    }

    // Append to global markdown
    mdGlobalContent += mdDay;
    mdGlobalContent += `---\n\n`;
  });

  zip.file('diario_completo_periodo.md', mdGlobalContent);

  // 8. Build root riepilogo_periodo.txt
  let txtSummary = `========================================================\n`;
  txtSummary += `RIEPILOGO PROGRAMMAZIONE E BENESSERE GIORNALIERO\n`;
  txtSummary += `Periodo: Dal ${startDate} al ${endDate}\n`;
  txtSummary += `Esportato il: ${new Date().toLocaleString('it-IT')}\n`;
  txtSummary += `========================================================\n\n`;
  txtSummary += `ORGANIZZAZIONE ARCHIVIO:\n`;
  txtSummary += `- Ciascun giorno con attività, file o note è organizzato in una propria cartella (es. "AAAA-MM-GG_giorno/").\n`;
  txtSummary += `- All'interno di ciascuna cartella giornaliera trovi i file allegati (sonno, stress, salute), la nota di quel giorno ("nota_e_diario.md") e le attività ("attivita_del_giorno.txt").\n\n`;
  txtSummary += `ATTIVITÀ PIANIFICATE NEL PERIODO:\n`;
  txtSummary += `- Totale Attività: ${periodActivities.length}\n`;
  txtSummary += `- Completate: ${totalCompleted} (${overallRate}% tasso di completamento)\n`;
  txtSummary += `- Ore Totali Svolte: ${totalHours}h\n\n`;

  txtSummary += `DATI SONNO E STRESS:\n`;
  txtSummary += `- Giorni con diario: ${periodLogs.length}\n`;
  if (avgSleep) txtSummary += `- Media sonno: ${avgSleep} ore/notte\n`;
  if (avgStress) txtSummary += `- Media stress: ${avgStress} / 5\n`;
  txtSummary += `- Totale file allegati: ${totalAttachmentsCount}\n\n`;

  txtSummary += `RIPARTIZIONE ORE PER CATEGORIA:\n`;
  Object.entries(categoryStats).forEach(([name, st]) => {
    const hrs = (st.minutes / 60).toFixed(1);
    txtSummary += `- ${name}: ${st.count} attività (${st.completedCount} completate) - ${hrs}h\n`;
  });

  zip.file('riepilogo_periodo.txt', txtSummary);

  // 9. Generate ZIP blob and trigger browser download
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `calendario_completo_${startDate}_al_${endDate}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
