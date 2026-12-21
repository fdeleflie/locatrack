import React, { useMemo, useState } from "react";
import { useStore } from "../store";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  AreaChart,
  Area,
} from "recharts";
import { Clock, Info, ArrowUpRight, ArrowDownRight, ChevronRight } from "lucide-react";
import { HouseCostModal } from "./HouseCostModal";
import { KpiDetailModal, KpiModalType } from "./KpiDetailModal";

export function Dashboard() {
  const { state } = useStore();
  const [selectedYear, setSelectedYear] = useState(
    new Date().getFullYear().toString(),
  );
  const [showHouseCostModal, setShowHouseCostModal] = useState(false);
  const [activeKpiModal, setActiveKpiModal] = useState<KpiModalType | null>(
    null,
  );

  const years = useMemo(() => {
    const y = new Set<string>(
      state.transactions.map((t) => t.date.substring(0, 4)),
    );
    y.add(new Date().getFullYear().toString());
    return Array.from(y).sort((a, b) => b.localeCompare(a));
  }, [state.transactions]);

  const distributedDays = useMemo(() => {
    const days: {
      date: string;
      amount: number;
      platform: string;
      fiscalAmount: number;
    }[] = [];
    state.transactions.forEach((t) => {
      const nights = t.nights || 1;
      const dailyAmount = t.amount / nights;
      let fiscalAmount =
        t.clientAmount !== undefined &&
        t.clientAmount !== null &&
        !isNaN(t.clientAmount) &&
        t.clientAmount > 0
          ? t.clientAmount
          : t.amount;
      if (state.settings.platformExcludeFiscal?.[t.platform]) {
        fiscalAmount = 0;
      }
      const dailyFiscalAmount = fiscalAmount / nights;
      const current = new Date(t.date);
      for (let i = 0; i < nights; i++) {
        days.push({
          date: current.toISOString().split("T")[0],
          amount: dailyAmount,
          platform: t.platform,
          fiscalAmount: dailyFiscalAmount,
        });
        current.setDate(current.getDate() + 1);
      }
    });
    return days;
  }, [state.transactions, state.settings.platformExcludeFiscal]);

  const yearData = useMemo(() => {
    const yearDays = distributedDays.filter((d) =>
      d.date.startsWith(selectedYear),
    );
    const previousYearStr = (parseInt(selectedYear) - 1).toString();
    const previousYearDays = distributedDays.filter((d) =>
      d.date.startsWith(previousYearStr),
    );

    const nights = yearDays.length;
    const gross = yearDays.reduce((acc, curr) => acc + curr.amount, 0);
    const fiscalGross = yearDays.reduce(
      (acc, curr) => acc + curr.fiscalAmount,
      0,
    );

    const previousGross = previousYearDays.reduce(
      (acc, curr) => acc + curr.amount,
      0,
    );
    const previousNights = previousYearDays.length;

    // Platform breakdown
    const platformStats: Record<string, { nights: number; gross: number }> = {};
    state.settings.platforms.forEach((p) => {
      platformStats[p] = { nights: 0, gross: 0 };
    });

    yearDays.forEach((d) => {
      if (!platformStats[d.platform]) {
        platformStats[d.platform] = { nights: 0, gross: 0 };
      }
      platformStats[d.platform].nights += 1;
      platformStats[d.platform].gross += d.amount;
    });

    const currentYearTaxes = state.settings.yearlyTaxes?.[selectedYear] ||
      state.settings.yearlyTaxes?.[new Date().getFullYear().toString()] || {
        csgRate: 18.6,
        taxRate: 11,
        abattementRate: 70,
        chargeParNuit: 5,
        chargeFonciere: 383,
      };

    const prevYearTaxes =
      state.settings.yearlyTaxes?.[(parseInt(selectedYear) - 1).toString()] ||
      currentYearTaxes;

    // Approximate calculations (to be refined by user)
    // Charges
    const variableCharges = nights * currentYearTaxes.chargeParNuit;
    const fixedCharges = currentYearTaxes.chargeFonciere;
    const totalCharges = variableCharges + fixedCharges;

    // Taxes (Micro-BIC estimation according to user's exact formula)
    const blackGross = yearDays
      .filter(
        (d) =>
          d.platform === "Black" ||
          d.platform.toLowerCase() === "black" ||
          state.settings.platformExcludeFiscal?.[d.platform],
      )
      .reduce((acc, curr) => acc + curr.amount, 0);
    const declaredGross = gross - blackGross;

    // User formula: (AG61+AH61+AJ61)*AH68/100*AH70/100
    const estimatedTaxes =
      declaredGross *
      (currentYearTaxes.abattementRate / 100) *
      (currentYearTaxes.csgRate / 100);

    // Net calculations
    const net = gross - estimatedTaxes - variableCharges - fixedCharges;
    const netNet = net; // Keeping variable for compatibility if used elsewhere

    // Previous year net
    const prevBlackGross = previousYearDays
      .filter(
        (d) =>
          d.platform === "Black" ||
          d.platform.toLowerCase() === "black" ||
          state.settings.platformExcludeFiscal?.[d.platform],
      )
      .reduce((acc, curr) => acc + curr.amount, 0);
    const prevDeclaredGross = previousGross - prevBlackGross;
    const prevVariableCharges = previousNights * prevYearTaxes.chargeParNuit;
    const prevTotalCharges = prevVariableCharges + prevYearTaxes.chargeFonciere;
    const prevEstimatedTaxes =
      prevDeclaredGross *
      (prevYearTaxes.abattementRate / 100) *
      (prevYearTaxes.csgRate / 100);
    const prevNet = previousGross - prevTotalCharges - prevEstimatedTaxes;

    const gainNet = net - prevNet;
    const gainNetPercent = prevNet > 0 ? (gainNet / prevNet) * 100 : 0;

    let daysInYear = 365;
    const yearNum = parseInt(selectedYear);
    if ((yearNum % 4 === 0 && yearNum % 100 !== 0) || yearNum % 400 === 0) {
      daysInYear = 366;
    }

    const currentYearNum = new Date().getFullYear();
    let occupancyRate = 0;
    let occupancyNights = nights;
    let occupancyDays = daysInYear;
    
    if (yearNum >= currentYearNum) {
      const startOfYear = new Date(yearNum, 0, 1);
      const todayDate = new Date();
      const diffTime = Math.max(0, todayDate.getTime() - startOfYear.getTime());
      let daysElapsed = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (daysElapsed === 0) daysElapsed = 1;
      
      const todayStr = todayDate.toISOString().split("T")[0];
      const nightsToDate = distributedDays.filter(
        (d) => d.date.startsWith(selectedYear) && d.date <= todayStr
      ).length;
      
      occupancyNights = nightsToDate;
      occupancyDays = daysElapsed;
      occupancyRate = (nightsToDate / daysElapsed) * 100;
    } else {
      occupancyRate = (nights / Math.max(1, daysInYear)) * 100;
    }

    return {
      nights,
      gross,
      fiscalGross,
      net,
      netNet,
      platformStats,
      occupancyRate,
      occupancyNights,
      occupancyDays,
      daysInYear,
      gainNet,
      gainNetPercent,
      yearDays,
      breakdown: {
        estimatedTaxes,
        variableCharges,
        fixedCharges,
        blackGross,
        declaredGross,
        taxesConfig: currentYearTaxes,
      },
    };
  }, [distributedDays, selectedYear, state.settings]);

  const yearDataToDate = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    const yearDays = distributedDays.filter(
      (d) => d.date.startsWith(selectedYear) && d.date <= today,
    );
    const previousYearStr = (parseInt(selectedYear) - 1).toString();
    const prevToday = new Date(
      new Date().setFullYear(new Date().getFullYear() - 1),
    )
      .toISOString()
      .split("T")[0];
    const previousYearDays = distributedDays.filter(
      (d) => d.date.startsWith(previousYearStr) && d.date <= prevToday,
    );

    const nights = yearDays.length;
    const gross = yearDays.reduce((acc, curr) => acc + curr.amount, 0);
    const fiscalGross = yearDays.reduce(
      (acc, curr) => acc + curr.fiscalAmount,
      0,
    );

    const previousGross = previousYearDays.reduce(
      (acc, curr) => acc + curr.amount,
      0,
    );
    const previousNights = previousYearDays.length;

    // Platform breakdown
    const platformStats: Record<string, { nights: number; gross: number }> = {};
    state.settings.platforms.forEach((p) => {
      platformStats[p] = { nights: 0, gross: 0 };
    });

    yearDays.forEach((d) => {
      if (!platformStats[d.platform]) {
        platformStats[d.platform] = { nights: 0, gross: 0 };
      }
      platformStats[d.platform].nights += 1;
      platformStats[d.platform].gross += d.amount;
    });

    const currentYearTaxes = state.settings.yearlyTaxes?.[selectedYear] ||
      state.settings.yearlyTaxes?.[new Date().getFullYear().toString()] || {
        csgRate: 18.6,
        taxRate: 11,
        abattementRate: 70,
        chargeParNuit: 5,
        chargeFonciere: 383,
      };

    const variableCharges = nights * currentYearTaxes.chargeParNuit;
    const fixedCharges = currentYearTaxes.chargeFonciere;

    const blackGross = yearDays
      .filter(
        (d) =>
          d.platform === "Black" ||
          d.platform.toLowerCase() === "black" ||
          state.settings.platformExcludeFiscal?.[d.platform],
      )
      .reduce((acc, curr) => acc + curr.amount, 0);
    const declaredGross = gross - blackGross;
    const estimatedTaxes =
      declaredGross *
      (currentYearTaxes.abattementRate / 100) *
      (currentYearTaxes.csgRate / 100);
    const net = gross - estimatedTaxes - variableCharges - fixedCharges;

    const startOfYear = new Date(parseInt(selectedYear), 0, 1);
    let todayDate = new Date();
    if (selectedYear !== todayDate.getFullYear().toString()) {
      todayDate = new Date(parseInt(selectedYear), 11, 31);
    }
    const diffTime = Math.max(0, todayDate.getTime() - startOfYear.getTime());
    let daysElapsed = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    if (daysElapsed === 0) daysElapsed = 1;
    const occupancyRate = (nights / daysElapsed) * 100;

    return {
      nights,
      gross,
      fiscalGross,
      net,
      platformStats,
      occupancyRate,
    };
  }, [distributedDays, selectedYear, state.settings]);

  // Monthly breakdown
  const months = [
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

  const projectionMetrics = useMemo(() => {
    const today = new Date();
    const currentYearStr = today.getFullYear().toString();
    const todayStr = today.toISOString().split("T")[0];
    const mmdd = todayStr.substring(5, 10);
    
    const historicalYears = years.filter((y) => y < currentYearStr);
    
    let ytdWeight = 0;
    const weights = new Array(12).fill(1 / 12);
    
    if (historicalYears.length > 0) {
      let totalHistGross = 0;
      let totalHistYtdGross = 0;
      const monthTotals = new Array(12).fill(0);
      
      historicalYears.forEach((y) => {
        const yDays = distributedDays.filter((d) => d.date.startsWith(y));
        yDays.forEach((d) => {
          totalHistGross += d.amount;
          const m = parseInt(d.date.substring(5, 7)) - 1;
          monthTotals[m] += d.amount;
          if (d.date.substring(5, 10) <= mmdd) {
            totalHistYtdGross += d.amount;
          }
        });
      });
      
      if (totalHistGross > 0) {
        ytdWeight = totalHistYtdGross / totalHistGross;
        for (let i = 0; i < 12; i++) {
          weights[i] = monthTotals[i] / totalHistGross;
        }
      }
    } else {
      const startOfYear = new Date(today.getFullYear(), 0, 1);
      const daysElapsed = Math.max(1, Math.ceil((today.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)));
      const daysInYear = ((today.getFullYear() % 4 === 0 && today.getFullYear() % 100 !== 0) || today.getFullYear() % 400 === 0) ? 366 : 365;
      ytdWeight = daysElapsed / daysInYear;
    }
    
    const safeWeight = Math.max(0.01, ytdWeight);
    const multiplier = 1 / safeWeight;

    const currentYearDaysToDate = distributedDays.filter(
      (d) => d.date.startsWith(currentYearStr) && d.date.substring(5, 10) <= mmdd
    );
    const currentYtdGross = currentYearDaysToDate.reduce((a, b) => a + b.amount, 0);
    const currentYtdFiscal = currentYearDaysToDate.reduce((a, b) => a + b.fiscalAmount, 0);
    const currentYtdNights = currentYearDaysToDate.length;
    
    return {
      ytdWeight: safeWeight,
      monthWeights: weights,
      multiplier,
      estimatedTotalGross: currentYtdGross * multiplier,
      estimatedTotalFiscal: currentYtdFiscal * multiplier,
      estimatedTotalNights: Math.round(currentYtdNights * multiplier),
    };
  }, [years, distributedDays]);

  const projectedYearData = useMemo(() => {
    const multiplier = projectionMetrics.multiplier;
    const projectedPlatformStats: Record<string, { nights: number; gross: number }> = {};
    
    Object.keys(yearDataToDate.platformStats).forEach(p => {
       projectedPlatformStats[p] = {
          nights: Math.round(yearDataToDate.platformStats[p].nights * multiplier),
          gross: yearDataToDate.platformStats[p].gross * multiplier
       };
    });

    return {
      nights: Math.round(yearDataToDate.nights * multiplier),
      gross: yearDataToDate.gross * multiplier,
      fiscalGross: projectionMetrics.estimatedTotalFiscal,
      net: yearDataToDate.net * multiplier,
      platformStats: projectedPlatformStats,
      occupancyRate: Math.min(100, yearDataToDate.occupancyRate), // keep it as is, it's an average
    };
  }, [yearDataToDate, projectionMetrics]);
  const monthlyData = useMemo(() => {
    const today = new Date();
    const currentYearStr = today.getFullYear().toString();
    const currentMonthIndex = today.getMonth();

    return months.map((monthName, index) => {
      const monthPrefix = `${selectedYear}-${(index + 1).toString().padStart(2, "0")}`;
      
      const yTaxes = state.settings.yearlyTaxes?.[selectedYear] ||
        state.settings.yearlyTaxes?.[currentYearStr] || {
          csgRate: 18.6,
          taxRate: 11,
          abattementRate: 70,
          chargeParNuit: 5,
          chargeFonciere: 383,
        };
        
      if (selectedYear === currentYearStr && index > currentMonthIndex) {
         // Projeté
         const projGross = projectionMetrics.estimatedTotalGross * projectionMetrics.monthWeights[index];
         const projFiscal = projectionMetrics.estimatedTotalFiscal * projectionMetrics.monthWeights[index];
         const projNights = Math.round(projectionMetrics.estimatedTotalNights * projectionMetrics.monthWeights[index]);
         
         const variableCharges = projNights * yTaxes.chargeParNuit;
         const fixedCharges = yTaxes.chargeFonciere / 12;
         const estimatedTaxes = projGross * (yTaxes.abattementRate / 100) * (yTaxes.csgRate / 100);
         const net = projGross - estimatedTaxes - variableCharges - fixedCharges;
         
         return { name: monthName, gross: projGross, fiscalGross: projFiscal, net: net, status: 'projeté' };
      } else {
         const days = yearData.yearDays.filter((d) =>
           d.date.startsWith(monthPrefix),
         );
         const gross = days.reduce((acc, curr) => acc + curr.amount, 0);
         const fiscalGross = days.reduce((acc, curr) => acc + curr.fiscalAmount, 0);
         const nights = days.length;

         const blackGross = days
           .filter(
             (d) =>
               d.platform === "Black" ||
               d.platform.toLowerCase() === "black" ||
               state.settings.platformExcludeFiscal?.[d.platform],
           )
           .reduce((acc, curr) => acc + curr.amount, 0);
         const declaredGross = gross - blackGross;

         const variableCharges = nights * yTaxes.chargeParNuit;
         const fixedCharges = yTaxes.chargeFonciere / 12;
         const estimatedTaxes = declaredGross * (yTaxes.abattementRate / 100) * (yTaxes.csgRate / 100);
         const net = gross - estimatedTaxes - variableCharges - fixedCharges;

         let status = 'réalisé';
         if (selectedYear === currentYearStr && index === currentMonthIndex) {
             status = 'à date';
         }

         return { name: monthName, gross, fiscalGross, net, status };
      }
    });
  }, [yearData.yearDays, selectedYear, state.settings, projectionMetrics]);

  const yearlyChartData = useMemo(() => {
    return years
      .map((y) => {
        const yDays = distributedDays.filter((d) => d.date.startsWith(y));
        const nights = yDays.length;
        const gross = yDays.reduce((acc, curr) => acc + curr.amount, 0);
        const blackGross = yDays
          .filter(
            (d) =>
              d.platform === "Black" ||
              d.platform.toLowerCase() === "black" ||
              state.settings.platformExcludeFiscal?.[d.platform],
          )
          .reduce((acc, curr) => acc + curr.amount, 0);
        const declaredGross = gross - blackGross;

        const yTaxes = state.settings.yearlyTaxes?.[y] ||
          state.settings.yearlyTaxes?.[new Date().getFullYear().toString()] || {
            csgRate: 18.6,
            taxRate: 11,
            abattementRate: 70,
            chargeParNuit: 5,
            chargeFonciere: 383,
          };

        const variableCharges = nights * yTaxes.chargeParNuit;
        const fixedCharges = yTaxes.chargeFonciere;
        const estimatedTaxes =
          declaredGross *
          (yTaxes.abattementRate / 100) *
          (yTaxes.csgRate / 100);
        const net = gross - estimatedTaxes - variableCharges - fixedCharges;

        let daysInYear = 365;
        const yearNum = parseInt(y);
        if ((yearNum % 4 === 0 && yearNum % 100 !== 0) || yearNum % 400 === 0) {
          daysInYear = 366;
        }
        
        let occupancyRate = 0;
        const currentYearNum = new Date().getFullYear();
        if (yearNum >= currentYearNum) {
          const startOfYear = new Date(yearNum, 0, 1);
          const todayDate = new Date();
          const diffTime = Math.max(0, todayDate.getTime() - startOfYear.getTime());
          let daysElapsed = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          if (daysElapsed === 0) daysElapsed = 1;
          
          const todayStr = todayDate.toISOString().split("T")[0];
          const nightsToDate = distributedDays.filter(
            (d) => d.date.startsWith(y) && d.date <= todayStr
          ).length;
          
          occupancyRate = (nightsToDate / daysElapsed) * 100;
        } else {
          occupancyRate = (nights / Math.max(1, daysInYear)) * 100;
        }

        const fiscalGross = yDays.reduce(
          (acc, curr) => acc + curr.fiscalAmount,
          0,
        );

        return {
          year: y,
          net: Math.round(net),
          gross: Math.round(gross),
          nights,
          estimatedTaxes: Math.round(estimatedTaxes),
          variableCharges: Math.round(variableCharges),
          fixedCharges: Math.round(fixedCharges),
          fiscalGross: Math.round(fiscalGross),
          occupancyRate: Number(occupancyRate.toFixed(2)),
          netPerNight: nights > 0 ? Number((net / nights).toFixed(2)) : 0,
        };
      })
      .reverse(); // chronological order for chart
  }, [years, distributedDays, state.settings]);

  const monthlyComparisonData = useMemo(() => {
    const today = new Date();
    const currentYear = today.getFullYear().toString();
    const currentMonthIndex = today.getMonth();

    return months.map((monthName, index) => {
      const monthStr = (index + 1).toString().padStart(2, "0");
      const dataPoint: any = { name: monthName === "Juin" ? "Juin" : monthName === "Juillet" ? "Juil" : monthName.substring(0, 3) };

      years.forEach((y) => {
        const yTaxes = state.settings.yearlyTaxes?.[y] ||
          state.settings.yearlyTaxes?.[currentYear] || {
            csgRate: 18.6,
            taxRate: 11,
            abattementRate: 70,
            chargeParNuit: 5,
            chargeFonciere: 383,
          };

        if (y === currentYear && index > currentMonthIndex) {
           const projGross = projectionMetrics.estimatedTotalGross * projectionMetrics.monthWeights[index];
           const projNights = Math.round(projectionMetrics.estimatedTotalNights * projectionMetrics.monthWeights[index]);
           
           const variableCharges = projNights * yTaxes.chargeParNuit;
           const fixedCharges = yTaxes.chargeFonciere / 12;
           const estimatedTaxes = projGross * (yTaxes.abattementRate / 100) * (yTaxes.csgRate / 100);
           const net = projGross - estimatedTaxes - variableCharges - fixedCharges;
           
           dataPoint[`${y}_projected`] = Math.round(net);
        } else {
           const monthPrefix = `${y}-${monthStr}`;
           const days = distributedDays.filter((d) => d.date.startsWith(monthPrefix));
           const nights = days.length;
           const gross = days.reduce((acc, curr) => acc + curr.amount, 0);

           const blackGross = days
             .filter(
               (d) =>
                 d.platform === "Black" ||
                 d.platform.toLowerCase() === "black" ||
                 state.settings.platformExcludeFiscal?.[d.platform],
             )
             .reduce((acc, curr) => acc + curr.amount, 0);
           const declaredGross = gross - blackGross;

           const variableCharges = nights * yTaxes.chargeParNuit;
           const fixedCharges = yTaxes.chargeFonciere / 12;
           const estimatedTaxes = declaredGross * (yTaxes.abattementRate / 100) * (yTaxes.csgRate / 100);
           const net = gross - estimatedTaxes - variableCharges - fixedCharges;

           dataPoint[y] = Math.round(net);
           
           if (y === currentYear && index === currentMonthIndex) {
              dataPoint[`${y}_projected`] = Math.round(net);
           }
        }
      });
      return dataPoint;
    });
  }, [months, years, distributedDays, state.settings, projectionMetrics]);

  const totalNetAllYears = useMemo(() => {
    return yearlyChartData.reduce((acc, curr) => acc + curr.net, 0);
  }, [yearlyChartData]);

  const totalInvestment = useMemo(() => {
    return (
      state.settings.houseCosts?.reduce((acc, curr) => acc + curr.amount, 0) ||
      0
    );
  }, [state.settings.houseCosts]);

  const remainingInvestment = totalInvestment - totalNetAllYears;

  const expensesData = useMemo(() => {
    return [
      {
        name: "Impôts estimés",
        value: Math.round(yearData.breakdown.estimatedTaxes),
        color: "#ef4444",
      },
      {
        name: "Charges variables",
        value: Math.round(yearData.breakdown.variableCharges),
        color: "#f59e0b",
      },
      {
        name: "Charges fixes",
        value: Math.round(yearData.breakdown.fixedCharges),
        color: "#3b82f6",
      },
      { name: "Revenu Net", value: Math.round(yearData.net), color: "#10b981" },
    ].filter((d) => d.value > 0);
  }, [yearData]);

  const platformData = useMemo(() => {
    return Object.keys(yearData.platformStats)
      .map((platform, index) => {
        const defaultColors = [
          "#2563eb",
          "#16a34a",
          "#d97706",
          "#dc2626",
          "#9333ea",
          "#0891b2",
          "#be123c",
        ];
        return {
          name: platform,
          value: Math.round(yearData.platformStats[platform].gross),
          nights: yearData.platformStats[platform].nights,
          color:
            state.settings.platformColors?.[platform] ||
            defaultColors[index % defaultColors.length],
        };
      })
      .filter((d) => d.value > 0);
  }, [yearData.platformStats, state.settings.platformColors]);

  const currentYearStr = new Date().getFullYear().toString();
  const formattedToday = new Date().toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
  });
  
  const isPastYear = parseInt(selectedYear) < parseInt(currentYearStr);
  const yearStatusLabel = isPastYear ? "(Réalisé)" : "(Projections incluses)";

  const [comparisonRefYear, setComparisonRefYear] = useState(() => {
    const current = new Date().getFullYear().toString();
    return years.includes(current) ? current : years[0] || current;
  });

  const comparisonData = useMemo(() => {
    const today = new Date();
    const todayStr = `${(today.getMonth() + 1).toString().padStart(2, "0")}-${today.getDate().toString().padStart(2, "0")}`;

    const isBeforeOrOnTodayMD = (dateStr: string) => {
      const md = dateStr.substring(5, 10);
      return md <= todayStr;
    };

    return years.map((y) => {
      const periodDays = distributedDays.filter(
        (d) => d.date.startsWith(y) && isBeforeOrOnTodayMD(d.date),
      );
      const gross = periodDays.reduce((acc, curr) => acc + curr.amount, 0);
      const nights = periodDays.length;
      const blackGross = periodDays
        .filter(
          (d) =>
            d.platform === "Black" ||
            d.platform.toLowerCase() === "black" ||
            state.settings.platformExcludeFiscal?.[d.platform],
        )
        .reduce((acc, curr) => acc + curr.amount, 0);
      const declaredGross = gross - blackGross;

      const yTaxes = state.settings.yearlyTaxes?.[y] ||
        state.settings.yearlyTaxes?.[currentYearStr] || {
          csgRate: 18.6,
          taxRate: 11,
          abattementRate: 70,
          chargeParNuit: 5,
          chargeFonciere: 383,
        };

      const estimatedTaxes =
        declaredGross * (yTaxes.abattementRate / 100) * (yTaxes.csgRate / 100);
      const variableCharges = nights * yTaxes.chargeParNuit;

      // Elapsed days in period of year y
      const startOfYear = new Date(parseInt(y), 0, 1);
      const endOfPeriod = new Date(
        parseInt(y),
        today.getMonth(),
        today.getDate(),
      );
      const diffTime = Math.abs(endOfPeriod.getTime() - startOfYear.getTime());
      const elapsedDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      const isLeap = (yearNum: number) =>
        (yearNum % 4 === 0 && yearNum % 100 !== 0) || yearNum % 400 === 0;
      const totalDays = isLeap(parseInt(y)) ? 366 : 365;

      const fixedCharges = yTaxes.chargeFonciere * (elapsedDays / totalDays);
      const net = gross - estimatedTaxes - variableCharges - fixedCharges;

      const occupancyRate = (nights / elapsedDays) * 100;

      return {
        year: y,
        gross: Math.round(gross),
        nights,
        occupancyRate: Number(occupancyRate.toFixed(1)),
        net: Math.round(net),
        elapsedDays,
      };
    });
  }, [years, distributedDays, state.settings, currentYearStr]);

  const referenceYearComparison = useMemo(() => {
    return comparisonData.find((d) => d.year === comparisonRefYear);
  }, [comparisonData, comparisonRefYear]);

  const chartColors = [
    "#2563eb",
    "#16a34a",
    "#d97706",
    "#dc2626",
    "#9333ea",
    "#0891b2",
    "#be123c",
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-semibold text-gray-800">
          Synthèse Annuelle
        </h2>
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="border border-gray-300 rounded-md shadow-sm py-2 px-4 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-base font-semibold bg-white"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              Année {y}
            </option>
          ))}
        </select>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <button
          type="button"
          onClick={() => setActiveKpiModal("gross")}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-gray-400 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-gray-400"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Revenus Brut</p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-700 transition-colors" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {Math.round(yearData.gross).toLocaleString()} €
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveKpiModal("net")}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-green-300 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-green-400"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Revenus Net</p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-green-600 transition-colors" />
          </div>
          <p className="mt-2 text-2xl font-bold text-green-600">
            {Math.round(yearData.net).toLocaleString()} €
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveKpiModal("occupancy")}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-blue-300 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-sm font-medium text-gray-500">
              Taux d'occupation {isPastYear ? "" : "(à date)"}
            </p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 transition-colors shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {yearData.occupancyRate.toFixed(2)} %
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveKpiModal("nights")}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Nb nuits total</p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-indigo-600 transition-colors" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {yearData.nights}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveKpiModal("totalNet")}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-sm font-medium text-gray-500">
              Total Net (Global)
            </p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-700 transition-colors shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {totalNetAllYears.toLocaleString()} €
          </p>
        </button>
        <button
          type="button"
          onClick={() => setShowHouseCostModal(true)}
          className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 lg:col-span-1 text-left w-full hover:border-amber-300 hover:shadow-md transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-amber-400"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Coût Maison</p>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-amber-600 transition-colors" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {remainingInvestment > 0 ? remainingInvestment.toLocaleString() : 0}{" "}
            €
          </p>
        </button>
      </div>

      {/* Comparatif à date section */}
      <div className="bg-white rounded-lg shadow-sm border border-blue-100 p-6">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-6 border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600" />
              Comparateur d'avancement à date (du 1er Janvier au{" "}
              {formattedToday})
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Comparez vos performances cumulées de chaque année sur la même
              période pour savoir si vous êtes en avance ou en retard.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-gray-600">
              Année de référence :
            </span>
            <select
              value={comparisonRefYear}
              onChange={(e) => setComparisonRefYear(e.target.value)}
              className="border border-gray-300 rounded-md shadow-sm py-1 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold bg-white"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Année {y}
                </option>
              ))}
            </select>
            <div className="bg-blue-50 px-3 py-1.5 rounded-md text-xs font-semibold text-blue-700 flex items-center gap-1.5 border border-blue-100">
              <Info className="w-4 h-4 shrink-0" />
              Proratisation linéaire des charges fixes & impôts au jour près
            </div>
          </div>
        </div>

        <div className="w-full">
          {/* Table comparison */}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 font-semibold">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-2 text-left text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Année
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Nuits cumulées
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Taux Occ.
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Brut à date
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Net à date
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-center text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                  >
                    Écart vs {comparisonRefYear}
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {comparisonData.map((d) => {
                  const isRef = d.year === comparisonRefYear;
                  const refNet = referenceYearComparison?.net || 0;
                  const diff = refNet - d.net;
                  const pct = d.net !== 0 ? (diff / Math.abs(d.net)) * 100 : 0;
                  const isAhead = diff >= 0;

                  return (
                    <tr
                      key={d.year}
                      className={`${isRef ? "bg-blue-50/50 font-semibold" : "hover:bg-gray-50/50"}`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-900">
                        {d.year}{" "}
                        {isRef && (
                          <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-blue-100 text-blue-800 rounded-full font-bold">
                            Référence
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-700 text-right">
                        {d.nights} nuits
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-700 text-right">
                        {d.occupancyRate}%
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-sm text-gray-700 text-right">
                        {d.gross.toLocaleString()} €
                      </td>
                      <td
                        className={`px-4 py-2.5 whitespace-nowrap text-sm text-right font-bold ${isRef ? "text-blue-700" : "text-gray-900"}`}
                      >
                        {d.net.toLocaleString()} €
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-xs text-center">
                        {isRef ? (
                          <span className="text-gray-400 font-normal italic">
                            -
                          </span>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded font-bold ${
                                isAhead
                                  ? "bg-green-100 text-green-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {isAhead
                                ? `+${diff.toLocaleString()} €`
                                : `${diff.toLocaleString()} €`}
                            </span>
                            <span
                              className={`text-[10px] font-bold ${isAhead ? "text-green-600" : "text-red-600"}`}
                            >
                              {isAhead ? "En avance de +" : "En retard de "}
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Visual progress bar comparison chart */}
        <div className="mt-6 pt-5 border-t border-gray-100">
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Visualisation graphique : Revenu Net cumulé au {formattedToday} par
            année
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...comparisonData].reverse()}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}€`}
                />
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(Number(value))} €`, "Net cumulé à date"]}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar dataKey="net" radius={[4, 4, 0, 0]} maxBarSize={50}>
                  {[...comparisonData].reverse().map((entry, index) => {
                    const isRef = entry.year === comparisonRefYear;
                    return (
                      <Cell
                        key={`cell-${index}`}
                        fill={isRef ? "#2563eb" : "#10b981"}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Dynamic Selected Year Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 lg:col-span-2">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Évolution mensuelle ({selectedYear}) <span className="text-sm font-normal text-gray-500 ml-2">{yearStatusLabel}</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlyData}
                margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorGross" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorNet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.2} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}€`}
                />
                <RechartsTooltip
                  formatter={(value, name) => [
                    `${Math.round(Number(value))} €`,
                    name === "gross" ? "Brut" : "Net",
                  ]}
                />
                <Legend iconType="circle" />
                <Area
                  type="monotone"
                  dataKey="gross"
                  name="Revenu Brut"
                  stroke="#3b82f6"
                  fillOpacity={1}
                  fill="url(#colorGross)"
                />
                <Area
                  type="monotone"
                  dataKey="net"
                  name="Revenu Net"
                  stroke="#10b981"
                  fillOpacity={1}
                  fill="url(#colorNet)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Plateformes ({selectedYear}) <span className="text-sm font-normal text-gray-500 ml-2">{yearStatusLabel}</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={platformData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) =>
                    `${name} ${(percent * 100).toFixed(0)}%`
                  }
                >
                  {platformData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(Number(value))} €`, "Brut"]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 lg:col-span-3">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Structure des revenus et charges ({selectedYear}) <span className="text-sm font-normal text-gray-500 ml-2">{yearStatusLabel}</span>
          </h3>
          <div className="h-40 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  {
                    name: selectedYear,
                    ...yearData.breakdown,
                    net: yearData.net,
                  },
                ]}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" hide />
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(value as number)} €`]}
                />
                <Legend />
                <Bar
                  dataKey="net"
                  name="Revenu Net"
                  stackId="a"
                  fill="#10b981"
                  radius={[4, 0, 0, 4]}
                />
                <Bar
                  dataKey="fixedCharges"
                  name="Charges fixes"
                  stackId="a"
                  fill="#3b82f6"
                />
                <Bar
                  dataKey="variableCharges"
                  name="Charges variables"
                  stackId="a"
                  fill="#f59e0b"
                />
                <Bar
                  dataKey="estimatedTaxes"
                  name="Impôts"
                  stackId="a"
                  fill="#ef4444"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Revenu Net par Année <span className="text-sm font-normal text-gray-500 ml-2">(Réalisé & Projections)</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={yearlyChartData}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}€`}
                />
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(Number(value))} €`, "Net"]}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar
                  dataKey="net"
                  fill="#16a34a"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={60}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Comparatif Mensuel (Net) <span className="text-sm font-normal text-gray-500 ml-2">(Réalisé & Projections)</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyComparisonData}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}€`}
                />
                <RechartsTooltip
                  formatter={(value, name) => {
                    const nameStr = String(name);
                    if (nameStr.endsWith('_projected')) {
                      return [`${Math.round(Number(value))} €`, `Année ${nameStr.replace('_projected', ' (Projeté)')}`];
                    }
                    return [`${Math.round(Number(value))} €`, `Année ${nameStr}`];
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                {years.map((y, i) => (
                  <React.Fragment key={y}>
                    <Line
                      type="monotone"
                      dataKey={y}
                      stroke={chartColors[i % chartColors.length]}
                      strokeWidth={y === selectedYear ? 3 : 1.5}
                      dot={{ r: y === selectedYear ? 4 : 2 }}
                      activeDot={{ r: 6 }}
                    />
                    {y === currentYearStr && (
                      <Line
                        type="monotone"
                        dataKey={`${y}_projected`}
                        stroke={chartColors[i % chartColors.length]}
                        strokeWidth={y === selectedYear ? 3 : 1.5}
                        strokeDasharray="5 5"
                        dot={{ r: y === selectedYear ? 4 : 2 }}
                        activeDot={{ r: 6 }}
                        legendType="none"
                      />
                    )}
                  </React.Fragment>
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Taux d'occupation par Année <span className="text-sm font-normal text-gray-500 ml-2">(à date pour l'année en cours)</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={yearlyChartData}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}%`}
                />
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(Number(value))} %`, "Taux d'occupation"]}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar
                  dataKey="occupancyRate"
                  fill="#3b82f6"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={60}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Prix Moyen Net par Nuit <span className="text-sm font-normal text-gray-500 ml-2">(Réalisé & Projections)</span>
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={yearlyChartData}
                margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" axisLine={false} tickLine={false} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${Math.round(Number(value))}€`}
                />
                <RechartsTooltip
                  formatter={(value) => [`${Math.round(Number(value))} €`, "Prix moyen net"]}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar
                  dataKey="netPerNight"
                  fill="#8b5cf6"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={60}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Synthesis Table (Mimicking Excel format) */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg font-medium text-gray-900">
              Bilan détaillé {selectedYear}
            </h3>
          </div>
          <table className="min-w-full divide-y divide-gray-200">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className={`px-4 py-3 text-left text-sm font-semibold text-gray-900 ${selectedYear === currentYearStr ? 'w-1/4' : 'w-1/3'}`}>
                  Indicateur
                </th>
                <th className={`px-4 py-3 text-center text-sm font-semibold text-gray-900 ${selectedYear === currentYearStr ? 'w-1/4' : 'w-1/3'}`}>
                  Saisies (Total)
                </th>
                <th className={`px-4 py-3 text-center text-sm font-semibold text-gray-900 ${selectedYear === currentYearStr ? 'w-1/4' : 'w-1/3'}`}>
                  À date
                </th>
                {selectedYear === currentYearStr && (
                  <th className="px-4 py-3 text-center text-sm font-semibold text-blue-700 w-1/4">
                    Projection Stat.
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900 bg-gray-50">
                  Taux d'occupation
                </td>
                <td className="px-4 py-3 text-sm text-center text-gray-900">
                  {yearData.occupancyRate.toFixed(1)} %
                </td>
                <td className="px-4 py-3 text-sm text-center text-gray-900 bg-gray-50/50">
                  {yearDataToDate.occupancyRate.toFixed(1)} %
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm font-bold text-center text-blue-700 bg-blue-50/50">
                    {projectedYearData.occupancyRate.toFixed(1)} %
                  </td>
                )}
              </tr>
              {/* Platform breakdown */}
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  <div className="flex flex-col gap-1">
                    <span className="font-semibold mb-1 border-b border-gray-200 pb-1">
                      Plateformes
                    </span>
                    <span className="text-gray-500 text-xs">Nb nuits</span>
                    <span className="text-gray-500 text-xs">Revenus brut</span>
                  </div>
                </td>
                <td className="px-2 py-3 text-xs text-gray-500 text-center">
                  <div className="flex flex-col gap-1">
                    <div className="flex gap-1 font-medium border-b border-gray-200 pb-1 text-gray-700 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div
                          key={p}
                          className="flex-1 text-center"
                          style={{ color: state.settings.platformColors?.[p] }}
                        >
                          {p.substring(0, 3)}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div key={p} className="flex-1 text-center text-gray-900">
                          {yearData.platformStats[p]?.nights || 0}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div key={p} className="flex-1 text-center text-gray-900">
                          {Math.round(yearData.platformStats[p]?.gross || 0)}
                        </div>
                      ))}
                    </div>
                  </div>
                </td>
                <td className="px-2 py-3 text-xs text-gray-500 text-center bg-gray-50/50">
                  <div className="flex flex-col gap-1">
                    <div className="flex gap-1 font-medium border-b border-gray-200 pb-1 text-gray-700 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div
                          key={p}
                          className="flex-1 text-center"
                          style={{ color: state.settings.platformColors?.[p] }}
                        >
                          {p.substring(0, 3)}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div key={p} className="flex-1 text-center text-gray-900">
                          {yearDataToDate.platformStats[p]?.nights || 0}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1 justify-center">
                      {state.settings.platforms.map((p) => (
                        <div key={p} className="flex-1 text-center text-gray-900">
                          {Math.round(
                            yearDataToDate.platformStats[p]?.gross || 0,
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-2 py-3 text-xs text-blue-700 text-center bg-blue-50/50">
                    <div className="flex flex-col gap-1">
                      <div className="flex gap-1 font-medium border-b border-blue-200 pb-1 justify-center">
                        {state.settings.platforms.map((p) => (
                          <div
                            key={p}
                            className="flex-1 text-center"
                            style={{ color: state.settings.platformColors?.[p] }}
                          >
                            {p.substring(0, 3)}
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-1 justify-center font-bold">
                        {state.settings.platforms.map((p) => (
                          <div key={p} className="flex-1 text-center">
                            {projectedYearData.platformStats[p]?.nights || 0}
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-1 justify-center font-bold">
                        {state.settings.platforms.map((p) => (
                          <div key={p} className="flex-1 text-center">
                            {Math.round(projectedYearData.platformStats[p]?.gross || 0)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </td>
                )}
              </tr>
              {/* Core Metrics */}
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900 bg-gray-50">
                  Total Nuitées
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center">
                  {yearData.nights}
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center bg-gray-50/50">
                  {yearDataToDate.nights}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm font-bold text-blue-700 text-center bg-blue-50/50">
                    {projectedYearData.nights}
                  </td>
                )}
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  Revenu fiscal
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center">
                  {Math.round(yearData.fiscalGross)}
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center bg-gray-50/50">
                  {Math.round(yearDataToDate.fiscalGross)}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm font-bold text-blue-700 text-center bg-blue-50/50">
                    {Math.round(projectedYearData.fiscalGross)}
                  </td>
                )}
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900 bg-gray-50">
                  Revenus brut
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center">
                  {Math.round(yearData.gross)}
                </td>
                <td className="px-4 py-3 text-sm font-bold text-gray-900 text-center bg-gray-50/50">
                  {Math.round(yearDataToDate.gross)}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm font-bold text-blue-700 text-center bg-blue-50/50">
                    {Math.round(projectedYearData.gross)}
                  </td>
                )}
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  Revenus net
                </td>
                <td className="px-4 py-3 text-sm font-bold text-green-700 text-center">
                  {Math.round(yearData.net)}
                </td>
                <td className="px-4 py-3 text-sm font-bold text-green-700 text-center bg-gray-50/50">
                  {Math.round(yearDataToDate.net)}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm font-bold text-blue-700 text-center bg-blue-50/50">
                    {Math.round(projectedYearData.net)}
                  </td>
                )}
              </tr>
              {/* Monthly averages */}
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900 bg-gray-50">
                  Brut mensuel
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center">
                  {Math.round(yearData.gross / 12)}
                </td>
                <td className="px-4 py-3 text-sm text-gray-400 text-center bg-gray-50/50">
                  -
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm text-blue-700 font-medium text-center bg-blue-50/50">
                    {Math.round(projectedYearData.gross / 12)}
                  </td>
                )}
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  Net mensuel
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center">
                  {Math.round(yearData.net / 12)}
                </td>
                <td className="px-4 py-3 text-sm text-gray-400 text-center bg-gray-50/50">
                  -
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm text-blue-700 font-medium text-center bg-blue-50/50">
                    {Math.round(projectedYearData.net / 12)}
                  </td>
                )}
              </tr>
              {/* Per night averages */}
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900 bg-gray-50">
                  Brut par nuit
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center">
                  {yearData.nights > 0
                    ? Math.round(yearData.gross / yearData.nights)
                    : 0}
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center bg-gray-50/50">
                  {yearDataToDate.nights > 0
                    ? Math.round(yearDataToDate.gross / yearDataToDate.nights)
                    : 0}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm text-blue-700 font-medium text-center bg-blue-50/50">
                    {projectedYearData.nights > 0
                      ? Math.round(projectedYearData.gross / projectedYearData.nights)
                      : 0}
                  </td>
                )}
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                  Net par nuit
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center">
                  {yearData.nights > 0
                    ? Math.round(yearData.net / yearData.nights)
                    : 0}
                </td>
                <td className="px-4 py-3 text-sm text-gray-900 text-center bg-gray-50/50">
                  {yearDataToDate.nights > 0
                    ? Math.round(yearDataToDate.net / yearDataToDate.nights)
                    : 0}
                </td>
                {selectedYear === currentYearStr && (
                  <td className="px-4 py-3 text-sm text-blue-700 font-medium text-center bg-blue-50/50">
                    {projectedYearData.nights > 0
                      ? Math.round(projectedYearData.net / projectedYearData.nights)
                      : 0}
                  </td>
                )}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Monthly Breakdown Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden h-fit">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg font-medium text-gray-900">
              Revenus mensuels ({selectedYear}) <span className="text-sm font-normal text-gray-500 ml-2">{yearStatusLabel}</span>
            </h3>
          </div>
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4"
                >
                  Mois
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4"
                >
                  Brut
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4"
                  title="Somme payée par le client (hors plateformes exclues du calcul fiscal)"
                >
                  Montant Client
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4"
                >
                  Net
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {monthlyData.map((m) => (
                <tr key={m.name} className="hover:bg-gray-50">
                  <td className="px-6 py-3 text-sm font-medium text-gray-900 flex items-center">
                    {m.name}
                    {m.status === 'projeté' && (
                      <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                        Projeté
                      </span>
                    )}
                    {m.status === 'à date' && (
                      <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                        À date
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-sm font-bold text-gray-700 text-right">
                    {Math.round(m.gross)} €
                  </td>
                  <td className="px-6 py-3 text-sm font-bold text-gray-700 text-right">
                    {Math.round(m.fiscalGross)} €
                  </td>
                  <td className="px-6 py-3 text-sm font-bold text-gray-700 text-right">
                    {Math.round(m.net)} €
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-100 border-t-2 border-gray-200">
                <td className="px-6 py-4 text-sm font-bold text-gray-900">
                  {selectedYear === currentYearStr ? 'Total (Saisies)' : 'Total'}
                </td>
                <td className="px-6 py-4 text-sm font-bold text-gray-900 text-right">
                  {Math.round(yearData.gross)} €
                </td>
                <td className="px-6 py-4 text-sm font-bold text-gray-900 text-right">
                  {Math.round(yearData.fiscalGross)} €
                </td>
                <td className="px-6 py-4 text-sm font-bold text-gray-900 text-right">
                  {Math.round(yearData.net)} €
                </td>
              </tr>
              {selectedYear === currentYearStr && (
                <tr className="bg-blue-50">
                  <td className="px-6 py-4 text-sm font-bold text-blue-800">
                    Total (Projeté)
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-blue-800 text-right">
                    {Math.round(projectedYearData.gross)} €
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-blue-800 text-right">
                    {Math.round(projectedYearData.fiscalGross)} €
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-blue-800 text-right">
                    {Math.round(projectedYearData.net)} €
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showHouseCostModal && (
        <HouseCostModal
          onClose={() => setShowHouseCostModal(false)}
          houseCosts={state.settings.houseCosts || []}
          yearlyData={yearlyChartData}
          totalInvestment={totalInvestment}
          totalNetAllYears={totalNetAllYears}
          remainingInvestment={remainingInvestment}
          currentYearStr={currentYearStr}
        />
      )}

      {activeKpiModal && (
        <KpiDetailModal
          type={activeKpiModal}
          onClose={() => setActiveKpiModal(null)}
          selectedYear={selectedYear}
          currentYearStr={currentYearStr}
          isPastYear={isPastYear}
          months={months}
          platforms={state.settings.platforms}
          platformColors={state.settings.platformColors}
          platformExcludeFiscal={state.settings.platformExcludeFiscal}
          yearData={yearData}
          yearDataToDate={yearDataToDate}
          projectedYearData={projectedYearData}
          yearlyChartData={yearlyChartData}
          totalNetAllYears={totalNetAllYears}
        />
      )}
    </div>
  );
}
