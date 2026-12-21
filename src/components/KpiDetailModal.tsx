import React, { useEffect, useMemo } from "react";
import {
  X,
  Euro,
  Wallet,
  CalendarCheck,
  Moon,
  TrendingUp,
} from "lucide-react";
import { YearlyTaxRates } from "../types";

export type KpiModalType =
  | "gross"
  | "net"
  | "occupancy"
  | "nights"
  | "totalNet";

interface PlatformStat {
  nights: number;
  gross: number;
}

interface DayEntry {
  date: string;
  amount: number;
  platform: string;
  fiscalAmount: number;
}

export interface YearlySummaryEntry {
  year: string;
  net: number;
  gross: number;
  nights: number;
  occupancyRate: number;
  netPerNight: number;
  estimatedTaxes: number;
  variableCharges: number;
  fixedCharges: number;
  fiscalGross: number;
}

interface KpiDetailModalProps {
  type: KpiModalType;
  onClose: () => void;
  selectedYear: string;
  currentYearStr: string;
  isPastYear: boolean;
  months: string[];
  platforms: string[];
  platformColors?: Record<string, string>;
  platformExcludeFiscal?: Record<string, boolean>;
  yearData: {
    nights: number;
    gross: number;
    fiscalGross: number;
    net: number;
    platformStats: Record<string, PlatformStat>;
    occupancyRate: number;
    occupancyNights: number;
    occupancyDays: number;
    daysInYear: number;
    yearDays: DayEntry[];
    breakdown: {
      estimatedTaxes: number;
      variableCharges: number;
      fixedCharges: number;
      blackGross: number;
      declaredGross: number;
      taxesConfig: YearlyTaxRates;
    };
  };
  yearDataToDate: {
    nights: number;
    gross: number;
    fiscalGross: number;
    net: number;
    occupancyRate: number;
  };
  projectedYearData: {
    nights: number;
    gross: number;
    fiscalGross: number;
    net: number;
    occupancyRate: number;
  };
  yearlyChartData: YearlySummaryEntry[];
  totalNetAllYears: number;
}

const formatAmount = (value: number) =>
  Math.round(value).toLocaleString("fr-FR");

export function KpiDetailModal({
  type,
  onClose,
  selectedYear,
  currentYearStr,
  isPastYear,
  months,
  platforms,
  platformColors,
  platformExcludeFiscal,
  yearData,
  yearDataToDate,
  projectedYearData,
  yearlyChartData,
  totalNetAllYears,
}: KpiDetailModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const isCurrentYear = selectedYear === currentYearStr;
  const taxes = yearData.breakdown.taxesConfig;

  const monthlyBreakdown = useMemo(() => {
    const today = new Date();
    const currentMonthIndex = today.getMonth();
    const currentDay = today.getDate();
    const yearNum = parseInt(selectedYear, 10);

    return months.map((monthName, index) => {
      const monthStr = (index + 1).toString().padStart(2, "0");
      const monthPrefix = `${selectedYear}-${monthStr}`;
      const days = yearData.yearDays.filter((d) =>
        d.date.startsWith(monthPrefix),
      );
      const nights = days.length;
      const gross = days.reduce((acc, curr) => acc + curr.amount, 0);
      const blackGross = days
        .filter(
          (d) =>
            d.platform === "Black" ||
            d.platform.toLowerCase() === "black" ||
            platformExcludeFiscal?.[d.platform],
        )
        .reduce((acc, curr) => acc + curr.amount, 0);
      const declaredGross = gross - blackGross;
      const estimatedTaxes =
        declaredGross * (taxes.abattementRate / 100) * (taxes.csgRate / 100);
      const variableCharges = nights * taxes.chargeParNuit;
      const fixedCharges = taxes.chargeFonciere / 12;
      const net = gross - estimatedTaxes - variableCharges - fixedCharges;

      const totalDaysInMonth = new Date(yearNum, index + 1, 0).getDate();
      const isFutureMonth = isCurrentYear && index > currentMonthIndex;
      const isOngoingMonth = isCurrentYear && index === currentMonthIndex;
      const occupancyDenom = isOngoingMonth ? currentDay : totalDaysInMonth;
      const occupancyNights = isOngoingMonth
        ? days.filter((d) => d.date <= today.toISOString().split("T")[0]).length
        : nights;
      const occupancyRate =
        occupancyDenom > 0 ? (occupancyNights / occupancyDenom) * 100 : 0;

      return {
        name: monthName,
        nights,
        gross,
        estimatedTaxes,
        variableCharges,
        fixedCharges,
        totalCharges: variableCharges + fixedCharges,
        net,
        totalDaysInMonth,
        occupancyDenom,
        occupancyNights,
        occupancyRate,
        isFutureMonth,
        isOngoingMonth,
      };
    });
  }, [
    months,
    selectedYear,
    yearData.yearDays,
    platformExcludeFiscal,
    taxes,
    isCurrentYear,
  ]);

  const platformRows = useMemo(() => {
    const names = Array.from(
      new Set([...platforms, ...Object.keys(yearData.platformStats)]),
    );
    return names
      .map((name) => {
        const stats = yearData.platformStats[name] || { nights: 0, gross: 0 };
        return {
          name,
          nights: stats.nights,
          gross: stats.gross,
          color: platformColors?.[name] || "#9ca3af",
          grossPercent:
            yearData.gross > 0 ? (stats.gross / yearData.gross) * 100 : 0,
          nightsPercent:
            yearData.nights > 0 ? (stats.nights / yearData.nights) * 100 : 0,
          avgGrossPerNight: stats.nights > 0 ? stats.gross / stats.nights : 0,
        };
      })
      .filter((r) => r.nights > 0 || r.gross > 0)
      .sort((a, b) => b.gross - a.gross);
  }, [
    platforms,
    yearData.platformStats,
    yearData.gross,
    yearData.nights,
    platformColors,
  ]);

  const globalTotals = useMemo(() => {
    let cumulative = 0;
    const rows = yearlyChartData.map((y) => {
      cumulative += y.net;
      return {
        ...y,
        cumulativeNet: cumulative,
      };
    });
    const totalGross = yearlyChartData.reduce((acc, y) => acc + y.gross, 0);
    const totalNights = yearlyChartData.reduce((acc, y) => acc + y.nights, 0);
    const totalTaxes = yearlyChartData.reduce(
      (acc, y) => acc + y.estimatedTaxes,
      0,
    );
    const totalVarCharges = yearlyChartData.reduce(
      (acc, y) => acc + y.variableCharges,
      0,
    );
    const totalFixedCharges = yearlyChartData.reduce(
      (acc, y) => acc + y.fixedCharges,
      0,
    );
    return {
      rows,
      totalGross,
      totalNights,
      totalTaxes,
      totalVarCharges,
      totalFixedCharges,
    };
  }, [yearlyChartData]);

  const headerConfig: Record<
    KpiModalType,
    { title: string; subtitle: string; icon: React.ReactNode; iconBg: string }
  > = {
    gross: {
      title: `Détail des revenus brut (${selectedYear})`,
      subtitle: "Répartition par plateforme et par mois (saisies enregistrées)",
      icon: <Euro className="w-5 h-5" />,
      iconBg: "bg-gray-200 text-gray-700",
    },
    net: {
      title: `Détail des revenus net (${selectedYear})`,
      subtitle: "Décomposition du calcul : brut, impôts, charges et net final",
      icon: <Wallet className="w-5 h-5" />,
      iconBg: "bg-green-100 text-green-700",
    },
    occupancy: {
      title: `Détail du taux d'occupation (${selectedYear})`,
      subtitle: isPastYear
        ? `Basé sur l'année complète (${yearData.daysInYear} jours)`
        : `Calculé à date sur les ${yearData.occupancyDays} jours écoulés`,
      icon: <CalendarCheck className="w-5 h-5" />,
      iconBg: "bg-blue-100 text-blue-700",
    },
    nights: {
      title: `Détail des nuitées (${selectedYear})`,
      subtitle: "Répartition par plateforme et par mois (saisies enregistrées)",
      icon: <Moon className="w-5 h-5" />,
      iconBg: "bg-indigo-100 text-indigo-700",
    },
    totalNet: {
      title: "Détail du Total Net (Global)",
      subtitle: "Cumul des revenus nets et déductions sur toutes les années",
      icon: <TrendingUp className="w-5 h-5" />,
      iconBg: "bg-emerald-100 text-emerald-700",
    },
  };

  const currentHeader = headerConfig[type];
  const totalDeductions =
    yearData.breakdown.estimatedTaxes +
    yearData.breakdown.variableCharges +
    yearData.breakdown.fixedCharges;
  const freeNights = Math.max(
    0,
    yearData.occupancyDays - yearData.occupancyNights,
  );
  const clampedOccupancy = Math.min(100, Math.max(0, yearData.occupancyRate));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-xl shadow-2xl w-full ${type === "totalNet" ? "max-w-4xl" : "max-w-3xl"} max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kpi-detail-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${currentHeader.iconBg}`}>
              {currentHeader.icon}
            </div>
            <div>
              <h2
                id="kpi-detail-modal-title"
                className="text-lg font-bold text-gray-900"
              >
                {currentHeader.title}
              </h2>
              <p className="text-xs text-gray-500">{currentHeader.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-200/70 rounded-full transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* GROSS */}
          {type === "gross" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Brut saisies ({selectedYear})
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {formatAmount(yearData.gross)} €
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Brut à date
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {formatAmount(yearDataToDate.gross)} €
                  </p>
                </div>
                <div
                  className={`border rounded-lg p-4 ${isCurrentYear ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200"}`}
                >
                  <p
                    className={`text-xs font-medium uppercase tracking-wider ${isCurrentYear ? "text-blue-700" : "text-gray-500"}`}
                  >
                    {isCurrentYear ? "Projection fin d'année" : "Brut moyen / nuit"}
                  </p>
                  <p
                    className={`mt-1 text-xl font-bold ${isCurrentYear ? "text-blue-700" : "text-gray-900"}`}
                  >
                    {isCurrentYear
                      ? `${formatAmount(projectedYearData.gross)} €`
                      : `${yearData.nights > 0 ? formatAmount(yearData.gross / yearData.nights) : 0} €`}
                  </p>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Répartition par plateforme
                  </h3>
                </div>
                {platformRows.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-gray-500 text-center">
                    Aucun revenu enregistré pour {selectedYear}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50/70">
                        <tr>
                          <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Plateforme
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Nuits
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Montant brut
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Part
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Moy. / nuit
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {platformRows.map((p) => (
                          <tr key={p.name} className="hover:bg-gray-50">
                            <td className="px-4 py-2.5 text-sm font-medium text-gray-900 whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: p.color }}
                                />
                                {p.name}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                              {p.nights}
                            </td>
                            <td className="px-4 py-2.5 text-sm font-semibold text-gray-900 text-right whitespace-nowrap">
                              {formatAmount(p.gross)} €
                            </td>
                            <td className="px-4 py-2.5 text-sm text-gray-600 text-right whitespace-nowrap">
                              {p.grossPercent.toFixed(1)} %
                            </td>
                            <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                              {formatAmount(p.avgGrossPerNight)} €
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Détail par mois (saisies)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Mois
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Nuits
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Brut
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Part
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {monthlyBreakdown.map((m) => (
                        <tr key={m.name} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                            {m.name}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-600 text-right whitespace-nowrap">
                            {m.nights}
                          </td>
                          <td className="px-4 py-2 text-sm font-medium text-gray-900 text-right whitespace-nowrap">
                            {formatAmount(m.gross)} €
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-500 text-right whitespace-nowrap">
                            {yearData.gross > 0
                              ? `${((m.gross / yearData.gross) * 100).toFixed(1)} %`
                              : "0.0 %"}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                        <td className="px-4 py-2.5 text-sm text-gray-900">
                          Total
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          {yearData.nights}
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          {formatAmount(yearData.gross)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          100 %
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* NET */}
          {type === "net" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Revenus brut
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {formatAmount(yearData.gross)} €
                  </p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-red-700 uppercase tracking-wider">
                    Impôts & charges
                  </p>
                  <p className="mt-1 text-xl font-bold text-red-700">
                    -{formatAmount(totalDeductions)} €
                  </p>
                </div>
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-green-700 uppercase tracking-wider">
                    Revenus net
                  </p>
                  <p className="mt-1 text-xl font-bold text-green-700">
                    {formatAmount(yearData.net)} €
                  </p>
                  {yearData.gross > 0 && (
                    <p className="text-xs text-green-700 mt-0.5">
                      {((yearData.net / yearData.gross) * 100).toFixed(1)} % du brut
                    </p>
                  )}
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Détail du calcul ({selectedYear})
                  </h3>
                </div>
                <table className="min-w-full divide-y divide-gray-200">
                  <tbody className="bg-white divide-y divide-gray-200 text-sm">
                    <tr>
                      <td className="px-4 py-2.5 text-gray-900 font-medium">
                        Revenus brut total
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-gray-900 whitespace-nowrap">
                        {formatAmount(yearData.gross)} €
                      </td>
                    </tr>
                    <tr className="bg-gray-50/60">
                      <td className="px-4 py-2 text-gray-500 pl-8">
                        dont exclu du calcul fiscal
                      </td>
                      <td className="px-4 py-2 text-right text-gray-500 whitespace-nowrap">
                        {formatAmount(yearData.breakdown.blackGross)} €
                      </td>
                    </tr>
                    <tr className="bg-gray-50/60">
                      <td className="px-4 py-2 text-gray-500 pl-8">
                        Base soumise au calcul d'impôts
                      </td>
                      <td className="px-4 py-2 text-right text-gray-500 whitespace-nowrap">
                        {formatAmount(yearData.breakdown.declaredGross)} €
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-gray-700">
                        Impôts estimés{" "}
                        <span className="text-xs text-gray-500">
                          (abatt. {taxes.abattementRate}% × CSG {taxes.csgRate}%)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-red-600 whitespace-nowrap">
                        -{formatAmount(yearData.breakdown.estimatedTaxes)} €
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-gray-700">
                        Charges variables{" "}
                        <span className="text-xs text-gray-500">
                          ({yearData.nights} nuits × {taxes.chargeParNuit} €)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-amber-600 whitespace-nowrap">
                        -{formatAmount(yearData.breakdown.variableCharges)} €
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-gray-700">
                        Charges fixes (foncière)
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-blue-600 whitespace-nowrap">
                        -{formatAmount(yearData.breakdown.fixedCharges)} €
                      </td>
                    </tr>
                    <tr className="bg-green-50 font-bold border-t-2 border-green-200">
                      <td className="px-4 py-3 text-green-900">
                        Revenu Net final
                      </td>
                      <td className="px-4 py-3 text-right text-green-700 whitespace-nowrap">
                        {formatAmount(yearData.net)} €
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Détail mensuel (saisies)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Mois
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Brut
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Impôts
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Charges
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Net
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {monthlyBreakdown.map((m) => (
                        <tr key={m.name} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                            {m.name}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-700 text-right whitespace-nowrap">
                            {formatAmount(m.gross)} €
                          </td>
                          <td className="px-4 py-2 text-sm text-red-600 text-right whitespace-nowrap">
                            -{formatAmount(m.estimatedTaxes)} €
                          </td>
                          <td className="px-4 py-2 text-sm text-amber-600 text-right whitespace-nowrap">
                            -{formatAmount(m.totalCharges)} €
                          </td>
                          <td
                            className={`px-4 py-2 text-sm font-semibold text-right whitespace-nowrap ${m.net >= 0 ? "text-green-700" : "text-red-600"}`}
                          >
                            {formatAmount(m.net)} €
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                        <td className="px-4 py-2.5 text-sm text-gray-900">
                          Total
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right whitespace-nowrap">
                          {formatAmount(yearData.gross)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-red-600 text-right whitespace-nowrap">
                          -{formatAmount(yearData.breakdown.estimatedTaxes)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-amber-600 text-right whitespace-nowrap">
                          -
                          {formatAmount(
                            yearData.breakdown.variableCharges +
                              yearData.breakdown.fixedCharges,
                          )}{" "}
                          €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-green-700 text-right whitespace-nowrap">
                          {formatAmount(yearData.net)} €
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* OCCUPANCY */}
          {type === "occupancy" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-blue-700 uppercase tracking-wider">
                    Taux d'occupation
                  </p>
                  <p className="mt-1 text-xl font-bold text-blue-700">
                    {yearData.occupancyRate.toFixed(2)} %
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Nuits occupées
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {yearData.occupancyNights} / {yearData.occupancyDays} j
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Nuits libres
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {freeNights}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-gray-600">
                  <span>
                    Occupation sur la période ({yearData.occupancyNights} nuits
                    sur {yearData.occupancyDays} jours)
                  </span>
                  <span>{yearData.occupancyRate.toFixed(1)} %</span>
                </div>
                <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{ width: `${clampedOccupancy}%` }}
                  />
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Occupation mois par mois ({selectedYear})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Mois
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Nuits
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Base (jours)
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-44">
                          Taux
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {monthlyBreakdown.map((m) => (
                        <tr key={m.name} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                            {m.name}
                            {m.isOngoingMonth && (
                              <span className="ml-2 text-xs text-green-700 font-medium">
                                (à date)
                              </span>
                            )}
                            {m.isFutureMonth && (
                              <span className="ml-2 text-xs text-gray-400">
                                (à venir)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-700 text-right whitespace-nowrap">
                            {m.isOngoingMonth ? m.occupancyNights : m.nights}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-500 text-right whitespace-nowrap">
                            {m.occupancyDenom}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden hidden sm:block">
                                <div
                                  className={`h-full rounded-full ${m.isFutureMonth ? "bg-gray-400" : "bg-blue-500"}`}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, m.occupancyRate))}%`,
                                  }}
                                />
                              </div>
                              <span
                                className={`text-sm font-medium w-14 text-right ${m.isFutureMonth ? "text-gray-400" : "text-gray-900"}`}
                              >
                                {m.occupancyRate.toFixed(1)} %
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Comparatif par année
                  </h3>
                </div>
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50/70">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Année
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Nuits saisies
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Taux d'occupation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {yearlyChartData.map((y) => (
                      <tr
                        key={y.year}
                        className={
                          y.year === selectedYear
                            ? "bg-blue-50/60 font-semibold"
                            : "hover:bg-gray-50"
                        }
                      >
                        <td className="px-4 py-2 text-sm text-gray-900">
                          {y.year}
                          {y.year === currentYearStr && (
                            <span className="ml-2 text-xs font-normal text-gray-500">
                              (à date)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-700 text-right">
                          {y.nights}
                        </td>
                        <td className="px-4 py-2 text-sm text-blue-700 text-right font-semibold">
                          {y.occupancyRate.toFixed(2)} %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* NIGHTS */}
          {type === "nights" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total nuits saisies
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {yearData.nights}
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Nuits à date
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {yearDataToDate.nights}
                  </p>
                </div>
                <div
                  className={`border rounded-lg p-4 ${isCurrentYear ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200"}`}
                >
                  <p
                    className={`text-xs font-medium uppercase tracking-wider ${isCurrentYear ? "text-blue-700" : "text-gray-500"}`}
                  >
                    {isCurrentYear
                      ? "Projection fin d'année"
                      : "Moyenne par mois"}
                  </p>
                  <p
                    className={`mt-1 text-xl font-bold ${isCurrentYear ? "text-blue-700" : "text-gray-900"}`}
                  >
                    {isCurrentYear
                      ? `${projectedYearData.nights}`
                      : `${(yearData.nights / 12).toFixed(1)}`}
                  </p>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Répartition par plateforme
                  </h3>
                </div>
                {platformRows.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-gray-500 text-center">
                    Aucune nuit enregistrée pour {selectedYear}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50/70">
                        <tr>
                          <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Plateforme
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Nuits
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Part
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Brut / nuit
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {platformRows.map((p) => (
                          <tr key={p.name} className="hover:bg-gray-50">
                            <td className="px-4 py-2.5 text-sm font-medium text-gray-900 whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: p.color }}
                                />
                                {p.name}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-sm font-semibold text-gray-900 text-right whitespace-nowrap">
                              {p.nights}
                            </td>
                            <td className="px-4 py-2.5 text-sm text-gray-600 text-right whitespace-nowrap">
                              {p.nightsPercent.toFixed(1)} %
                            </td>
                            <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                              {formatAmount(p.avgGrossPerNight)} €
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Nuitées par mois (saisies)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Mois
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Nuits
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Part
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Brut / nuit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {monthlyBreakdown.map((m) => (
                        <tr key={m.name} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                            {m.name}
                          </td>
                          <td className="px-4 py-2 text-sm font-medium text-gray-900 text-right whitespace-nowrap">
                            {m.nights}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-500 text-right whitespace-nowrap">
                            {yearData.nights > 0
                              ? `${((m.nights / yearData.nights) * 100).toFixed(1)} %`
                              : "0.0 %"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-700 text-right whitespace-nowrap">
                            {m.nights > 0
                              ? `${formatAmount(m.gross / m.nights)} €`
                              : "-"}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                        <td className="px-4 py-2.5 text-sm text-gray-900">
                          Total
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          {yearData.nights}
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          100 %
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                          {yearData.nights > 0
                            ? `${formatAmount(yearData.gross / yearData.nights)} €`
                            : "-"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TOTAL NET GLOBAL */}
          {type === "totalNet" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-emerald-700 uppercase tracking-wider">
                    Total Net cumulé
                  </p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {formatAmount(totalNetAllYears)} €
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Brut cumulé
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {formatAmount(globalTotals.totalGross)} €
                  </p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total nuits cumulées
                  </p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {globalTotals.totalNights}
                  </p>
                  {yearlyChartData.length > 0 && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      Moy. {formatAmount(totalNetAllYears / yearlyChartData.length)} € net / an
                    </p>
                  )}
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Détail année par année
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Année
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Nuits
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Brut
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Impôts
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Ch. var.
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Ch. fixes
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Net
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Cumul Net
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {globalTotals.rows.map((y) => (
                        <tr key={y.year} className="hover:bg-gray-50">
                          <td className="px-4 py-2.5 text-sm font-medium text-gray-900 whitespace-nowrap">
                            {y.year}
                            {y.year === currentYearStr && (
                              <span className="ml-1.5 text-xs font-normal text-gray-500">
                                (en cours)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                            {y.nights}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                            {formatAmount(y.gross)} €
                          </td>
                          <td className="px-4 py-2.5 text-sm text-red-600 text-right whitespace-nowrap">
                            -{formatAmount(y.estimatedTaxes)} €
                          </td>
                          <td className="px-4 py-2.5 text-sm text-amber-600 text-right whitespace-nowrap">
                            -{formatAmount(y.variableCharges)} €
                          </td>
                          <td className="px-4 py-2.5 text-sm text-blue-600 text-right whitespace-nowrap">
                            -{formatAmount(y.fixedCharges)} €
                          </td>
                          <td
                            className={`px-4 py-2.5 text-sm font-semibold text-right whitespace-nowrap ${y.net >= 0 ? "text-emerald-700" : "text-red-600"}`}
                          >
                            {formatAmount(y.net)} €
                          </td>
                          <td className="px-4 py-2.5 text-sm font-semibold text-gray-900 text-right whitespace-nowrap">
                            {formatAmount(y.cumulativeNet)} €
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-emerald-50 font-bold border-t-2 border-emerald-200">
                        <td className="px-4 py-2.5 text-sm text-emerald-900">
                          Total
                        </td>
                        <td className="px-4 py-2.5 text-sm text-emerald-900 text-right whitespace-nowrap">
                          {globalTotals.totalNights}
                        </td>
                        <td className="px-4 py-2.5 text-sm text-emerald-900 text-right whitespace-nowrap">
                          {formatAmount(globalTotals.totalGross)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-red-700 text-right whitespace-nowrap">
                          -{formatAmount(globalTotals.totalTaxes)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-amber-700 text-right whitespace-nowrap">
                          -{formatAmount(globalTotals.totalVarCharges)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-blue-700 text-right whitespace-nowrap">
                          -{formatAmount(globalTotals.totalFixedCharges)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-emerald-800 text-right whitespace-nowrap">
                          {formatAmount(totalNetAllYears)} €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-emerald-900 text-right whitespace-nowrap">
                          {formatAmount(totalNetAllYears)} €
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-200 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
