import React, { useEffect, useMemo } from "react";
import { X, Home } from "lucide-react";
import { HouseCost } from "../types";

interface YearlyDeduction {
  year: string;
  net: number;
}

interface HouseCostModalProps {
  onClose: () => void;
  houseCosts: HouseCost[];
  yearlyData: YearlyDeduction[];
  totalInvestment: number;
  totalNetAllYears: number;
  remainingInvestment: number;
  currentYearStr: string;
}

export function HouseCostModal({
  onClose,
  houseCosts,
  yearlyData,
  totalInvestment,
  totalNetAllYears,
  remainingInvestment,
  currentYearStr,
}: HouseCostModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const yearlyBreakdown = useMemo(() => {
    let cumulative = 0;
    return yearlyData.map((item) => {
      cumulative += item.net;
      const remaining = totalInvestment - cumulative;
      return {
        year: item.year,
        net: item.net,
        cumulative,
        remaining,
      };
    });
  }, [yearlyData, totalInvestment]);

  const progressPercent =
    totalInvestment > 0
      ? Math.min(100, Math.max(0, (totalNetAllYears / totalInvestment) * 100))
      : 0;

  const formatAmount = (value: number) =>
    Math.round(value).toLocaleString("fr-FR");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="house-cost-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="house-cost-modal-title"
                className="text-lg font-bold text-gray-900"
              >
                Détail du coût maison
              </h2>
              <p className="text-xs text-gray-500">
                Investissement initial et revenus nets déduits par année
              </p>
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                Coût total initial
              </p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {formatAmount(totalInvestment)} €
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
              <p className="text-xs font-medium text-emerald-700 uppercase tracking-wider">
                Total soustrait (Net)
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-700">
                {totalNetAllYears >= 0 ? "-" : "+"}
                {formatAmount(Math.abs(totalNetAllYears))} €
              </p>
            </div>
            <div
              className={`border rounded-lg p-4 ${
                remainingInvestment > 0
                  ? "bg-amber-50 border-amber-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <p
                className={`text-xs font-medium uppercase tracking-wider ${
                  remainingInvestment > 0
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                Reste à amortir
              </p>
              <p
                className={`mt-1 text-xl font-bold ${
                  remainingInvestment > 0
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                {remainingInvestment > 0
                  ? `${formatAmount(remainingInvestment)} €`
                  : "0 €"}
              </p>
              {remainingInvestment < 0 && (
                <p className="text-xs text-emerald-700 font-medium mt-0.5">
                  Amorti (+{formatAmount(Math.abs(remainingInvestment))} €)
                </p>
              )}
            </div>
          </div>

          {/* Progress bar */}
          {totalInvestment > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-gray-600">
                <span>Progression de l'amortissement</span>
                <span>{progressPercent.toFixed(1)} %</span>
              </div>
              <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* House costs breakdown */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">
                Détail des coûts maison
              </h3>
            </div>
            {houseCosts.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-500 text-center">
                Aucun coût maison enregistré dans les paramètres.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50/70">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Désignation
                    </th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Montant
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {houseCosts.map((cost) => (
                    <tr key={cost.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 text-sm text-gray-900">
                        {cost.name}
                      </td>
                      <td className="px-4 py-2.5 text-sm font-medium text-gray-900 text-right">
                        {formatAmount(cost.amount)} €
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                    <td className="px-4 py-2.5 text-sm text-gray-900">
                      Total des coûts
                    </td>
                    <td className="px-4 py-2.5 text-sm text-gray-900 text-right">
                      {formatAmount(totalInvestment)} €
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          {/* Yearly subtraction breakdown */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">
                Revenus nets soustraits par année
              </h3>
            </div>
            {yearlyBreakdown.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-500 text-center">
                Aucune donnée annuelle disponible.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50/70">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Année
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Soustrait (Net)
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Cumul soustrait
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Reste
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {yearlyBreakdown.map((row) => (
                      <tr key={row.year} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 text-sm font-medium text-gray-900 whitespace-nowrap">
                          {row.year}
                          {row.year === currentYearStr && (
                            <span className="ml-2 text-xs font-normal text-gray-500">
                              (en cours / saisi)
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-sm font-semibold text-right whitespace-nowrap ${
                            row.net >= 0 ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {row.net >= 0
                            ? `-${formatAmount(row.net)}`
                            : `+${formatAmount(Math.abs(row.net))}`}{" "}
                          €
                        </td>
                        <td className="px-4 py-2.5 text-sm text-gray-700 text-right whitespace-nowrap">
                          {formatAmount(row.cumulative)} €
                        </td>
                        <td
                          className={`px-4 py-2.5 text-sm font-medium text-right whitespace-nowrap ${
                            row.remaining > 0
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {row.remaining > 0
                            ? `${formatAmount(row.remaining)} €`
                            : `0 € (${row.remaining < 0 ? `+${formatAmount(Math.abs(row.remaining))} €` : "soldé"})`}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                      <td className="px-4 py-2.5 text-sm text-gray-900">
                        Total
                      </td>
                      <td
                        className={`px-4 py-2.5 text-sm text-right whitespace-nowrap ${
                          totalNetAllYears >= 0
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        {totalNetAllYears >= 0
                          ? `-${formatAmount(totalNetAllYears)}`
                          : `+${formatAmount(Math.abs(totalNetAllYears))}`}{" "}
                        €
                      </td>
                      <td className="px-4 py-2.5 text-sm text-gray-900 text-right whitespace-nowrap">
                        {formatAmount(totalNetAllYears)} €
                      </td>
                      <td
                        className={`px-4 py-2.5 text-sm text-right whitespace-nowrap ${
                          remainingInvestment > 0
                            ? "text-amber-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {remainingInvestment > 0
                          ? `${formatAmount(remainingInvestment)} €`
                          : "0 €"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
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
