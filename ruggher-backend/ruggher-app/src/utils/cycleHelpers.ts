/**
 * Cycle Helpers - Single source of truth for menstrual cycle phase calculations.
 *
 * Used by: CycleScreen, HomeScreen, InjuryScreen, WorkoutScreen
 *
 * Scientific Basis:
 * Ovulation occurs approximately 14 days before the next period starts (luteal phase constant).
 * This holds regardless of total cycle length.
 *
 * Phase Definitions:
 * - Menstrual: Days 1 to period_length (bleeding phase)
 * - Follicular: After menstruation until ovulation window (follicle development)
 * - Ovulation: 3-day window centred on ovulation day (ovulation day ±1)
 * - Luteal: After ovulation until next period (corpus luteum phase)
 */

import { colors } from '../theme/colors';

/**
 * Find the start date of the most recent period from logged days.
 *
 * Walks backwards through sorted logged days to find the first day
 * in the most recent consecutive sequence (gap > 2 days = new period).
 *
 * @param loggedDays - Array of date strings in 'YYYY-MM-DD' or 'YYYY-M-D' format
 * @returns Date object of period start, or null if no logged days
 */
export const findLastPeriodStart = (loggedDays: string[]): Date | null => {
    if (!loggedDays || loggedDays.length === 0) return null;

    const sortedDates = loggedDays
        .map(d => {
            const parts = d.split('-').map(Number);
            return new Date(parts[0], parts[1] - 1, parts[2]);
        })
        .sort((a, b) => b.getTime() - a.getTime());

    let periodStart = sortedDates[0];

    for (let i = 0; i < sortedDates.length - 1; i++) {
        const daysBetween = Math.floor(
            (sortedDates[i].getTime() - sortedDates[i + 1].getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysBetween > 2) {
            periodStart = sortedDates[i];
            break;
        }
        periodStart = sortedDates[i + 1];
    }

    return periodStart;
};

/**
 * Calculate actual period length from most recent logged period.
 * Counts consecutive logged days starting from most recent period.
 *
 * @param loggedDays - Array of date strings
 * @param defaultPeriodLength - Fallback length if no consecutive days found
 * @returns Number of consecutive days in most recent period
 */
export const calculateActualPeriodLength = (
    loggedDays: string[],
    defaultPeriodLength: number
): number => {
    if (!loggedDays || loggedDays.length === 0) return defaultPeriodLength;

    const sortedDates = loggedDays
        .map(d => {
            const parts = d.split('-').map(Number);
            return new Date(parts[0], parts[1] - 1, parts[2]);
        })
        .sort((a, b) => b.getTime() - a.getTime());

    let count = 1;
    for (let i = 0; i < sortedDates.length - 1; i++) {
        const daysBetween = Math.floor(
            (sortedDates[i].getTime() - sortedDates[i + 1].getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysBetween > 2) break;
        if (daysBetween === 1) count++;
    }

    return count;
};

/**
 * Determine cycle phase for a given day number in the cycle.
 *
 * Uses actual logged period length for menstrual phase accuracy,
 * and scientific ovulation timing (14 days before next period).
 *
 * @param dayInCycle - Current day in cycle (1-based)
 * @param cycleLength - Total cycle length from settings
 * @param periodLength - Actual period length (from logged days, not settings)
 * @returns Phase name string
 */
export const getPhaseForDay = (
    dayInCycle: number,
    cycleLength: number,
    periodLength: number
): string => {
    const ovulationDay = cycleLength - 14;
    const ovulationStart = ovulationDay - 1;
    const ovulationEnd = ovulationDay + 1;

    if (dayInCycle >= 1 && dayInCycle <= periodLength) return 'Menstrual';
    if (dayInCycle >= ovulationStart && dayInCycle <= ovulationEnd) return 'Ovulation';
    if (dayInCycle > ovulationEnd) return 'Luteal';
    return 'Follicular';
};

/**
 * Calculate current cycle phase and day from logged period data.
 *
 * This is the main entry point used by HomeScreen and InjuryScreen.
 *
 * @param loggedDays - Array of logged period day objects with .date field
 * @param settings - Cycle settings with cycle_length and period_length
 * @returns Object with phase name and dayInCycle, or null if no data
 */
export const calculateCyclePhase = (
    loggedDays: any[],
    settings: any
): { phase: string; dayInCycle: number } | null => {
    if (!loggedDays || loggedDays.length === 0 || !settings) return null;

    // Normalise logged days to string array
    const dayStrings: string[] = loggedDays.map((d: any) =>
        typeof d === 'string' ? d : d.date
    );

    const lastPeriodStart = findLastPeriodStart(dayStrings);
    if (!lastPeriodStart) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysSinceStart = Math.floor(
        (today.getTime() - lastPeriodStart.getTime()) / (1000 * 60 * 60 * 24)
    );
    const dayInCycle = (daysSinceStart % settings.cycle_length) + 1;

    // Use actual logged period length for accuracy
    const actualPeriod = calculateActualPeriodLength(dayStrings, settings.period_length);
    const phase = getPhaseForDay(dayInCycle, settings.cycle_length, actualPeriod);

    return { phase, dayInCycle };
};

/**
 * Calculate cycle phases for a range of dates.
 *
 * Used by WorkoutScreen to colour-code each day of the week.
 * Returns a map of date strings to phase info.
 *
 * @param loggedDays - Array of logged period day objects with .date field
 * @param settings - Cycle settings with cycle_length and period_length
 * @returns Object mapping 'YYYY-MM-DD' strings to { phase, phaseColor }
 */
export const calculateCyclePhasesForRange = (
    loggedDays: any[],
    settings: any
): Record<string, { phase: string; phaseColor: string }> => {
    const phases: Record<string, { phase: string; phaseColor: string }> = {};

    if (!loggedDays || loggedDays.length === 0 || !settings) return phases;

    const dayStrings: string[] = loggedDays.map((d: any) =>
        typeof d === 'string' ? d : d.date
    );

    const lastPeriodStart = findLastPeriodStart(dayStrings);
    if (!lastPeriodStart) return phases;

    const cycleLength = settings.cycle_length;
    const actualPeriod = calculateActualPeriodLength(dayStrings, settings.period_length);

    // Generate phases for ±60 days from period start
    for (let i = -30; i < 60; i++) {
        const date = new Date(lastPeriodStart);
        date.setDate(date.getDate() + i);
        const dateStr = date.toISOString().split('T')[0];

        const dayInCycle = ((i % cycleLength) + cycleLength) % cycleLength + 1;
        const phase = getPhaseForDay(dayInCycle, cycleLength, actualPeriod);

        phases[dateStr] = { phase, phaseColor: getPhaseColor(phase) };
    }

    return phases;
};

/**
 * Get phase-specific information for display.
 *
 * Returns energy level, expectations, and training recommendations
 * tailored to each menstrual cycle phase.
 *
 * @param phase - Phase name
 * @returns Object with energy, expectations array, and recommendations array
 */
export const getPhaseInfo = (phase: string): {
    energy: string;
    expectations: string[];
    recommendations: string[];
} => {
    switch (phase) {
        case 'Menstrual':
            return {
                energy: 'Lower Energy',
                expectations: [
                    'Reduced energy and stamina',
                    'Possible cramps and discomfort',
                    'Lower motivation levels',
                    'Increased need for rest',
                ],
                recommendations: [
                    'Light activity: yoga, walking, stretching',
                    'Reduce training intensity',
                    'Focus on recovery and mobility',
                    'Listen to your body and rest when needed',
                ],
            };
        case 'Follicular':
            return {
                energy: 'Rising Energy',
                expectations: [
                    'Increasing energy and stamina',
                    'Improved mood and motivation',
                    'Better strength capacity',
                    'Enhanced recovery between sessions',
                ],
                recommendations: [
                    'Gradually increase training intensity',
                    'Good time for skill work and technique',
                    'Build towards higher volume',
                    'Introduce new exercises or drills',
                ],
            };
        case 'Ovulation':
            return {
                energy: 'Peak Energy',
                expectations: [
                    'Peak energy and performance',
                    'Highest strength and power output',
                    'Best coordination and reaction time',
                    'Note: slightly higher injury risk due to hormones',
                ],
                recommendations: [
                    'Push for personal records',
                    'High-intensity training and matches',
                    'Focus on power and speed work',
                    'Warm up thoroughly — ligament laxity increases',
                ],
            };
        case 'Luteal':
            return {
                energy: 'Decreasing Energy',
                expectations: [
                    'Gradually decreasing energy',
                    'Possible PMS symptoms',
                    'Higher perceived effort during exercise',
                    'May feel warmer during training',
                ],
                recommendations: [
                    'Moderate intensity training',
                    'Focus on endurance over power',
                    'Prioritise sleep and nutrition',
                    'Reduce volume in final days before period',
                ],
            };
        default:
            return {
                energy: 'Unknown',
                expectations: ['Log your period to see phase-specific information'],
                recommendations: ['Track your cycle to get personalised recommendations'],
            };
    }
};

/**
 * Get theme colour for cycle phase.
 *
 * @param phase - Phase name
 * @returns Colour string from theme
 */
export const getPhaseColor = (phase: string): string => {
    switch (phase) {
        case 'Menstrual': return colors.menstrual;
        case 'Follicular': return colors.follicular;
        case 'Ovulation': return colors.ovulation;
        case 'Luteal': return colors.luteal;
        default: return colors.sageGreen;
    }
};
