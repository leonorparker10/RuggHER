// src/screens/HomeScreen.tsx
/**
 * Home Screen - Dashboard with personalised overview and key metrics.
 *
 * Features:
 * - Injury risk assessment based on cycle phase, injury history, training load
 * - Next rugby event or last workout display
 * - Weekly workout count and cycle phase metrics
 * - Placeholder metrics for Apple Health integration (recovery, sleep)
 * - Auto-refresh data when screen gains focus
 *
 * Data Sources:
 * - User profile (name for greeting)
 * - Cycle settings and logged period days
 * - Injury records (current and recently recovered)
 * - Workout history (last 14 days for calculations)
 * - Upcoming rugby events
 *
 * Main tab in bottom navigation.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors } from '../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { authService, cycleService, injuryService, workoutService, aiService } from '../services/api';
import { calculateCyclePhase, getPhaseColor } from '../utils/cycleHelpers';
import { Platform } from 'react-native';
const healthService = Platform.OS === 'ios'
    ? require('../services/healthService')
    : { initializeHealthKit: async () => false, getTodaysSummary: async () => ({}), isHealthAvailable: () => false };

const { initializeHealthKit, getTodaysSummary, isHealthAvailable } = healthService;

/**
 * Calculate injury risk based on three factors: injury history, hormonal phase, training load.
 *
 * Returns overall risk percentage (0-100) and risk level (LOW/MODERATE/HIGH).
 * Same logic as InjuryScreen for consistency across app.
 *
 * @param injuries - All user injuries (current and recovered)
 * @param cyclePhase - Current menstrual cycle phase
 * @param recentWorkouts - Workouts from last 14 days
 */
const calculateInjuryRisk = (injuries: any[], cyclePhase: string | null, recentWorkouts: any[]) => {
    // Factor 1: Injury History (0-80%)
    const currentInjuries = injuries.filter(i => i.status === 'current');
    const recentRecovered = injuries.filter(i => {
        if (!i.date_recovered) return false;
        const recoveredDate = new Date(i.date_recovered);
        const daysSince = Math.floor((Date.now() - recoveredDate.getTime()) / (1000 * 60 * 60 * 24));
        return daysSince < 90;  // Recovered within last 90 days
    });
    const injuryRisk = Math.min((currentInjuries.length * 25) + (recentRecovered.length * 10), 80);

    // Factor 2: Hormonal Risk by Cycle Phase
    let hormonalRisk = 0;
    if (cyclePhase === 'Menstrual') hormonalRisk = 45;      // Highest risk
    else if (cyclePhase === 'Follicular') hormonalRisk = 18; // Lowest risk
    else if (cyclePhase === 'Ovulation') hormonalRisk = 35;
    else if (cyclePhase === 'Luteal') hormonalRisk = 38;

    // Factor 3: Training Load (comparing last 7 days vs previous 7 days)
    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const fourteenDaysAgo = new Date(today);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const lastWeekWorkouts = recentWorkouts.filter(w => {
        const workoutDate = new Date(w.date);
        return workoutDate >= sevenDaysAgo && workoutDate <= today;
    });

    const previousWeekWorkouts = recentWorkouts.filter(w => {
        const workoutDate = new Date(w.date);
        return workoutDate >= fourteenDaysAgo && workoutDate < sevenDaysAgo;
    });

    // Calculate training volume (runs: distance in km, gym: exercises × 3)
    const calculateVolume = (workouts: any[]) => {
        return workouts.reduce((total, w) => {
            if (w.type === 'run') return total + (w.distance || 0);
            if (w.type === 'gym') return total + (w.exercises?.length || 0) * 3;
            return total;
        }, 0);
    };

    const lastWeekVolume = calculateVolume(lastWeekWorkouts);
    const previousWeekVolume = calculateVolume(previousWeekWorkouts);

    // Risk based on training load increase percentage
    let trainingLoadRisk = 0;
    if (previousWeekVolume > 0) {
        const increasePercent = ((lastWeekVolume - previousWeekVolume) / previousWeekVolume) * 100;
        if (increasePercent < 0 || increasePercent <= 10) trainingLoadRisk = 15;  // Safe increase
        else if (increasePercent <= 30) trainingLoadRisk = 35;                    // Moderate increase
        else trainingLoadRisk = 65;                                                // High increase
    } else if (lastWeekVolume > 0) {
        trainingLoadRisk = 20;  // Starting from zero
    }

    // Calculate overall risk (average of active factors)
    const factors = [injuryRisk, hormonalRisk, trainingLoadRisk].filter(r => r > 0);
    const overallRisk = factors.length > 0
        ? Math.round(factors.reduce((sum, r) => sum + r, 0) / factors.length)
        : 0;

    // Determine risk level
    let riskLevel = 'LOW';
    if (overallRisk > 60) riskLevel = 'HIGH';
    else if (overallRisk > 30) riskLevel = 'MODERATE';

    return { overallRisk, riskLevel };
};

export default function HomeScreen() {
    const navigation = useNavigation<any>();

    // Data states
    const [loading, setLoading] = useState(true);
    const [initialLoad, setInitialLoad] = useState(true);
    const [userName, setUserName] = useState('');
    const [cycleData, setCycleData] = useState<any>(null);
    const [injuryRiskData, setInjuryRiskData] = useState<any>(null);
    const [workoutStats, setWorkoutStats] = useState<any>(null);
    const [nextEvent, setNextEvent] = useState<any>(null);
    const [aiRecommendation, setAiRecommendation] = useState<any>(null);
    const [loadingAI, setLoadingAI] = useState(false);
    const [healthData, setHealthData] = useState<any>(null);
    const [healthConnected, setHealthConnected] = useState(false);

    /**
     * Reload dashboard data when screen gains focus.
     * Ensures data is fresh when navigating back from other screens.
     */
    useFocusEffect(
        React.useCallback(() => {
            loadDashboardData();
        }, [])
    );

    /**
     * Load all dashboard data from multiple API endpoints.
     * Fetches user profile, cycle info, injuries, workouts, and upcoming events.
     */
    const loadDashboardData = async () => {
        try {
            if (initialLoad) setLoading(true);

            // Load user profile for personalised greeting
            const user = await authService.getUser();
            if (user) {
                setUserName(user.first_name);
            }

            // Load cycle data and calculate current phase
            const settings = await cycleService.getSettings();
            const loggedDays = await cycleService.getLoggedDays();
            const cyclePhaseData = calculateCyclePhase(loggedDays, settings);

            const cycleInfo = {
                phase: cyclePhaseData?.phase || 'Not tracked',
                day: cyclePhaseData?.dayInCycle || 0,
                cycleLength: settings.cycle_length,
                hasData: !!cyclePhaseData
            };
            setCycleData(cycleInfo);

            // Load injury records
            const injuries = await injuryService.getInjuries();

            // Load workouts (last 14 days for risk calculation)
            const fourteenDaysAgo = new Date();
            fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
            const today = new Date();

            const workouts = await workoutService.getWorkouts(
                fourteenDaysAgo.toISOString().split('T')[0],
                today.toISOString().split('T')[0]
            );

            // Calculate injury risk assessment
            const riskData = calculateInjuryRisk(injuries, cyclePhaseData?.phase || null, workouts);
            setInjuryRiskData(riskData);

            // Calculate this week's workout statistics
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            const thisWeekWorkouts = workouts.filter(w => new Date(w.date) >= sevenDaysAgo);

            setWorkoutStats({
                count: thisWeekWorkouts.length,
                lastWorkout: workouts.length > 0 ? workouts[workouts.length - 1] : null
            });

            // Load next upcoming rugby event (next 7 days)
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const nextWeek = new Date();
            nextWeek.setDate(nextWeek.getDate() + 7);

            const events = await workoutService.getRugbyEvents(
                tomorrow.toISOString().split('T')[0],
                nextWeek.toISOString().split('T')[0]
            );

            if (events && events.length > 0) {
                setNextEvent(events[0]);
            } else {
                setNextEvent(null);
            }

            // Skip health integration on Android (Android 14 compatibility)
            if (Platform.OS === 'ios') {
                await loadHealthData();
            }

            // Fetch AI recommendation with safety wrapper for Android 14
            try {
                if (Platform.OS === 'ios') {
                    await fetchAIRecommendation();
                }
            } catch (e) {
                console.warn('⚠️ AI fetch failed, skipping:', e);
                setAiRecommendation(null);
            }
        } catch (error) {
            console.error('Error loading dashboard data:', error);
        } finally {
            setLoading(false);
            setInitialLoad(false);
        }
    };

    const fetchAIRecommendation = async () => {
        try {
            setLoadingAI(true);

            let plan = await aiService.getCurrentPlan();

            // Auto-regenerate if needed, sending health data
            if (plan?.needs_regeneration) {
                console.log('Plan needs regeneration:', plan.regeneration_reason);
                try {
                    let healthDataForAI = null;
                    try {
                        const summary = await getTodaysSummary();
                        healthDataForAI = summary;
                    } catch (e) {}
                    await aiService.regeneratePlan(healthDataForAI);
                    // Fetch updated plan after regeneration starts
                    const updatedPlan = await aiService.getCurrentPlan();
                    if (updatedPlan?.plan?.weeks) {
                        plan = updatedPlan;
                    }
                } catch (regenError) {
                    console.log('Auto-regeneration failed, using existing plan');
                }
            }

            if (!plan?.plan?.weeks) return;
            if (!plan.created_at) {
                console.warn('⚠️ Plan missing created_at, skipping');
                return;
            }

            const planCreatedStr = plan.created_at.split('T')[0];
            const todayStr = new Date().toISOString().split('T')[0];

            const planCreatedDate = new Date(planCreatedStr + 'T00:00:00');
            const todayDate = new Date(todayStr + 'T00:00:00');

            const daysSinceStart = Math.round((todayDate.getTime() - planCreatedDate.getTime()) / (1000 * 60 * 60 * 24));
            const planDay = ((daysSinceStart % 28) + 28) % 28 + 1;

            console.log('HomeScreen plan day:', planDay, 'daysSinceStart:', daysSinceStart);

            // Try continuous numbering first (1-28)
            let foundWorkout = null;
            for (const week of plan.plan.weeks) {
                const todayWorkout = week.days?.find((day: any) => day.day_number === planDay);
                if (todayWorkout) {
                    foundWorkout = todayWorkout;
                    break;
                }
            }

            // Fallback: weekly numbering (1-7 per week)
            if (!foundWorkout) {
                const planWeek = Math.floor((planDay - 1) / 7);
                const planDayInWeek = ((planDay - 1) % 7) + 1;
                const targetWeek = plan.plan.weeks?.[planWeek];
                if (targetWeek) {
                    foundWorkout = targetWeek.days?.find((day: any) => day.day_number === planDayInWeek);
                }
            }

            if (foundWorkout) {
                console.log('AI Recommendation data:', foundWorkout);
                setAiRecommendation(foundWorkout);
            }
        } catch (error) {
            console.log('No AI plan found, generating...');
            try {
                await aiService.generatePlan();
                const newPlan = await aiService.getCurrentPlan();
                if (newPlan?.plan?.weeks && newPlan.created_at) {
                    const planCreatedStr = newPlan.created_at.split('T')[0];
                    const todayStr = new Date().toISOString().split('T')[0];
                    const planCreatedDate = new Date(planCreatedStr + 'T00:00:00');
                    const todayDate = new Date(todayStr + 'T00:00:00');
                    const daysSinceStart = Math.round((todayDate.getTime() - planCreatedDate.getTime()) / (1000 * 60 * 60 * 24));
                    const planDay = ((daysSinceStart % 28) + 28) % 28 + 1;
                    for (const week of newPlan.plan.weeks) {
                        const todayWorkout = week.days?.find((day: any) => day.day_number === planDay);
                        if (todayWorkout) { setAiRecommendation(todayWorkout); break; }
                    }
                }
            } catch (genError) {
                console.log('Plan generation failed:', genError);
                setAiRecommendation(null);
            }
        } finally {
            setLoadingAI(false);
        }
    };

    const loadHealthData = async () => {
        try {
            const available = isHealthAvailable();
            if (!available) return;

            const initialized = await initializeHealthKit();
            if (!initialized) return;

            setHealthConnected(true);
            const summary = await getTodaysSummary();
            setHealthData(summary);
        } catch (error) {
            console.log('Health data not available:', error);
        }
    };
    /**
     * Get colour for injury risk level.
     */
    const getRiskColor = (level: string) => {
        switch (level) {
            case 'LOW': return colors.sageGreen;
            case 'MODERATE': return colors.softPink;
            case 'HIGH': return '#E74C3C';
            default: return colors.textSecondary;
        }
    };

    /**
     * Format date as "Day DD/MM" (e.g., "Mon 26/1").
     */
    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        return `${days[date.getDay()]} ${date.getDate()}/${date.getMonth() + 1}`;
    };

    // Loading state
    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 40 }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
                <Text style={{ fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginTop: 20, textAlign: 'center' }}>
                    Loading your dashboard...
                </Text>
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>
                    Preparing your insights
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header with logo and greeting */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.logo}>
                        <Text style={styles.logoRugg}>Rugg</Text>
                        <Text style={styles.logoHER}>HER</Text>
                    </Text>
                    {userName && <Text style={styles.welcomeText}>Welcome back, {userName}!</Text>}
                </View>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Injury Risk Assessment Card */}
                {injuryRiskData && (
                    <View style={[styles.readinessCard, { backgroundColor: getRiskColor(injuryRiskData.riskLevel) }]}>
                        <Text style={styles.readinessTitle}>Injury Risk Assessment</Text>
                        <View style={styles.readinessContent}>
                            <Text style={styles.readinessScore}>{injuryRiskData.overallRisk}%</Text>
                            <Text style={styles.readinessMessage}>{injuryRiskData.riskLevel}</Text>
                        </View>
                        <Text style={styles.readinessNote}>
                            {injuryRiskData.riskLevel === 'LOW' && 'Safe to train at full intensity'}
                            {injuryRiskData.riskLevel === 'MODERATE' && 'Train with caution and awareness'}
                            {injuryRiskData.riskLevel === 'HIGH' && 'Reduce intensity or rest recommended'}
                        </Text>
                    </View>
                )}

                {/* Today's Workout / Next Event / Last Workout Card */}
                <View style={styles.workoutCard}>
                    {aiRecommendation ? (
                        // Priority 1: Show AI recommendation if available
                        <>
                            <View style={styles.workoutHeader}>
                                <Text style={styles.workoutTitle}>Today's Workout</Text>
                                <View style={[styles.aiBadge, { backgroundColor:
                                        aiRecommendation.intensity === 'high' ? '#EF5350' :
                                            aiRecommendation.intensity === 'moderate' ? '#FFA726' : '#66BB6A'
                                }]}>
                                    <Text style={[styles.aiBadgeText, { color: '#fff' }]}>
                                        {aiRecommendation.intensity?.toUpperCase() || 'NONE'}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.workoutName}>{aiRecommendation.title}</Text>
                            {cycleData?.hasData && (
                                <View style={styles.workoutMeta}>
                                    <View style={[styles.phaseBadge, { backgroundColor: getPhaseColor(cycleData.phase) }]}>
                                        <Text style={styles.phaseBadgeText}>{cycleData.phase} Phase</Text>
                                    </View>
                                </View>
                            )}
                            <Text style={styles.workoutDescription}>
                                {aiRecommendation.description}
                            </Text>
                        </>
                    ) : nextEvent ? (
                        // Priority 2: Show next rugby event if scheduled
                        <>
                            <View style={styles.workoutHeader}>
                                <Text style={styles.workoutTitle}>Next Rugby Event</Text>
                                <View style={styles.aiBadge}>
                                    <Text style={styles.aiBadgeText}>● Upcoming</Text>
                                </View>
                            </View>
                            <Text style={styles.workoutName}>{nextEvent.type.toLowerCase() === 'training' ? 'Training Session' : 'Match'}</Text>
                            <View style={styles.workoutMeta}>
                                <Text style={styles.workoutDescription}>
                                    {formatDate(nextEvent.date)}{nextEvent.time && ` • ${nextEvent.time}`}
                                    {nextEvent.location && ` • ${nextEvent.location}`}
                                    {nextEvent.opponent && ` • vs ${nextEvent.opponent}`}
                                </Text>
                            </View>
                        </>
                    ) : workoutStats?.lastWorkout ? (
                        // Priority 3: Show last workout if no upcoming events
                        <>
                            <View style={styles.workoutHeader}>
                                <Text style={styles.workoutTitle}>Last Workout</Text>
                                {cycleData?.hasData && (
                                    <View style={[styles.phaseBadge, { backgroundColor: getPhaseColor(cycleData.phase) }]}>
                                        <Text style={styles.phaseBadgeText}>{cycleData.phase}</Text>
                                    </View>
                                )}
                            </View>
                            <Text style={styles.workoutName}>
                                {workoutStats.lastWorkout.type === 'run' && `${workoutStats.lastWorkout.distance}km Run`}
                                {workoutStats.lastWorkout.type === 'gym' && 'Gym Session'}
                            </Text>
                            <Text style={styles.workoutDescription}>
                                {formatDate(workoutStats.lastWorkout.date)}
                                {workoutStats.lastWorkout.type === 'run' && workoutStats.lastWorkout.pace && ` • ${workoutStats.lastWorkout.pace} pace`}
                                {workoutStats.lastWorkout.type === 'gym' && workoutStats.lastWorkout.exercises && ` • ${workoutStats.lastWorkout.exercises.length} exercises`}
                            </Text>
                        </>
                    ) : (
                        // Priority 4: Show get started message if no data
                        <>
                            <View style={styles.workoutHeader}>
                                <Text style={styles.workoutTitle}>Today's Workout</Text>
                                <View style={styles.aiBadge}>
                                    <Text style={styles.aiBadgeText}>● AI Generated</Text>
                                </View>
                            </View>
                            <Text style={styles.workoutName}>Get Started</Text>
                            {cycleData?.hasData && (
                                <View style={styles.workoutMeta}>
                                    <View style={[styles.phaseBadge, { backgroundColor: getPhaseColor(cycleData.phase) }]}>
                                        <Text style={styles.phaseBadgeText}>{cycleData.phase} Phase</Text>
                                    </View>
                                </View>
                            )}
                            <Text style={styles.workoutDescription}>
                                Log your first workout to see personalised recommendations based on your cycle and training history
                            </Text>
                        </>
                    )}
                </View>
                {/* Apple Health Status */}
                {!healthConnected ? (
                    <TouchableOpacity style={styles.healthBar} onPress={loadHealthData}>
                        <Ionicons name="fitness-outline" size={22} color={colors.textSecondary} />
                        <Text style={styles.healthBarText}>{Platform.OS === 'ios' ? 'Connect Apple Health' : 'Connect Health Connect'}</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>
                ) : healthData && (
                    <View style={styles.healthBar}>
                        <Ionicons name="fitness" size={22} color={colors.sageGreen} />
                        <Text style={[styles.healthBarText, { color: colors.textPrimary }]}>
                            {healthData.steps.toLocaleString()} steps  ·  {healthData.distance} km  ·  {healthData.calories} cal
                        </Text>
                    </View>
                )}

                {/* Metrics Grid (2x2 layout) */}
                <View style={styles.metricsGrid}>
                    {/* Weekly workout count */}
                    <TouchableOpacity
                        style={styles.metricCard}
                        onPress={() => navigation.navigate('Calendar' as never)}
                    >
                        <Text style={styles.metricTitle}>This Week</Text>
                        <Text style={[styles.metricValue, styles.metricValueGreen]}>
                            {workoutStats?.count || 0}
                        </Text>
                        <Text style={styles.metricPlaceholder}>
                            {workoutStats?.count === 1 ? 'workout' : 'workouts'}
                        </Text>
                    </TouchableOpacity>

                    {/* Cycle phase (if user has logged period) */}
                    {cycleData?.hasData && (
                        <TouchableOpacity
                            style={styles.metricCard}
                            onPress={() => navigation.navigate('Cycle' as never)}
                        >
                            <Text style={styles.metricTitle}>Cycle Phase</Text>
                            <Text style={[styles.metricValue, { color: getPhaseColor(cycleData.phase), fontSize: 20 }]}>
                                {cycleData.phase}
                            </Text>
                            <Text style={styles.metricPlaceholder}>Day {cycleData.day} of {cycleData.cycleLength}</Text>
                        </TouchableOpacity>
                    )}

                    {/* Placeholder if no cycle data */}
                    {!cycleData?.hasData && (
                        <View style={styles.metricCard}>
                            <Text style={styles.metricTitle}>Cycle</Text>
                            <Text style={styles.metricValue}>--</Text>
                            <Text style={styles.metricPlaceholder}>Log period</Text>
                        </View>
                    )}

                    <View style={styles.metricCard}>
                        <Text style={styles.metricTitle}>Heart Rate</Text>
                        <Text style={[styles.metricValue, healthData?.heartRate ? styles.metricValueGreen : {}]}>
                            {healthData?.heartRate || '--'}
                        </Text>
                        <Text style={styles.metricPlaceholder}>
                            {healthData?.heartRate ? 'bpm' : healthConnected ? 'No data' : 'Connect Health'}
                        </Text>
                    </View>

                    <View style={styles.metricCard}>
                        <Text style={styles.metricTitle}>Sleep</Text>
                        <Text style={[styles.metricValue, healthData?.sleep ? styles.metricValueGreen : {}]}>
                            {healthData?.sleep ? `${healthData.sleep}h` : '--'}
                        </Text>
                        <Text style={styles.metricPlaceholder}>
                            {healthData?.sleep ? 'last night' : healthConnected ? 'No data' : 'Connect Health'}
                        </Text>
                    </View>

                </View>


                <View style={{ height: 100 }} />
            </ScrollView>
        </View>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.backgroundLight,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        backgroundColor: colors.background,
    },
    logo: {
        fontSize: 32,
        fontWeight: 'bold',
    },
    logoRugg: {
        color: colors.black,
    },
    logoHER: {
        color: colors.softPink,
    },
    welcomeText: {
        fontSize: 14,
        color: colors.textSecondary,
        marginTop: 4,
    },
    scrollView: {
        flex: 1,
    },
    readinessCard: {
        backgroundColor: colors.sageGreen,
        margin: 16,
        marginTop: 20,
        padding: 24,
        borderRadius: 16,
    },
    readinessTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.background,
        marginBottom: 12,
    },
    readinessContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    readinessScore: {
        fontSize: 56,
        fontWeight: 'bold',
        color: colors.background,
    },
    readinessMessage: {
        fontSize: 20,
        fontWeight: '600',
        color: colors.background,
    },
    readinessNote: {
        fontSize: 12,
        color: colors.background,
        marginTop: 8,
        opacity: 0.8,
    },
    workoutCard: {
        backgroundColor: colors.background,
        marginHorizontal: 16,
        marginBottom: 16,
        padding: 20,
        borderRadius: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    workoutHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    workoutTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.oliveGreen,
    },
    aiBadge: {
        backgroundColor: colors.softPink,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    aiBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    workoutName: {
        fontSize: 28,
        fontWeight: 'bold',
        color: colors.black,
        marginBottom: 12,
    },
    workoutMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    phaseBadge: {
        backgroundColor: colors.softPink,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        marginRight: 12,
    },
    phaseBadgeText: {
        fontSize: 13,
        fontWeight: '500',
        color: colors.background,
    },
    workoutDescription: {
        fontSize: 15,
        color: colors.textSecondary,
        lineHeight: 22,
    },
    metricsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: 16,
        gap: 8,
    },
    metricCard: {
        backgroundColor: colors.background,
        width: '48%',
        padding: 20,
        borderRadius: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    metricTitle: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 8,
    },
    metricValue: {
        fontSize: 32,
        fontWeight: '600',
        color: colors.textLight,
        marginBottom: 4,
    },
    metricValueGreen: {
        color: colors.sageGreen,
        fontSize: 28,
    },
    metricPlaceholder: {
        fontSize: 12,
        color: colors.textLight,
    },
    connectCard: {
        backgroundColor: colors.softPink,
        marginHorizontal: 16,
        marginTop: 16,
        padding: 24,
        borderRadius: 16,
        alignItems: 'center',
    },
    connectIcon: {
        fontSize: 32,
        marginBottom: 12,
    },
    connectTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 8,
        textAlign: 'center',
    },
    connectDescription: {
        fontSize: 14,
        color: colors.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 20,
    },
    connectButton: {
        backgroundColor: colors.sageGreen,
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 12,
    },
    connectButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
    },

    aiTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#2E7D32',
        marginTop: 8,
    },
    aiType: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1B5E20',
        marginTop: 4,
        letterSpacing: 1,
    },
    aiDescription: {
        fontSize: 14,
        color: '#555',
        marginTop: 8,
        lineHeight: 20,
    },
    healthStatsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 16,
        marginTop: 12,
    },
    healthStat: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.background,
    },
    healthBar: {
        backgroundColor: colors.background,
        marginHorizontal: 16,
        marginBottom: 12,
        paddingHorizontal: 20,
        paddingVertical: 18,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    healthBarText: {
        flex: 1,
        fontSize: 15,
        color: colors.textSecondary,
        fontWeight: '500',
    },

});