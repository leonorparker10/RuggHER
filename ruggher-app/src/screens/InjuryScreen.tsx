// src/screens/InjuryScreen.tsx
/**
 * Injury Prevention Screen - Risk assessment and injury history tracking.
 *
 * Two tabs:
 * 1. Risk Assessment: Overall injury risk based on multiple factors
 *    - Hormonal risk (cycle phase)
 *    - Training load (week-over-week volume change)
 *    - Injury history (current and recently recovered injuries)
 *    - Placeholder: Recovery status and sleep quality (Apple Health)
 *
 * 2. Injury History: Log and manage injuries
 *    - Add injuries with severity levels (Minor/Moderate/Severe)
 *    - Filter by status (All/Current/Recovered)
 *    - Mark injuries as recovered
 *    - Delete injury records
 *
 * Risk calculations match HomeScreen for consistency across app.
 * Date format: DD/MM/YYYY for display, YYYY-MM-DD for API.
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Modal,
    TextInput,
    Alert,
    ActivityIndicator,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors } from '../theme/colors';
import { injuryService, cycleService, workoutService, aiService } from '../services/api';
import { useFocusEffect } from '@react-navigation/native';
import { calculateCyclePhase } from '../utils/cycleHelpers';
import { initializeHealthKit, getTodaysSummary } from '../services/healthService';

type InjuryStatus = 'current' | 'recovered';
type Severity = 'Minor' | 'Moderate' | 'Severe';

type Injury = {
    id: number;
    name: string;
    body_part: string;
    status: InjuryStatus;
    severity: Severity;
    date_occurred: string; // YYYY-MM-DD from API
    date_recovered?: string; // YYYY-MM-DD from API
    notes?: string;
};

type RiskFactor = {
    name: string;
    percentage: number;
    level: 'Low' | 'Moderate' | 'High' | 'No Data';
    description: string;
    icon: string;
};

/**
 * Calculate hormonal injury risk based on menstrual cycle phase.
 * Different phases have varying injury risk levels due to hormonal fluctuations.
 *
 * Risk levels by phase:
 * - Menstrual: 45% (highest risk)
 * - Follicular: 18% (lowest risk)
 * - Ovulation: 35% (moderate risk - ligament laxity)
 * - Luteal: 38% (moderate-high risk)
 */
const calculateHormonalRisk = (phase: string | null) => {
    if (!phase) {
        return {
            percentage: 0,
            level: 'No Data' as const,
            description: 'Log your period to track hormonal injury risk'
        };
    }

    let percentage = 0;
    let description = '';

    switch (phase) {
        case 'Menstrual':
            percentage = 45;
            description = 'Menstrual phase = higher injury risk';
            break;
        case 'Follicular':
            percentage = 18;
            description = 'Follicular phase = reduced injury risk';
            break;
        case 'Ovulation':
            percentage = 35;
            description = 'Ovulation = moderate risk (ligament laxity)';
            break;
        case 'Luteal':
            percentage = 38;
            description = 'Luteal phase = moderate-high risk';
            break;
        default:
            percentage = 0;
            description = 'Log your period to track hormonal injury risk';
    }

    // Determine risk level category
    let level: 'Low' | 'Moderate' | 'High' | 'No Data' = 'Low';
    if (percentage === 0) level = 'No Data';
    else if (percentage <= 25) level = 'Low';
    else if (percentage <= 45) level = 'Moderate';
    else level = 'High';

    return { percentage, level, description };
};

/**
 * Calculate training load risk based on week-over-week volume change.
 * Compares last 7 days vs previous 7 days (8-14 days ago).
 *
 * Volume calculation:
 * - Runs: Distance in km
 * - Gym: Number of exercises × 3 (volume points)
 *
 * Risk based on percentage increase:
 * - <0% or ≤10%: Low (15%) - Stable or decreased
 * - 11-30%: Moderate (35%) - Gradual increase
 * - >30%: High (65%) - Dangerous spike
 */
const calculateTrainingLoad = (recentWorkouts: any[]): { percentage: number; level: 'Low' | 'Moderate' | 'High' | 'No Data'; description: string } => {
    if (!recentWorkouts || recentWorkouts.length === 0) {
        return {
            percentage: 0,
            level: 'No Data',
            description: 'Log workouts to track training load'
        };
    }

    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const fourteenDaysAgo = new Date(today);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    // Filter workouts into two 7-day periods
    const lastWeekWorkouts = recentWorkouts.filter(w => {
        const workoutDate = new Date(w.date);
        return workoutDate >= sevenDaysAgo && workoutDate <= today;
    });

    const previousWeekWorkouts = recentWorkouts.filter(w => {
        const workoutDate = new Date(w.date);
        return workoutDate >= fourteenDaysAgo && workoutDate < sevenDaysAgo;
    });

    // Calculate training volume (runs: distance, gym: exercises × 3)
    const calculateVolume = (workouts: any[]) => {
        return workouts.reduce((total, w) => {
            if (w.type === 'run') return total + (w.distance || 0);
            if (w.type === 'gym') return total + (w.exercises?.length || 0) * 3;
            return total;
        }, 0);
    };

    const lastWeekVolume = calculateVolume(lastWeekWorkouts);
    const previousWeekVolume = calculateVolume(previousWeekWorkouts);

    if (previousWeekVolume === 0) {
        // No baseline to compare against
        if (lastWeekVolume === 0) {
            return {
                percentage: 0,
                level: 'No Data',
                description: 'Insufficient workout history'
            };
        }
        return {
            percentage: 20,
            level: 'Low',
            description: 'Establishing baseline training load'
        };
    }

    // Calculate percentage change in training load
    const increasePercent = ((lastWeekVolume - previousWeekVolume) / previousWeekVolume) * 100;

    let percentage = 0;
    let level: 'Low' | 'Moderate' | 'High' = 'Low';
    let description = '';

    if (increasePercent < 0) {
        // Decreased load (recovery week)
        percentage = 15;
        level = 'Low';
        description = `Reduced training load (${Math.abs(Math.round(increasePercent))}% decrease)`;
    } else if (increasePercent <= 10) {
        // Minimal increase (safe progression)
        percentage = 15;
        level = 'Low';
        description = 'Stable training load';
    } else if (increasePercent <= 30) {
        // Moderate increase (watch closely)
        percentage = 35;
        level = 'Moderate';
        description = `Moderate load increase (+${Math.round(increasePercent)}%)`;
    } else {
        // High increase (injury risk!)
        percentage = 65;
        level = 'High';
        description = `High load increase (+${Math.round(increasePercent)}%) - injury risk!`;
    }

    return { percentage, level, description };
};

/**
 * Calculate injury history risk based on current and recently recovered injuries.
 *
 * Risk factors:
 * - Current injuries: +25% per injury
 * - Recently recovered (within 90 days): +10% per injury
 * - Maximum: 80% (capped)
 */
const calculateInjuryHistoryRisk = (injuries: Injury[]) => {
    const currentInjuries = injuries.filter(i => i.status === 'current');
    const recentRecovered = injuries.filter(i => {
        if (i.status !== 'recovered' || !i.date_recovered) return false;
        const recoveredDate = new Date(i.date_recovered);
        const daysSince = Math.floor((Date.now() - recoveredDate.getTime()) / (1000 * 60 * 60 * 24));
        return daysSince < 90; // Recovered within last 90 days
    });

    let risk = 0;
    risk += currentInjuries.length * 25;  // +25% per current injury
    risk += recentRecovered.length * 10;   // +10% per recent recovery

    const percentage = Math.min(risk, 80); // Cap at 80%

    // Determine risk level category
    let level: 'Low' | 'Moderate' | 'High' | 'No Data' = 'No Data';
    if (percentage === 0) level = 'No Data';
    else if (percentage <= 20) level = 'Low';
    else if (percentage <= 50) level = 'Moderate';
    else level = 'High';

    // Generate descriptive message
    let description = '';
    if (currentInjuries.length === 0 && recentRecovered.length === 0) {
        description = 'No current or recent injuries';
    } else if (currentInjuries.length === 1) {
        description = '1 current injury requiring adaptation';
    } else if (currentInjuries.length > 1) {
        description = `${currentInjuries.length} current injuries requiring adaptation`;
    } else if (recentRecovered.length > 0) {
        description = `${recentRecovered.length} recent recovery - monitor closely`;
    }

    return { percentage, level, description };
};

/**
 * Generate complete risk factors array based on current data.
 * Combines injury history, hormonal risk, training load, and placeholders for Apple Health.
 */
const generateRiskFactors = (
    injuries: Injury[],
    cyclePhase: string | null,
    recentWorkouts: any[],
    healthData?: any
): RiskFactor[] => {
    const injuryRisk = calculateInjuryHistoryRisk(injuries);
    const hormonalRisk = calculateHormonalRisk(cyclePhase);
    const trainingLoadRisk = calculateTrainingLoad(recentWorkouts);

    return [
        {
            name: 'Hormonal Risk',
            percentage: hormonalRisk.percentage,
            level: hormonalRisk.level,
            description: hormonalRisk.description,
            icon: 'water-outline',
        },
        {
            name: 'Training Load',
            percentage: trainingLoadRisk.percentage,
            level: trainingLoadRisk.level,
            description: trainingLoadRisk.description,
            icon: 'barbell-outline',
        },
        {
            name: 'Recovery Status',
            percentage: healthData?.heartRate
                ? (healthData.heartRate < 65 ? 20 : healthData.heartRate < 80 ? 40 : 60)
                : 0,
            level: healthData?.heartRate
                ? (healthData.heartRate < 65 ? 'Low' : healthData.heartRate < 80 ? 'Moderate' : 'High')
                : 'No Data',
            description: healthData?.heartRate
                ? `Resting HR: ${healthData.heartRate} bpm`
                : healthData ? 'No heart rate data available' : 'Connect Apple Health to track recovery',
            icon: 'bed-outline',
        },
        {
            name: 'Sleep Quality',
            percentage: healthData?.sleep
                ? (healthData.sleep >= 7 ? 15 : healthData.sleep >= 5 ? 35 : 60)
                : 0,
            level: healthData?.sleep
                ? (healthData.sleep >= 7 ? 'Low' : healthData.sleep >= 5 ? 'Moderate' : 'High')
                : 'No Data',
            description: healthData?.sleep
                ? `${healthData.sleep}h sleep last night`
                : healthData ? 'No sleep data available' : 'Connect Apple Health to track sleep',
            icon: 'moon-outline',
        },
        {
            name: 'Injury History',
            percentage: injuryRisk.percentage,
            level: injuryRisk.level,
            description: injuryRisk.description,
            icon: 'medical-outline',
        },
    ];
};

export default function InjuryScreen() {
    // Data states
    const [loading, setLoading] = useState(true);
    const [injuries, setInjuries] = useState<Injury[]>([]);
    const [cycleSettings, setCycleSettings] = useState<any>(null);
    const [loggedPeriodDays, setLoggedPeriodDays] = useState<any[]>([]);
    const [recentWorkouts, setRecentWorkouts] = useState<any[]>([]);
    const [healthData, setHealthData] = useState<any>(null);

    // UI states
    const [selectedInjury, setSelectedInjury] = useState<Injury | null>(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [addInjuryModalVisible, setAddInjuryModalVisible] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'All' | 'Current' | 'Recovered'>('All');
    const [activeTab, setActiveTab] = useState<'risk' | 'history'>('risk');

    // Add injury form states
    const [injuryName, setInjuryName] = useState('');
    const [bodyPart, setBodyPart] = useState('');
    const [severity, setSeverity] = useState<Severity>('Moderate');
    const [dateOccurredObj, setDateOccurredObj] = useState(new Date());
    const [notes, setNotes] = useState('');

    /**
     * Reload all data when screen gains focus.
     */
    useFocusEffect(
        React.useCallback(() => {
            loadAllData();
        }, [])
    );

    /**
     * Load injuries, cycle data, and recent workouts from API.
     */
    const loadAllData = async () => {
        try {
            setLoading(true);

            // Load injury records
            const injuriesData = await injuryService.getInjuries();
            setInjuries(injuriesData);

            // Load cycle configuration
            const settings = await cycleService.getSettings();
            setCycleSettings(settings);

            const periodDays = await cycleService.getLoggedDays();
            setLoggedPeriodDays(periodDays);

            // Load workouts from last 14 days for risk calculations
            const fourteenDaysAgo = new Date();
            fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
            const today = new Date();

            const workouts = await workoutService.getWorkouts(
                fourteenDaysAgo.toISOString().split('T')[0],
                today.toISOString().split('T')[0]
            );
            setRecentWorkouts(workouts);

            // Load Apple Health data
            try {
                const initialized = await initializeHealthKit();
                if (initialized) {
                    const summary = await getTodaysSummary();
                    setHealthData(summary);
                }
            } catch (e) {
                console.log('Health data not available for injury screen');
            }
        } catch (error) {
            console.error('Error loading data:', error);
            Alert.alert('Error', 'Failed to load injury data');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Reload injuries only (after add/update/delete).
     */
    const loadInjuries = async () => {
        try {
            const data = await injuryService.getInjuries();
            setInjuries(data);
        } catch (error) {
            console.error('Error loading injuries:', error);
        }
    };

    /**
     * Convert YYYY-MM-DD to DD/MM/YYYY for display.
     */
    const formatDateForDisplay = (isoDate: string): string => {
        const [year, month, day] = isoDate.split('-');
        return `${day}/${month}/${year}`;
    };

    /**
     * Convert Date object to DD/MM/YYYY for API.
     */
    const formatDateToDDMMYYYY = (date: Date): string => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    /**
     * Handle date picker change.
     */
    const handleDateOccurredChange = (event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            // Android dismisses automatically
        }
        if (selectedDate) {
            setDateOccurredObj(selectedDate);
        }
    };

    /**
     * Determine overall risk level from score.
     */
    const getOverallRiskLevel = (score: number): 'LOW' | 'MODERATE' | 'HIGH' => {
        if (score <= 30) return 'LOW';
        if (score <= 60) return 'MODERATE';
        return 'HIGH';
    };

    /**
     * Get colour for overall risk level.
     */
    const getOverallRiskColor = (level: string) => {
        switch (level) {
            case 'LOW':
                return colors.sageGreen;
            case 'MODERATE':
                return colors.softPink;
            case 'HIGH':
                return '#E74C3C';
            default:
                return colors.textSecondary;
        }
    };

    /**
     * Get text colour for individual risk factor levels.
     */
    const getRiskLevelColor = (level: string) => {
        switch (level) {
            case 'Low':
                return '#6B6B6B';
            case 'Moderate':
                return '#6B6B6B';
            case 'High':
                return '#6B6B6B';
            default:
                return colors.lightGray;
        }
    };

    /**
     * Get progress bar colour for risk factor.
     */
    const getProgressBarColor = (level: string) => {
        switch (level) {
            case 'Low':
                return colors.sageGreen;
            case 'Moderate':
                return colors.softPink;
            case 'High':
                return '#E74C3C';
            default:
                return colors.lightGray;
        }
    };

    /**
     * Get colour for injury severity badge.
     */
    const getSeverityColor = (severity: Severity) => {
        switch (severity) {
            case 'Minor':
                return colors.sageGreen;
            case 'Moderate':
                return colors.softPink;
            case 'Severe':
                return '#E74C3C';
        }
    };

    /**
     * Submit new injury to API and refresh list.
     */
    const handleAddInjury = async () => {
        if (!injuryName || !bodyPart) {
            Alert.alert('Error', 'Please fill in all required fields');
            return;
        }

        try {
            const dateFormatted = formatDateToDDMMYYYY(dateOccurredObj);

            await injuryService.createInjury(
                injuryName,
                bodyPart,
                dateFormatted,
                severity,
                notes
            );

            // Trigger AI plan regeneration for injury adaptation
            try {
                let healthDataForAI = null;
                try {
                    const { initializeHealthKit, getTodaysSummary } = require('../services/healthService');
                    const init = await initializeHealthKit();
                    if (init) healthDataForAI = await getTodaysSummary();
                } catch (e) {}
                const result = await aiService.regeneratePlan(healthDataForAI);
                if (result.regenerated) {
                    Alert.alert('Plan Adapted', `Your workout plan has been modified to work around your ${bodyPart} injury.`);
                } else {
                    Alert.alert('Success', 'Injury logged. Your AI training plan will adapt accordingly.');
                }
            } catch (error) {
                console.log('AI regeneration check completed');
                Alert.alert('Success', 'Injury logged. Your AI training plan will adapt accordingly.');
            }

            // Reset form
            setInjuryName('');
            setBodyPart('');
            setSeverity('Moderate');
            setDateOccurredObj(new Date());
            setNotes('');
            setAddInjuryModalVisible(false);

            // Reload injuries
            loadInjuries();
        } catch (error) {
            console.error('Error adding injury:', error);
            Alert.alert('Error', 'Failed to log injury');
        }
    };

    /**
     * Mark injury as recovered and update list.
     */
    const handleMarkAsRecovered = async (injuryId: number) => {
        try {
            await injuryService.markAsRecovered(injuryId);
            Alert.alert('Updated', 'Injury marked as recovered. Your training plan will update accordingly.');
            setModalVisible(false);
            loadInjuries();
            aiService.regeneratePlan().catch(() => console.log('Plan regeneration queued'));
        } catch (error) {
            console.error('Error marking injury as recovered:', error);
            Alert.alert('Error', 'Failed to mark injury as recovered');
        }
    };

    /**
     * Delete injury with confirmation dialogue.
     */
    const handleDeleteInjury = (injuryId: number) => {
        Alert.alert(
            'Delete Injury',
            'Are you sure you want to delete this injury record?',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await injuryService.deleteInjury(injuryId);
                            Alert.alert('Deleted', 'Injury record has been removed.');
                            setModalVisible(false);
                            loadInjuries();
                            aiService.regeneratePlan().catch(() => console.log('Plan regeneration queued'));
                        } catch (error) {
                            console.error('Error deleting injury:', error);
                            Alert.alert('Error', 'Failed to delete injury');
                        }
                    },
                },
            ]
        );
    };

    /**
     * Get status badge colour (current = pink, recovered = green).
     */
    const getStatusColor = (status: InjuryStatus) => {
        return status === 'current' ? colors.softPink : colors.sageGreen;
    };

    // Filter injuries based on selected status
    const filteredInjuries = filterStatus === 'All'
        ? injuries
        : injuries.filter(injury =>
            injury.status === filterStatus.toLowerCase() as InjuryStatus
        );

    // Calculate current cycle phase for risk assessment
    const cyclePhaseData = calculateCyclePhase(loggedPeriodDays, cycleSettings);
    const currentPhase = cyclePhaseData?.phase || null;

    // Generate risk factors based on actual data
    const riskFactors = generateRiskFactors(injuries, currentPhase, recentWorkouts, healthData);

    // Calculate overall risk score (average of factors with data)
    const factorsWithData = riskFactors.filter(f => f.level !== 'No Data');
    const overallRiskScore = factorsWithData.length > 0
        ? Math.round(factorsWithData.reduce((sum, f) => sum + f.percentage, 0) / factorsWithData.length)
        : 0;
    const overallRiskLevel = getOverallRiskLevel(overallRiskScore);

    /// Loading state
    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 40 }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
                <Text style={{ fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginTop: 20, textAlign: 'center' }}>
                    Loading injury data...
                </Text>
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>
                    Assessing your risk
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Injury Prevention</Text>
            </View>

            {/* Tab Selector (Risk Assessment / Injury History) */}
            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'risk' && styles.tabActive]}
                    onPress={() => setActiveTab('risk')}
                >
                    <Ionicons
                        name="analytics-outline"
                        size={20}
                        color={activeTab === 'risk' ? colors.sageGreen : colors.textSecondary}
                    />
                    <Text style={[styles.tabText, activeTab === 'risk' && styles.tabTextActive]}>
                        Risk Assessment
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'history' && styles.tabActive]}
                    onPress={() => setActiveTab('history')}
                >
                    <Ionicons
                        name="time-outline"
                        size={20}
                        color={activeTab === 'history' ? colors.sageGreen : colors.textSecondary}
                    />
                    <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
                        Injury History
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {activeTab === 'risk' ? (
                    // RISK ASSESSMENT TAB
                    <>
                        {/* Overall Risk Score Card */}
                        <View style={[styles.overallRiskCard, { backgroundColor: getOverallRiskColor(overallRiskLevel) + '20' }]}>
                            <Text style={[styles.overallRiskLevel, { color: getOverallRiskColor(overallRiskLevel) }]}>
                                {overallRiskLevel}
                            </Text>
                            <Text style={styles.combinedScore}>Combined Score: {overallRiskScore}/100</Text>
                        </View>

                        {/* Info Card */}
                        <View style={styles.infoCard}>
                            <View style={styles.infoIconContainer}>
                                <Ionicons name="shield-checkmark" size={28} color={colors.sageGreen} />
                            </View>
                            <View style={styles.infoTextContainer}>
                                <Text style={styles.infoTitle}>Smart Injury Prevention</Text>
                                <Text style={styles.infoText}>
                                    Your AI adapts training based on cycle phase, load, recovery, and injury history.
                                </Text>
                            </View>
                        </View>

                        {/* Individual Risk Factors */}
                        <View style={styles.riskFactorsSection}>
                            <Text style={styles.sectionLabel}>RISK FACTORS</Text>
                            {riskFactors.map((factor, index) => (
                                <View key={index} style={styles.riskFactorCard}>
                                    <View style={styles.riskFactorHeader}>
                                        <View style={styles.riskFactorLeft}>
                                            <Ionicons name={factor.icon as any} size={20} color={colors.textPrimary} />
                                            <Text style={styles.riskFactorName}>{factor.name}</Text>
                                        </View>
                                        <Text style={[styles.riskFactorLevel, { color: getRiskLevelColor(factor.level) }]}>
                                            {factor.level}{factor.level !== 'No Data' && ` - ${factor.percentage}%`}
                                        </Text>
                                    </View>

                                    {/* Progress Bar (only if factor has data) */}
                                    {factor.level !== 'No Data' ? (
                                        <View style={styles.progressBarContainer}>
                                            <View style={styles.progressBarBackground}>
                                                <View
                                                    style={[
                                                        styles.progressBarFill,
                                                        {
                                                            width: `${factor.percentage}%`,
                                                            backgroundColor: getProgressBarColor(factor.level)
                                                        }
                                                    ]}
                                                />
                                            </View>
                                        </View>
                                    ) : null}

                                    <Text style={styles.riskFactorDescription}>{factor.description}</Text>
                                </View>
                            ))}
                        </View>
                    </>
                ) : (
                    // INJURY HISTORY TAB
                    <>
                        {/* Add Injury Button */}
                        <View style={styles.addButtonContainer}>
                            <TouchableOpacity
                                style={styles.addButton}
                                onPress={() => setAddInjuryModalVisible(true)}
                            >
                                <Ionicons name="add-circle" size={20} color={colors.background} />
                                <Text style={styles.addButtonText}>Log Injury</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Medical Professional Disclaimer */}
                        <View style={styles.disclaimerCard}>
                            <Ionicons name="information-circle" size={18} color={colors.textSecondary} />
                            <Text style={styles.disclaimerText}>
                                Only log injuries diagnosed by qualified medical professionals.
                            </Text>
                        </View>

                        {/* Filter Tabs */}
                        <View style={styles.filterContainer}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                {['All', 'Current', 'Recovered'].map((status) => (
                                    <TouchableOpacity
                                        key={status}
                                        style={[
                                            styles.filterTab,
                                            filterStatus === status && styles.filterTabActive
                                        ]}
                                        onPress={() => setFilterStatus(status as any)}
                                    >
                                        <Text style={[
                                            styles.filterTabText,
                                            filterStatus === status && styles.filterTabTextActive
                                        ]}>
                                            {status}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>

                        {/* Injuries List */}
                        <View style={styles.injuriesSection}>
                            {filteredInjuries.length === 0 ? (
                                <View style={styles.emptyState}>
                                    <Ionicons name="heart-outline" size={64} color={colors.textSecondary} />
                                    <Text style={styles.emptyStateTitle}>No Injuries Logged</Text>
                                    <Text style={styles.emptyStateText}>
                                        {filterStatus === 'All'
                                            ? 'Keep training smart!'
                                            : `No ${filterStatus.toLowerCase()} injuries.`}
                                    </Text>
                                </View>
                            ) : (
                                filteredInjuries.map((injury) => (
                                    <TouchableOpacity
                                        key={injury.id}
                                        style={styles.injuryCard}
                                        onPress={() => {
                                            setSelectedInjury(injury);
                                            setModalVisible(true);
                                        }}
                                    >
                                        <View style={styles.cardHeader}>
                                            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(injury.status) }]}>
                                                <Text style={styles.statusBadgeText}>
                                                    {injury.status === 'current' ? 'Current' : 'Recovered'}
                                                </Text>
                                            </View>
                                            <View style={[styles.severityBadge, { backgroundColor: getSeverityColor(injury.severity) }]}>
                                                <Text style={styles.severityBadgeText}>{injury.severity}</Text>
                                            </View>
                                        </View>

                                        <View style={styles.injuryCardContent}>
                                            <View style={styles.injuryCardLeft}>
                                                <Text style={styles.injuryName}>{injury.name}</Text>
                                                <View style={styles.injuryMetaRow}>
                                                    <Ionicons name="body-outline" size={14} color={colors.textSecondary} />
                                                    <Text style={styles.injuryMeta}>{injury.body_part}</Text>
                                                </View>
                                                <View style={styles.injuryMetaRow}>
                                                    <Ionicons name="calendar-outline" size={14} color={colors.textSecondary} />
                                                    <Text style={styles.injuryMeta}>{formatDateForDisplay(injury.date_occurred)}</Text>
                                                </View>
                                            </View>

                                            <View style={styles.injuryCardRight}>
                                                <Ionicons name="chevron-forward" size={24} color={colors.textSecondary} />
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                ))
                            )}
                        </View>
                    </>
                )}

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Injury Detail Modal */}
            <Modal statusBarTranslucent={true}
                   animationType="fade"
                   transparent={true}
                   visible={modalVisible}
                   onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.centeredModalOverlay}>
                    <View style={styles.centeredModalContent}>
                        {selectedInjury && (
                            <>
                                <View style={styles.modalHeader}>
                                    <View style={styles.modalHeaderLeft}>
                                        <Text style={styles.modalTitle}>{selectedInjury.name}</Text>
                                        <View style={styles.modalSubtitleRow}>
                                            <View style={[styles.modalStatusBadge, { backgroundColor: getStatusColor(selectedInjury.status) }]}>
                                                <Text style={styles.modalStatusText}>
                                                    {selectedInjury.status === 'current' ? 'Current' : 'Recovered'}
                                                </Text>
                                            </View>
                                            <View style={[styles.modalSeverityBadge, { backgroundColor: getSeverityColor(selectedInjury.severity) }]}>
                                                <Text style={styles.modalSeverityText}>{selectedInjury.severity}</Text>
                                            </View>
                                            <Text style={styles.modalSubtitle}>{selectedInjury.body_part}</Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity onPress={() => setModalVisible(false)}>
                                        <Ionicons name="close-circle" size={28} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </View>

                                <ScrollView style={styles.modalScroll}>
                                    <View style={styles.detailSection}>
                                        <Text style={styles.detailLabel}>Body Part</Text>
                                        <Text style={styles.detailValue}>{selectedInjury.body_part}</Text>
                                    </View>

                                    <View style={styles.detailSection}>
                                        <Text style={styles.detailLabel}>Severity</Text>
                                        <View style={[styles.detailSeverityBadge, { backgroundColor: getSeverityColor(selectedInjury.severity) }]}>
                                            <Text style={styles.detailSeverityText}>{selectedInjury.severity}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailSection}>
                                        <Text style={styles.detailLabel}>Date Occurred</Text>
                                        <Text style={styles.detailValue}>{formatDateForDisplay(selectedInjury.date_occurred)}</Text>
                                    </View>

                                    {selectedInjury.date_recovered && (
                                        <View style={styles.detailSection}>
                                            <Text style={styles.detailLabel}>Date Recovered</Text>
                                            <Text style={styles.detailValue}>{formatDateForDisplay(selectedInjury.date_recovered)}</Text>
                                        </View>
                                    )}

                                    {selectedInjury.notes && (
                                        <View style={styles.detailSection}>
                                            <Text style={styles.detailLabel}>Notes</Text>
                                            <View style={styles.notesCard}>
                                                <Text style={styles.notesText}>{selectedInjury.notes}</Text>
                                            </View>
                                        </View>
                                    )}

                                    <View style={styles.aiNoticeCard}>
                                        <Ionicons name="sparkles" size={20} color={colors.sageGreen} />
                                        <Text style={styles.aiNoticeText}>
                                            Your AI training plan automatically adjusts to accommodate this injury and prevent re-injury.
                                        </Text>
                                    </View>

                                    <View style={styles.modalButtonsContainer}>
                                        {selectedInjury.status === 'current' && (
                                            <TouchableOpacity
                                                style={styles.recoveredButton}
                                                onPress={() => handleMarkAsRecovered(selectedInjury.id)}
                                            >
                                                <Ionicons name="checkmark-circle" size={20} color={colors.background} />
                                                <Text style={styles.recoveredButtonText}>Mark as Recovered</Text>
                                            </TouchableOpacity>
                                        )}

                                        <TouchableOpacity
                                            style={styles.deleteButton}
                                            onPress={() => handleDeleteInjury(selectedInjury.id)}
                                        >
                                            <Ionicons name="trash-outline" size={20} color="#E74C3C" />
                                            <Text style={styles.deleteButtonText}>Delete Injury</Text>
                                        </TouchableOpacity>
                                    </View>
                                </ScrollView>
                            </>
                        )}
                    </View>
                </View>
            </Modal>

            {/* Add Injury Modal */}
            <Modal statusBarTranslucent={true}
                   animationType="fade"
                   transparent={true}
                   visible={addInjuryModalVisible}
                   onRequestClose={() => setAddInjuryModalVisible(false)}
            >
                <View style={styles.centeredModalOverlay}>
                    <View style={styles.centeredFormModal}>
                        <View style={styles.formHeader}>
                            <Text style={styles.formTitle}>Log Injury</Text>
                            <TouchableOpacity onPress={() => setAddInjuryModalVisible(false)}>
                                <Ionicons name="close-circle" size={28} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.centeredFormScroll}>
                            <View style={styles.formDisclaimerCard}>
                                <Ionicons name="medical" size={20} color={colors.softPink} />
                                <Text style={styles.formDisclaimerText}>
                                    Only log injuries diagnosed by a qualified medical professional.
                                </Text>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Injury Name *</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="eg. Right Knee MCL Sprain"
                                    value={injuryName}
                                    onChangeText={setInjuryName}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Body Part *</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="eg. Knee, Shoulder, Ankle"
                                    value={bodyPart}
                                    onChangeText={setBodyPart}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Severity *</Text>
                                <View style={styles.severitySelector}>
                                    {(['Minor', 'Moderate', 'Severe'] as Severity[]).map((sev) => (
                                        <TouchableOpacity
                                            key={sev}
                                            style={[
                                                styles.severityOption,
                                                severity === sev && styles.severityOptionActive,
                                                { borderColor: getSeverityColor(sev) }
                                            ]}
                                            onPress={() => setSeverity(sev)}
                                        >
                                            <Text style={[
                                                styles.severityOptionText,
                                                severity === sev && { color: getSeverityColor(sev), fontWeight: '700' }
                                            ]}>
                                                {sev}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Date Occurred *</Text>
                                <View style={styles.datePickerLeft}>
                                    <DateTimePicker
                                        value={dateOccurredObj}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                        onChange={handleDateOccurredChange}
                                        maximumDate={new Date()}
                                    />
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Notes (Optional)</Text>
                                <TextInput
                                    style={[styles.textInput, styles.textArea]}
                                    placeholder="Medical notes, recovery timeline, restrictions..."
                                    value={notes}
                                    onChangeText={setNotes}
                                    multiline
                                    numberOfLines={4}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <TouchableOpacity
                                style={styles.submitButton}
                                onPress={handleAddInjury}
                            >
                                <Text style={styles.submitButtonText}>Log Injury</Text>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.backgroundLight,
    },
    header: {
        backgroundColor: colors.background,
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.black,
    },
    tabContainer: {
        flexDirection: 'row',
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        marginHorizontal: 4,
    },
    tabActive: {
        backgroundColor: colors.sageGreen + '15',
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textSecondary,
        marginLeft: 6,
    },
    tabTextActive: {
        color: colors.sageGreen,
    },
    scrollView: {
        flex: 1,
    },
    overallRiskCard: {
        marginHorizontal: 16,
        marginTop: 20,
        padding: 28,
        borderRadius: 16,
        alignItems: 'center',
    },
    overallRiskLevel: {
        fontSize: 52,
        fontWeight: 'bold',
        letterSpacing: 2,
        marginBottom: 8,
    },
    combinedScore: {
        fontSize: 16,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    infoCard: {
        backgroundColor: colors.sageGreen + '10',
        marginHorizontal: 16,
        marginTop: 16,
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
    },
    infoIconContainer: {
        marginRight: 12,
    },
    infoTextContainer: {
        flex: 1,
    },
    infoTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    infoText: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    riskFactorsSection: {
        paddingHorizontal: 16,
        marginTop: 24,
    },
    sectionLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        letterSpacing: 1,
        marginBottom: 12,
    },
    riskFactorCard: {
        backgroundColor: colors.background,
        padding: 16,
        borderRadius: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    riskFactorHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    riskFactorLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    riskFactorName: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginLeft: 10,
    },
    riskFactorLevel: {
        fontSize: 14,
        fontWeight: '600',
    },
    progressBarContainer: {
        marginBottom: 10,
    },
    progressBarBackground: {
        height: 8,
        backgroundColor: colors.backgroundLight,
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 4,
    },
    riskFactorDescription: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    addButtonContainer: {
        paddingHorizontal: 16,
        paddingTop: 20,
    },
    addButton: {
        backgroundColor: colors.sageGreen,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
    },
    addButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.background,
        marginLeft: 8,
    },
    disclaimerCard: {
        backgroundColor: colors.backgroundLight,
        marginHorizontal: 16,
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: colors.lightGray,
    },
    disclaimerText: {
        flex: 1,
        fontSize: 12,
        color: colors.textSecondary,
        marginLeft: 10,
        lineHeight: 18,
    },
    filterContainer: {
        paddingHorizontal: 16,
        marginTop: 16,
        marginBottom: 12,
    },
    filterTab: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        backgroundColor: colors.backgroundLight,
        marginRight: 8,
        borderWidth: 1,
        borderColor: colors.lightGray,
    },
    filterTabActive: {
        backgroundColor: colors.sageGreen,
        borderColor: colors.sageGreen,
    },
    filterTabText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    filterTabTextActive: {
        color: colors.background,
    },
    injuriesSection: {
        paddingHorizontal: 16,
    },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 60,
    },
    emptyStateTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginTop: 12,
        marginBottom: 6,
    },
    emptyStateText: {
        fontSize: 14,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    injuryCard: {
        backgroundColor: colors.background,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    statusBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.background,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    severityBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    severityBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.background,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    injuryCardContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    injuryCardLeft: {
        flex: 1,
    },
    injuryName: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    injuryMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    injuryMeta: {
        fontSize: 13,
        color: colors.textSecondary,
        marginLeft: 6,
    },
    injuryCardRight: {
        marginLeft: 8,
    },
    centeredModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    centeredModalContent: {
        backgroundColor: colors.background,
        borderRadius: 20,
        padding: 20,
        width: '90%',
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 20,
    },
    modalHeaderLeft: {
        flex: 1,
        marginRight: 12,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    modalSubtitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    modalStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
    },
    modalStatusText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.background,
        textTransform: 'uppercase',
    },
    modalSeverityBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
    },
    modalSeverityText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.background,
        textTransform: 'uppercase',
    },
    modalSubtitle: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    modalScroll: {
        maxHeight: 500,
    },
    detailSection: {
        marginBottom: 20,
    },
    detailLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    detailValue: {
        fontSize: 16,
        color: colors.textPrimary,
    },
    detailSeverityBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
    },
    detailSeverityText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.background,
    },
    notesCard: {
        backgroundColor: colors.backgroundLight,
        padding: 14,
        borderRadius: 12,
    },
    notesText: {
        fontSize: 14,
        color: colors.textPrimary,
        lineHeight: 20,
    },
    aiNoticeCard: {
        backgroundColor: colors.sageGreen + '10',
        flexDirection: 'row',
        padding: 14,
        borderRadius: 12,
        marginBottom: 16,
    },
    aiNoticeText: {
        flex: 1,
        marginLeft: 10,
        fontSize: 13,
        color: colors.textPrimary,
        lineHeight: 18,
    },
    modalButtonsContainer: {
        gap: 12,
    },
    recoveredButton: {
        backgroundColor: colors.sageGreen,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
    },
    recoveredButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
        marginLeft: 8,
    },
    deleteButton: {
        backgroundColor: colors.backgroundLight,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E74C3C',
    },
    deleteButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#E74C3C',
        marginLeft: 8,
    },
    centeredFormModal: {
        backgroundColor: colors.background,
        borderRadius: 20,
        padding: 20,
        width: '90%',
        maxHeight: '75%',
    },
    centeredFormScroll: {
        maxHeight: 450,
    },
    formHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    formTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    formDisclaimerCard: {
        backgroundColor: colors.softPink + '10',
        flexDirection: 'row',
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.softPink + '30',
    },
    formDisclaimerText: {
        flex: 1,
        fontSize: 12,
        color: colors.textPrimary,
        marginLeft: 10,
        lineHeight: 18,
    },
    inputGroup: {
        marginBottom: 16,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    textInput: {
        backgroundColor: colors.backgroundLight,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 12,
        padding: 14,
        fontSize: 16,
        color: colors.textPrimary,
    },
    textArea: {
        height: 100,
        textAlignVertical: 'top',
    },
    severitySelector: {
        flexDirection: 'row',
        gap: 8,
    },
    severityOption: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 10,
        borderWidth: 2,
        alignItems: 'center',
        backgroundColor: colors.backgroundLight,
    },
    severityOptionActive: {
        backgroundColor: colors.background,
    },
    severityOptionText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    submitButton: {
        backgroundColor: colors.sageGreen,
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 10,
    },
    submitButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
    },
    datePickerLeft: { alignSelf: 'flex-start' }
});
