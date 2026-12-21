import * as XLSX from "xlsx";
import { AppState, YearlyTaxRates } from "../types";

const DEFAULT_TAX_RATES: YearlyTaxRates = {
  csgRate: 18.6,
  taxRate: 11,
  abattementRate: 70,
  chargeParNuit: 5,
  chargeFonciere: 383,
};

const MONTH_NAMES = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const round2 = (value: number) => Math.round(value * 100) / 100;

function computeAutoColWidths(rows: Record<string, unknown>[]): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxLen = rows.reduce((max, row) => {
      const val = row[key];
      const str = val === null || val === undefined ? "" : String(val);
      return Math.max(max, str.length);
    }, key.length);
    return { wch: Math.min(48, Math.max(10, maxLen + 2)) };
  });
}

function appendSheet(
  wb: XLSX.WorkBook,
  sheetName: string,
  rows: Record<string, unknown>[],
  emptyHeaders?: string[],
) {
  let ws: XLSX.WorkSheet;
  if (rows.length > 0) {
    ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = computeAutoColWidths(rows);
  } else {
    ws = XLSX.utils.aoa_to_sheet(emptyHeaders ? [emptyHeaders] : [[]]);
    if (emptyHeaders) {
      ws["!cols"] = emptyHeaders.map((h) => ({ wch: Math.max(12, h.length + 2) }));
    }
  }
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

export function exportDatabaseToExcel(state: AppState): string {
  const { transactions, settings } = state;
  const wb = XLSX.utils.book_new();
  const currentYearNum = new Date().getFullYear();
  const currentYearStr = currentYearNum.toString();
  const todayStr = new Date().toISOString().split("T")[0];

  const getTaxRates = (year: string): YearlyTaxRates =>
    settings.yearlyTaxes?.[year] ||
    settings.yearlyTaxes?.[currentYearStr] ||
    DEFAULT_TAX_RATES;

  const isExcludedFromTax = (platform: string) =>
    platform === "Black" ||
    platform.toLowerCase() === "black" ||
    Boolean(settings.platformExcludeFiscal?.[platform]);

  const computeTransactionFiscalAmount = (t: {
    amount: number;
    clientAmount?: number;
    platform: string;
  }) => {
    let fiscal =
      t.clientAmount !== undefined &&
      t.clientAmount !== null &&
      !isNaN(t.clientAmount) &&
      t.clientAmount > 0
        ? t.clientAmount
        : t.amount;
    if (settings.platformExcludeFiscal?.[t.platform]) {
      fiscal = 0;
    }
    return fiscal;
  };

  // Distribute reservations day by day (UTC to avoid DST shifts)
  const distributedDays: {
    date: string;
    amount: number;
    platform: string;
    fiscalAmount: number;
  }[] = [];

  transactions.forEach((t) => {
    const nights = t.nights || 1;
    const dailyAmount = t.amount / nights;
    const dailyFiscalAmount = computeTransactionFiscalAmount(t) / nights;
    const [y, m, d] = t.date.split("-").map(Number);
    const current = new Date(Date.UTC(y, m - 1, d));
    for (let i = 0; i < nights; i++) {
      distributedDays.push({
        date: current.toISOString().split("T")[0],
        amount: dailyAmount,
        platform: t.platform,
        fiscalAmount: dailyFiscalAmount,
      });
      current.setUTCDate(current.getUTCDate() + 1);
    }
  });

  // All years in chronological order
  const yearsSet = new Set<string>(
    transactions.map((t) => t.date.substring(0, 4)),
  );
  yearsSet.add(currentYearStr);
  const yearsAsc = Array.from(yearsSet).sort((a, b) => a.localeCompare(b));

  // 1. Sheet: Réservations
  const sortedTransactions = [...transactions].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const reservationRows = sortedTransactions.map((t) => ({
    ID: t.id,
    Date: t.date,
    Année: Number(t.date.substring(0, 4)),
    Mois: Number(t.date.substring(5, 7)),
    Plateforme: t.platform,
    "Montant client (€)": round2(
      t.clientAmount !== undefined && t.clientAmount !== null
        ? t.clientAmount
        : t.amount,
    ),
    "Commission (€)": round2(t.commission || 0),
    "Frais bancaires (€)": round2(t.bankFee || 0),
    "Montant perçu brut (€)": round2(t.amount),
    "Revenu fiscal (€)": round2(computeTransactionFiscalAmount(t)),
    "Exclu fiscal": isExcludedFromTax(t.platform) ? "Oui" : "Non",
    Nuits: t.nights || 1,
    Prénom: t.firstName || "",
    Nom: t.lastName || "",
    Téléphone: t.phone || "",
    Adultes: t.adults ?? "",
    Enfants: t.children ?? "",
    Validé: t.isValidated ? "Oui" : "Non",
    "Note (1-5)": t.rating ?? "",
    "Commentaire validation": t.validationComment || "",
    Commentaires: t.comments || "",
  }));

  appendSheet(wb, "Réservations", reservationRows, [
    "ID",
    "Date",
    "Année",
    "Mois",
    "Plateforme",
    "Montant client (€)",
    "Commission (€)",
    "Frais bancaires (€)",
    "Montant perçu brut (€)",
    "Revenu fiscal (€)",
    "Exclu fiscal",
    "Nuits",
    "Prénom",
    "Nom",
    "Téléphone",
    "Adultes",
    "Enfants",
    "Validé",
    "Note (1-5)",
    "Commentaire validation",
    "Commentaires",
  ]);

  // 2. Sheet: Synthèse Annuelle
  const totalInvestment =
    settings.houseCosts?.reduce((acc, curr) => acc + curr.amount, 0) || 0;
  let cumulativeNet = 0;
  let totalNightsAll = 0;
  let totalGrossAll = 0;
  let totalFiscalAll = 0;
  let totalBlackAll = 0;
  let totalDeclaredAll = 0;
  let totalTaxesAll = 0;
  let totalVarChargesAll = 0;
  let totalFixedChargesAll = 0;

  const annualRows: Record<string, unknown>[] = yearsAsc.map((y) => {
    const yDays = distributedDays.filter((d) => d.date.startsWith(y));
    const nights = yDays.length;
    const gross = yDays.reduce((acc, curr) => acc + curr.amount, 0);
    const fiscalGross = yDays.reduce((acc, curr) => acc + curr.fiscalAmount, 0);
    const blackGross = yDays
      .filter((d) => isExcludedFromTax(d.platform))
      .reduce((acc, curr) => acc + curr.amount, 0);
    const declaredGross = gross - blackGross;

    const yTaxes = getTaxRates(y);
    const variableCharges = nights * yTaxes.chargeParNuit;
    const fixedCharges = yTaxes.chargeFonciere;
    const estimatedTaxes =
      declaredGross *
      (yTaxes.abattementRate / 100) *
      (yTaxes.csgRate / 100);
    const net = gross - estimatedTaxes - variableCharges - fixedCharges;

    const yearNum = parseInt(y, 10);
    const isLeap =
      (yearNum % 4 === 0 && yearNum % 100 !== 0) || yearNum % 400 === 0;
    const daysInYear = isLeap ? 366 : 365;
    let occupancyRate = 0;
    if (yearNum >= currentYearNum) {
      const startOfYear = new Date(yearNum, 0, 1);
      const todayDate = new Date();
      const diffTime = Math.max(0, todayDate.getTime() - startOfYear.getTime());
      const daysElapsed = Math.max(
        1,
        Math.ceil(diffTime / (1000 * 60 * 60 * 24)),
      );
      const nightsToDate = distributedDays.filter(
        (d) => d.date.startsWith(y) && d.date <= todayStr,
      ).length;
      occupancyRate = (nightsToDate / daysElapsed) * 100;
    } else {
      occupancyRate = (nights / Math.max(1, daysInYear)) * 100;
    }

    const roundedNet = Math.round(net);
    cumulativeNet += roundedNet;
    totalNightsAll += nights;
    totalGrossAll += gross;
    totalFiscalAll += fiscalGross;
    totalBlackAll += blackGross;
    totalDeclaredAll += declaredGross;
    totalTaxesAll += estimatedTaxes;
    totalVarChargesAll += variableCharges;
    totalFixedChargesAll += fixedCharges;

    return {
      Année: yearNum,
      Statut: yearNum >= currentYearNum ? "En cours (saisi)" : "Réalisé",
      Nuits: nights,
      "Taux d'occupation (%)": round2(occupancyRate),
      "Revenus brut (€)": Math.round(gross),
      "Montant client / Fiscal (€)": Math.round(fiscalGross),
      "Exclu fiscal (€)": Math.round(blackGross),
      "Base imposable (€)": Math.round(declaredGross),
      "Impôts estimés (€)": Math.round(estimatedTaxes),
      "Charges variables (€)": Math.round(variableCharges),
      "Charges fixes (€)": Math.round(fixedCharges),
      "Revenus net (€)": roundedNet,
      "Net par nuit (€)": nights > 0 ? round2(net / nights) : 0,
      "Cumul net (€)": cumulativeNet,
      "Reste coût maison (€)": Math.max(0, totalInvestment - cumulativeNet),
    };
  });

  if (annualRows.length > 0) {
    annualRows.push({
      Année: "TOTAL",
      Statut: "",
      Nuits: totalNightsAll,
      "Taux d'occupation (%)": "",
      "Revenus brut (€)": Math.round(totalGrossAll),
      "Montant client / Fiscal (€)": Math.round(totalFiscalAll),
      "Exclu fiscal (€)": Math.round(totalBlackAll),
      "Base imposable (€)": Math.round(totalDeclaredAll),
      "Impôts estimés (€)": Math.round(totalTaxesAll),
      "Charges variables (€)": Math.round(totalVarChargesAll),
      "Charges fixes (€)": Math.round(totalFixedChargesAll),
      "Revenus net (€)": cumulativeNet,
      "Net par nuit (€)":
        totalNightsAll > 0 ? round2(cumulativeNet / totalNightsAll) : 0,
      "Cumul net (€)": cumulativeNet,
      "Reste coût maison (€)": Math.max(0, totalInvestment - cumulativeNet),
    });
  }

  appendSheet(wb, "Synthèse Annuelle", annualRows);

  // 3. Sheet: Revenus Mensuels
  const monthlyRows: Record<string, unknown>[] = [];
  yearsAsc.forEach((y) => {
    const yTaxes = getTaxRates(y);
    const yearNum = parseInt(y, 10);
    MONTH_NAMES.forEach((monthName, index) => {
      const monthStr = (index + 1).toString().padStart(2, "0");
      const monthPrefix = `${y}-${monthStr}`;
      const days = distributedDays.filter((d) =>
        d.date.startsWith(monthPrefix),
      );
      const nights = days.length;
      const gross = days.reduce((acc, curr) => acc + curr.amount, 0);
      const fiscalGross = days.reduce((acc, curr) => acc + curr.fiscalAmount, 0);
      const blackGross = days
        .filter((d) => isExcludedFromTax(d.platform))
        .reduce((acc, curr) => acc + curr.amount, 0);
      const declaredGross = gross - blackGross;
      const variableCharges = nights * yTaxes.chargeParNuit;
      const fixedCharges = yTaxes.chargeFonciere / 12;
      const estimatedTaxes =
        declaredGross *
        (yTaxes.abattementRate / 100) *
        (yTaxes.csgRate / 100);
      const net = gross - estimatedTaxes - variableCharges - fixedCharges;

      monthlyRows.push({
        Année: yearNum,
        "N° Mois": index + 1,
        Mois: monthName,
        Nuits: nights,
        "Revenus brut (€)": round2(gross),
        "Montant client / Fiscal (€)": round2(fiscalGross),
        "Impôts estimés (€)": round2(estimatedTaxes),
        "Charges variables (€)": round2(variableCharges),
        "Charges fixes (€)": round2(fixedCharges),
        "Revenus net (€)": round2(net),
      });
    });
  });

  appendSheet(wb, "Revenus Mensuels", monthlyRows);

  // 4. Sheet: Coûts Maison
  const houseCostRows: Record<string, unknown>[] = (
    settings.houseCosts || []
  ).map((c) => ({
    ID: c.id,
    Désignation: c.name,
    "Montant (€)": round2(c.amount),
  }));

  if (houseCostRows.length > 0) {
    houseCostRows.push({
      ID: "",
      Désignation: "TOTAL INVESTISSEMENT",
      "Montant (€)": round2(totalInvestment),
    });
  }

  appendSheet(wb, "Coûts Maison", houseCostRows, [
    "ID",
    "Désignation",
    "Montant (€)",
  ]);

  // 5. Sheet: Paramètres Fiscaux
  const taxYears = Object.keys(settings.yearlyTaxes || {}).sort((a, b) =>
    a.localeCompare(b),
  );
  const taxRows = taxYears.map((y) => {
    const t = settings.yearlyTaxes[y];
    return {
      Année: Number(y),
      "Taux CSG (%)": t.csgRate,
      "Taux impôt (%)": t.taxRate,
      "Taux abattement (%)": t.abattementRate,
      "Charge par nuit (€)": t.chargeParNuit,
      "Charge foncière annuelle (€)": t.chargeFonciere,
    };
  });

  appendSheet(wb, "Paramètres Fiscaux", taxRows, [
    "Année",
    "Taux CSG (%)",
    "Taux impôt (%)",
    "Taux abattement (%)",
    "Charge par nuit (€)",
    "Charge foncière annuelle (€)",
  ]);

  // 6. Sheet: Plateformes
  const platformRows = (settings.platforms || []).map((p) => {
    const fee = settings.platformFees?.[p];
    return {
      Plateforme: p,
      Couleur: settings.platformColors?.[p] || "",
      "Frais / Commission (%)": fee ? fee.percentage : 0,
      "Calcul frais actif": fee?.active ? "Oui" : "Non",
      "Exclu du calcul fiscal": isExcludedFromTax(p) ? "Oui" : "Non",
    };
  });

  appendSheet(wb, "Plateformes", platformRows, [
    "Plateforme",
    "Couleur",
    "Frais / Commission (%)",
    "Calcul frais actif",
    "Exclu du calcul fiscal",
  ]);

  const filename = `locatrack_export_complet_${todayStr}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}
