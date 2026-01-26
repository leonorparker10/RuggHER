// src/utils/cycleHelpers.ts
/**
 * Cycle Helpers - Shared menstrual cycle phase calculation utilities.
 *
 * Functions:
 * - calculateCyclePhase(): Determine current cycle phase and day
 * - calculateActualPeriodLength(): Calculate period length from logged days
 * - getPhaseColor(): Get theme colour for cycle phase
 *
 * Scientific Basis:
 * Ovulation occurs approximately 14 days before the next period starts, regardless
 * of total cycle length. This is the luteal phase constant used in calculations.
 *
 * Phase Definitions:
 * - Menstrual: Days 1 to period_length (bleeding phase)
 * - Follicular: After menstruation until ovulation (follicle development)
 * - Ovulation: 3-day window centred on ovulation day (ovulation day ±1)
 * - Luteal: After ovulation until next period (corpus luteum phase)
 *
 * Used by: CycleScreen, HomeScreen, InjuryScreen, WorkoutScreen
 */

/**
 * Calculate current cycle phase and day in cycle.
 *
 * Algorithm:
 * 1. Find most recent period start (first day without preceding logged day)
 * 2. Calculate days since that period started
 * 3. Determine current day in cycle (wraps at cycle_length)
 * 4. Apply phase rules based on scientific ovulation timing
 *
 * Ovulation Timing:
 * - Occurs 14 days before next period (luteal phase constant)
 * - 3-day ovulation window: ovulation_day - 1 to ovulation_day + 1
 *
 * @param loggedDays - Array of logged period days with date field
 * @param settings - Cycle settings with cycle_length and period_length
 * @returns Object with phase name and day in cycle, or null if insufficient data
 */
export const calculateCyclePhase = (
    loggedDays: any[],
    settings: any
): { phase: string; dayInCycle: number } | null => {
    if (!loggedDays || loggedDays.length === 0 || !settings) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Sort logged days by date (most recent first)
    const sortedDays = [...loggedDays].sort((a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    // Find the most recent period start (first day in a sequence without preceding day)
    let lastPeriodStart: Date | null = null;

    for (let i = 0; i < sortedDays.length; i++) {
        const currentDate = new Date(sortedDays[i].date);
        const dayBefore = new Date(currentDate);
        dayBefore.setDate(dayBefore.getDate() - 1);

        // Check if day before is also logged
        const hasDayBefore = sortedDays.some(d => {
            const dDate = new Date(d.date);
            return dDate.getTime() === dayBefore.getTime();
        });

        // If no day before, this is the period start
        if (!hasDayBefore) {
            lastPeriodStart = currentDate;
            break;
        }
    }

    if (!lastPeriodStart) return null;

    // Calculate days since last period started
    const daysSinceStart = Math.floor((today.getTime() - lastPeriodStart.getTime()) / (1000 * 60 * 60 * 24));
    const dayInCycle = (daysSinceStart % settings.cycle_length) + 1;

    // SCIENTIFIC FORMULA: Ovulation occurs ~14 days before next period
    // This is the luteal phase constant - relatively consistent across cycle lengths
    const ovulationDay = settings.cycle_length - 14;
    const ovulationStart = ovulationDay - 1;  // Day before ovulation
    const ovulationEnd = ovulationDay + 1;    // Day after ovulation (3-day window)

    // Determine phase based on cycle day
    let phase = 'Follicular';

    if (dayInCycle <= settings.period_length) {
        phase = 'Menstrual';
    } else if (dayInCycle >= ovulationStart && dayInCycle <= ovulationEnd) {
        phase = 'Ovulation';
    } else if (dayInCycle > ovulationEnd) {
        phase = 'Luteal';
    } else {
        phase = 'Follicular';
    }

    return { phase, dayInCycle };
};

/**
 * Calculate actual period length from most recent logged period.
 * Counts consecutive logged days starting from most recent period.
 *
 * Used to determine actual bleeding duration vs user's estimated period_length setting.
 * Important for accurate phase calculations and injury risk assessment.
 *
 * @param loggedDays - Array of date strings in YYYY-MM-DD format
 * @param defaultPeriodLength - Fallback length if no consecutive days found
 * @returns Number of consecutive days in most recent period
 */
export const calculateActualPeriodLength = (
    loggedDays: string[],
    defaultPeriodLength: number
): number => {
    if (loggedDays.length === 0) return defaultPeriodLength;

    // Convert strings to Date objects and sort (most recent first)
    const sortedDays = loggedDays
        .map(d => {
            const [year, month, day] = d.split('-').map(Number);
            return new Date(year, month - 1, day);
        })
        .sort((a, b) => b.getTime() - a.getTime());

    // Count consecutive days from most recent
    let count = 1;
    for (let i = 0; i < sortedDays.length - 1; i++) {
        const currentDay = sortedDays[i];
        const nextDay = sortedDays[i + 1];
        const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));

        // If gap > 1 day, period ended
        if (daysBetween > 1) {
            break;
        }
        count++;
    }

    return count;
};

/**
 * Get theme colour for cycle phase.
 * Maps phase names to their corresponding theme colours.
 *
 * @param phase - Phase name ('Menstrual', 'Follicular', 'Ovulation', 'Luteal')
 * @param colors - Theme colours object
 * @returns Colour string for the phase (hex or named colour)
 */
export const getPhaseColor = (phase: string, colors: any) => {
    switch (phase) {
        case 'Menstrual': return colors.menstrual;
        case 'Follicular': return colors.follicular;
        case 'Ovulation': return colors.ovulation;
        case 'Luteal': return colors.luteal;
        default: return colors.sageGreen; // Fallback colour
    }
};