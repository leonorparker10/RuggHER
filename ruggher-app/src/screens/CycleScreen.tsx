// src/screens/CycleScreen.tsx
/**
 * Cycle Tracking Screen - Menstrual cycle monitoring with phase predictions.
 *
 * Features:
 * - Current cycle day and phase display (Menstrual, Follicular, Ovulation, Luteal)
 * - Phase-based energy levels and training recommendations
 * - Calendar modal for logging period days (tap to add/remove)
 * - Predictions for upcoming phases with day counts
 * - Cycle settings configuration (cycle length, period length)
 * - Scientific formula: Ovulation ~14 days before next period
 * - Uses actual logged period length for current phase accuracy
 *
 * Calculations handled by cycleHelpers utility for consistency across app.
 */

import React, { useState, useEffect, useMemo } from 'react';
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
    TouchableWithoutFeedback,
    Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { cycleService } from '../services/api';
import { calculateCyclePhase, calculateActualPeriodLength, getPhaseColor } from '../utils/cycleHelpers';

type Props = {
    navigation: any;
};

export default function CycleScreen({ navigation }: Props) {
    // Modal states
    const [showCalendarModal, setShowCalendarModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);

    // Calendar navigation
    const [currentMonth, setCurrentMonth] = useState(11);
    const [currentYear, setCurrentYear] = useState(2025);

    // Cycle data
    const [loggedPeriodDays, setLoggedPeriodDays] = useState<string[]>([]);
    const [cycleLength, setCycleLength] = useState(28);
    const [periodLength, setPeriodLength] = useState(5);

    // Settings modal temporary values
    const [tempCycleLength, setTempCycleLength] = useState('');
    const [tempPeriodLength, setTempPeriodLength] = useState('');

    // UI states
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);  // Forces recalculation after changes

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];

    /**
     * Load cycle settings and logged period days on mount.
     */
    useEffect(() => {
        loadCycleData();
    }, []);

    /**
     * Fetch cycle configuration and period history from backend.
     */
    const loadCycleData = async () => {
        try {
            setLoading(true);
            const settings = await cycleService.getSettings();
            setCycleLength(settings.cycle_length);
            setPeriodLength(settings.period_length);

            const loggedDays = await cycleService.getLoggedDays();
            // Format dates to match internal date key format (YYYY-M-D)
            const formattedDays = loggedDays.map((day: any) => {
                const [year, month, dayNum] = day.date.split('-');
                return `${year}-${parseInt(month)}-${parseInt(dayNum)}`;
            });
            setLoggedPeriodDays(formattedDays);
        } catch (error) {
            console.error('Error loading cycle data:', error);
            Alert.alert('Error', 'Could not load cycle data');
        } finally {
            setLoading(false);
        }
    };

    const hasLoggedPeriod = loggedPeriodDays.length > 0;

    /**
     * Find FIRST day of most recent period.
     * Scans logged days backwards to find period start (gap >2 days = new period).
     */
    const lastPeriodStart = useMemo(() => {
        if (loggedPeriodDays.length === 0) {
            return new Date();
        }

        const sortedDays = loggedPeriodDays
            .map(d => {
                const [year, month, day] = d.split('-').map(Number);
                return new Date(year, month - 1, day);
            })
            .sort((a, b) => b.getTime() - a.getTime());

        let periodStart = sortedDays[0];

        // Find first day of most recent period by checking for gaps
        for (let i = 0; i < sortedDays.length - 1; i++) {
            const currentDay = sortedDays[i];
            const nextDay = sortedDays[i + 1];
            const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));

            if (daysBetween > 2) {
                periodStart = currentDay;
                break;
            }

            periodStart = nextDay;
        }

        return periodStart;
    }, [loggedPeriodDays, refreshKey]);

    /**
     * Find LAST day of most recent period.
     * Used for predicting next period start date.
     */
    const lastPeriodEnd = useMemo(() => {
        if (loggedPeriodDays.length === 0) {
            return new Date();
        }

        const sortedDays = loggedPeriodDays
            .map(d => {
                const [year, month, day] = d.split('-').map(Number);
                return new Date(year, month - 1, day);
            })
            .sort((a, b) => b.getTime() - a.getTime());

        let periodEnd = sortedDays[0];

        for (let i = 0; i < sortedDays.length - 1; i++) {
            const currentDay = sortedDays[i];
            const nextDay = sortedDays[i + 1];
            const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));

            if (daysBetween > 2) {
                periodEnd = currentDay;
                break;
            }
        }

        return periodEnd;
    }, [loggedPeriodDays, refreshKey]);

    /**
     * Calculate actual logged period length for current cycle.
     * Counts consecutive logged days in most recent period.
     */
    const actualPeriodLength = useMemo(() => {
        if (loggedPeriodDays.length === 0) return periodLength;

        const sortedDays = loggedPeriodDays
            .map(d => {
                const [year, month, day] = d.split('-').map(Number);
                return new Date(year, month - 1, day);
            })
            .sort((a, b) => b.getTime() - a.getTime());

        let count = 1;
        for (let i = 0; i < sortedDays.length - 1; i++) {
            const currentDay = sortedDays[i];
            const nextDay = sortedDays[i + 1];
            const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));

            if (daysBetween > 1) {
                break;
            }
            count++;
        }

        return count;
    }, [loggedPeriodDays, periodLength, refreshKey]);

    /**
     * Calculate current cycle day (1 to cycleLength).
     */
    const currentDay = useMemo(() => {
        if (!hasLoggedPeriod) return 1;
        const today = new Date();
        const daysSinceLastPeriod = Math.floor((today.getTime() - lastPeriodStart.getTime()) / (1000 * 60 * 60 * 24));
        const day = (daysSinceLastPeriod % cycleLength) + 1;
        return day;
    }, [lastPeriodStart, cycleLength, refreshKey, hasLoggedPeriod]);

    /**
     * Determine cycle phase based on cycle day.
     * Uses scientific formula: Ovulation occurs ~14 days before next period.
     */
    const getCurrentPhase = (day: number) => {
        // Use actual logged period length for current phase
        if (day >= 1 && day <= actualPeriodLength) return 'Menstrual';

        // Scientific formula: Ovulation ~14 days before next period
        const ovulationDay = cycleLength - 14;
        const ovulationStart = ovulationDay - 1;
        const ovulationEnd = ovulationDay + 1;

        if (day >= ovulationStart && day <= ovulationEnd) return 'Ovulation';
        if (day > ovulationEnd) return 'Luteal';

        return 'Follicular';
    };

    const currentPhase = useMemo(() => {
        const phase = getCurrentPhase(currentDay);
        return phase;
    }, [currentDay, actualPeriodLength, cycleLength, refreshKey]);

    /**
     * Calculate start days for each phase.
     */
    const phaseStarts = useMemo(() => {
        const menstrualStart = 1;
        const follicularStart = actualPeriodLength + 1;
        const ovulationDay = cycleLength - 14;
        const ovulationStart = ovulationDay - 1;
        const ovulationEnd = ovulationDay + 1;
        const lutealStart = ovulationEnd + 1;

        return {
            menstrualStart,
            follicularStart,
            ovulationStart,
            ovulationDay,
            ovulationEnd,
            lutealStart
        };
    }, [actualPeriodLength, cycleLength]);

    /**
     * Calculate days until target phase (handles cycle wraparound).
     */
    const getDaysUntilPhase = (targetDay: number) => {
        if (currentDay < targetDay) {
            return targetDay - currentDay;
        } else {
            return cycleLength - currentDay + targetDay;
        }
    };

    /**
     * Generate ordered predictions for upcoming phases.
     * Excludes current phase and sorts by days until phase starts.
     */
    const orderedPredictions = useMemo(() => {
        if (!hasLoggedPeriod) return [];

        const daysUntilFollicular = getDaysUntilPhase(phaseStarts.follicularStart);
        const daysUntilOvulation = getDaysUntilPhase(phaseStarts.ovulationDay);
        const daysUntilLuteal = getDaysUntilPhase(phaseStarts.lutealStart);
        const daysUntilPeriod = getDaysUntilPhase(1);

        const predictions = [
            { phase: 'Follicular', days: daysUntilFollicular, color: colors.follicular, icon: 'leaf' },
            { phase: 'Ovulation', days: daysUntilOvulation, color: colors.ovulation, icon: 'flower' },
            { phase: 'Luteal', days: daysUntilLuteal, color: colors.luteal, icon: 'analytics' },
            { phase: 'Menstrual', days: daysUntilPeriod, color: colors.menstrual, icon: 'calendar', label: 'Next Period' },
        ];

        return predictions
            .filter(p => p.phase !== currentPhase && p.days > 0)
            .sort((a, b) => a.days - b.days);
    }, [currentDay, currentPhase, phaseStarts, cycleLength, refreshKey, hasLoggedPeriod]);

    /**
     * Set calendar to current month when opening modal.
     */
    useEffect(() => {
        if (showCalendarModal) {
            const today = new Date();
            setCurrentMonth(today.getMonth());
            setCurrentYear(today.getFullYear());
        }
    }, [showCalendarModal]);

    /**
     * Get logged and predicted period days for specific month.
     * Prediction uses next period start + cycle length.
     */
    const getPeriodDatesForMonth = (year: number, month: number) => {
        const periodDays: number[] = [];
        const predictedDays: number[] = [];
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        if (!hasLoggedPeriod) {
            // Only show logged days if no period history
            for (let day = 1; day <= daysInMonth; day++) {
                const dateKey = `${year}-${month + 1}-${day}`;
                if (loggedPeriodDays.includes(dateKey)) {
                    periodDays.push(day);
                }
            }
            return { periodDays, predictedDays };
        }

        // Calculate next period start date
        const nextPeriodStart = new Date(lastPeriodEnd);
        nextPeriodStart.setDate(nextPeriodStart.getDate() + cycleLength);

        for (let day = 1; day <= daysInMonth; day++) {
            const thisDate = new Date(year, month, day);
            const dateKey = `${year}-${month + 1}-${day}`;

            if (loggedPeriodDays.includes(dateKey)) {
                periodDays.push(day);
            } else if (thisDate >= nextPeriodStart) {
                // Calculate if this day falls within predicted period
                const daysSinceNextPeriodStart = Math.floor(
                    (thisDate.getTime() - nextPeriodStart.getTime()) / (1000 * 60 * 60 * 24)
                );
                const cycleDay = daysSinceNextPeriodStart % cycleLength;

                if (cycleDay < periodLength) {
                    predictedDays.push(day);
                }
            }
        }

        return { periodDays, predictedDays };
    };

    /**
     * Generate calendar grid for current month.
     * Returns array with nulls for empty cells and day objects for actual days.
     */
    const generateCalendar = () => {
        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const { periodDays, predictedDays } = getPeriodDatesForMonth(currentYear, currentMonth);
        const calendar = [];

        // Add empty cells for days before month starts
        for (let i = 0; i < firstDay; i++) {
            calendar.push(null);
        }

        // Add day cells
        const today = new Date();
        for (let day = 1; day <= daysInMonth; day++) {
            const isToday = currentYear === today.getFullYear() &&
                currentMonth === today.getMonth() &&
                day === today.getDate();
            calendar.push({
                day,
                isPeriod: periodDays.includes(day),
                isPredicted: predictedDays.includes(day),
                isToday,
            });
        }
        return calendar;
    };

    const calendarDays = generateCalendar();

    /**
     * Navigate to previous month in calendar.
     */
    const handlePreviousMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11);
            setCurrentYear(currentYear - 1);
        } else {
            setCurrentMonth(currentMonth - 1);
        }
    };

    /**
     * Navigate to next month in calendar.
     */
    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0);
            setCurrentYear(currentYear + 1);
        } else {
            setCurrentMonth(currentMonth + 1);
        }
    };

    /**
     * Toggle period day on/off when tapping calendar date.
     * Adds or removes day from logged period days.
     */
    const handleDayPress = async (day: number) => {
        const dateKey = `${currentYear}-${currentMonth + 1}-${day}`;
        const backendDateKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        try {
            if (loggedPeriodDays.includes(dateKey)) {
                await cycleService.deletePeriodDay(backendDateKey);
                const updatedDays = loggedPeriodDays.filter(d => d !== dateKey);
                setLoggedPeriodDays(updatedDays);
            } else {
                await cycleService.logPeriodDay(backendDateKey);
                const updatedDays = [...loggedPeriodDays, dateKey];
                setLoggedPeriodDays(updatedDays);
            }
        } catch (error) {
            console.error('Error toggling period day:', error);
            Alert.alert('Error', 'Could not update period day');
        }
    };

    /**
     * Close calendar and trigger recalculation of cycle data.
     */
    const handleCloseCalendar = () => {
        setShowCalendarModal(false);
        setRefreshKey(prev => prev + 1);
    };

    /**
     * Open settings modal with current values.
     */
    const handleOpenSettings = () => {
        setTempCycleLength(cycleLength.toString());
        setTempPeriodLength(periodLength.toString());
        setShowSettingsModal(true);
    };

    /**
     * Validate and save cycle settings.
     * Checks for valid ranges and logical consistency.
     */
    const handleSaveSettings = async () => {
        const newCycleLength = parseInt(tempCycleLength);
        const newPeriodLength = parseInt(tempPeriodLength);

        // Validate cycle length (typical range: 21-35 days)
        if (isNaN(newCycleLength) || newCycleLength < 21 || newCycleLength > 35) {
            Alert.alert('Invalid Cycle Length', 'Cycle length must be between 21 and 35 days');
            return;
        }

        // Validate period length (typical range: 2-10 days)
        if (isNaN(newPeriodLength) || newPeriodLength < 2 || newPeriodLength > 10) {
            Alert.alert('Invalid Period Length', 'Period length must be between 2 and 10 days');
            return;
        }

        // Ensure period length is shorter than cycle length
        if (newPeriodLength >= newCycleLength) {
            Alert.alert('Invalid Values', 'Period length must be shorter than cycle length');
            return;
        }

        try {
            Keyboard.dismiss();
            await cycleService.updateSettings(newCycleLength, newPeriodLength);
            setCycleLength(newCycleLength);
            setPeriodLength(newPeriodLength);
            setShowSettingsModal(false);
            setRefreshKey(prev => prev + 1);
            Alert.alert('Settings Saved', 'Your cycle settings have been updated');
        } catch (error) {
            console.error('Error saving settings:', error);
            Alert.alert('Error', 'Could not save settings');
        }
    };

    // Loading state
    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
                <Text style={{ marginTop: 12, color: colors.textSecondary }}>Loading cycle data...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Cycle Tracking</Text>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} key={refreshKey}>
                {/* Current Cycle Day Circle */}
                <View style={styles.circleCard}>
                    <TouchableOpacity style={styles.settingsIconButton} onPress={handleOpenSettings}>
                        <Ionicons name="pencil-outline" size={26} color={colors.textSecondary} />
                    </TouchableOpacity>

                    <View style={styles.circleContainer}>
                        <View style={[styles.solidCircle, { backgroundColor: getPhaseColor(currentPhase, colors) }]} />
                        <View style={styles.circleInner}>
                            <Text style={styles.dayNumber}>Day {currentDay}</Text>
                            <Text style={styles.daySubtext}>of {cycleLength}</Text>
                            <Text style={styles.phaseText}>{currentPhase}</Text>
                        </View>
                    </View>

                    <TouchableOpacity onPress={() => setShowCalendarModal(true)}>
                        <Text style={styles.viewCalendarText}>View Calendar</Text>
                    </TouchableOpacity>
                </View>

                {/* Predictions Card */}
                {hasLoggedPeriod && (
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Predictions</Text>
                        {orderedPredictions.map((prediction, index) => (
                            <View key={index} style={[styles.predictionItem, { backgroundColor: prediction.color }]}>
                                <Ionicons name={prediction.icon as any} size={24} color={colors.background} />
                                <Text style={styles.predictionText}>
                                    {prediction.label || `${prediction.phase} Phase`}
                                </Text>
                                <Text style={styles.predictionDays}>in {prediction.days} days</Text>
                            </View>
                        ))}
                    </View>
                )}

                {/* Get Started Card (shown when no period logged) */}
                {!hasLoggedPeriod && (
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Get Started</Text>
                        <Text style={styles.noPeriodText}>
                            Tap "View Calendar" to log your period days. Once you log your first period, we'll show you personalised predictions and phase information!
                        </Text>
                    </View>
                )}

                {/* Phase Information Card */}
                <View style={styles.card}>
                    <View style={styles.phaseHeader}>
                        <Text style={styles.cardTitle}>{currentPhase} Phase</Text>
                        <View style={styles.energyBadge}>
                            <Text style={styles.energyBadgeText}>High Energy</Text>
                        </View>
                    </View>

                    <Text style={styles.sectionTitle}>What to expect:</Text>
                    <View style={styles.bulletList}>
                        <Text style={styles.bulletItem}>✓ Increased energy and stamina</Text>
                        <Text style={styles.bulletItem}>✓ Better mood and motivation</Text>
                        <Text style={styles.bulletItem}>✓ Improved strength capacity</Text>
                        <Text style={styles.bulletItem}>✓ Enhanced recovery</Text>
                    </View>

                    <Text style={styles.sectionTitle}>Training recommendations:</Text>
                    <View style={styles.bulletList}>
                        <Text style={styles.bulletItem}>• Focus on high-intensity workouts</Text>
                        <Text style={styles.bulletItem}>• Ideal time for strength training</Text>
                        <Text style={styles.bulletItem}>• Push for personal records</Text>
                        <Text style={styles.bulletItem}>• Increase training volume</Text>
                    </View>
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Calendar Modal */}
            <Modal visible={showCalendarModal} transparent animationType="fade" onRequestClose={handleCloseCalendar}>
                <View style={styles.centredModalOverlay}>
                    <View style={styles.calendarModalCentred}>
                        <View style={styles.calendarModalHeader}>
                            <View style={styles.monthNavigation}>
                                <TouchableOpacity onPress={handlePreviousMonth} style={styles.arrowButton}>
                                    <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
                                </TouchableOpacity>
                                <Text style={styles.calendarModalTitle}>{monthNames[currentMonth]} {currentYear}</Text>
                                <TouchableOpacity onPress={handleNextMonth} style={styles.arrowButton}>
                                    <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
                                </TouchableOpacity>
                            </View>
                            <TouchableOpacity style={styles.closeButton} onPress={handleCloseCalendar}>
                                <Ionicons name="close-circle" size={28} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.calendarInstructions}>Tap days to log your period</Text>

                        <View style={styles.weekdaysHeader}>
                            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                                <Text key={day} style={styles.weekdayLabel}>{day}</Text>
                            ))}
                        </View>

                        <ScrollView style={styles.calendarScrollView}>
                            <View style={styles.calendarGrid}>
                                {calendarDays.map((item, index) => (
                                    <View key={index} style={styles.calendarCell}>
                                        {item && (
                                            <TouchableOpacity
                                                onPress={() => handleDayPress(item.day)}
                                                style={[
                                                    styles.dayCircle,
                                                    item.isPeriod && styles.periodDay,
                                                    item.isToday && styles.todayCircle,
                                                    item.isPredicted && styles.predictedDay,
                                                ]}
                                            >
                                                <Text style={[
                                                    styles.calendarDayText,
                                                    item.isToday && styles.todayText,
                                                    item.isPeriod && styles.periodDayText,
                                                ]}>
                                                    {item.day}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                ))}
                            </View>

                            <View style={styles.calendarLegendContainer}>
                                <View style={styles.calendarLegendItem}>
                                    <View style={[styles.legendDot, { backgroundColor: colors.menstrual }]} />
                                    <Text style={styles.legendText}>Period</Text>
                                </View>
                                {hasLoggedPeriod && (
                                    <View style={styles.calendarLegendItem}>
                                        <View style={styles.predictedLegendDot} />
                                        <Text style={styles.legendText}>Predicted</Text>
                                    </View>
                                )}
                                <View style={styles.calendarLegendItem}>
                                    <View style={styles.todayLegendDot} />
                                    <Text style={styles.legendText}>Today</Text>
                                </View>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Settings Modal */}
            <Modal visible={showSettingsModal} transparent animationType="fade" onRequestClose={() => setShowSettingsModal(false)}>
                <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
                    <View style={styles.centredModalOverlay}>
                        <TouchableWithoutFeedback onPress={() => {}}>
                            <View style={styles.settingsModal}>
                                <View style={styles.settingsHeader}>
                                    <Text style={styles.settingsTitle}>Cycle Settings</Text>
                                    <TouchableOpacity onPress={() => { Keyboard.dismiss(); setShowSettingsModal(false); }}>
                                        <Ionicons name="close-circle" size={28} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.settingsContent}>
                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Average Cycle Length (days)</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            value={tempCycleLength}
                                            onChangeText={setTempCycleLength}
                                            keyboardType="numeric"
                                            placeholder="Enter cycle length (21-35)"
                                            placeholderTextColor={colors.textSecondary}
                                            returnKeyType="done"
                                            onSubmitEditing={() => Keyboard.dismiss()}
                                        />
                                        <Text style={styles.inputHint}>Typical range: 21-35 days</Text>
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Average Period Length (days)</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            value={tempPeriodLength}
                                            onChangeText={setTempPeriodLength}
                                            keyboardType="numeric"
                                            placeholder="Enter period length (2-10)"
                                            placeholderTextColor={colors.textSecondary}
                                            returnKeyType="done"
                                            onSubmitEditing={() => Keyboard.dismiss()}
                                        />
                                        <Text style={styles.inputHint}>Typical range: 2-10 days</Text>
                                    </View>

                                    <TouchableOpacity style={styles.saveButton} onPress={handleSaveSettings}>
                                        <Text style={styles.saveButtonText}>Save Settings</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.backgroundLight },
    header: { backgroundColor: colors.background, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
    headerTitle: { fontSize: 24, fontWeight: 'bold', color: colors.black },
    scrollView: { flex: 1 },
    circleCard: { backgroundColor: colors.background, margin: 16, marginTop: 20, padding: 24, borderRadius: 16, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2, position: 'relative' },
    settingsIconButton: { position: 'absolute', top: 16, right: 16, width: 40, height: 40, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
    circleContainer: { width: 220, height: 220, marginBottom: 20, justifyContent: 'center', alignItems: 'center' },
    solidCircle: { width: 220, height: 220, borderRadius: 110, position: 'absolute' },
    circleInner: { width: 180, height: 180, borderRadius: 90, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
    dayNumber: { fontSize: 36, fontWeight: 'bold', color: colors.black },
    daySubtext: { fontSize: 12, color: colors.textSecondary, marginBottom: 4 },
    phaseText: { fontSize: 16, fontWeight: '600', color: colors.black },
    viewCalendarText: { fontSize: 16, fontWeight: '600', color: colors.sageGreen, textAlign: 'center' },
    card: { backgroundColor: colors.background, marginHorizontal: 16, marginBottom: 16, padding: 20, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    cardTitle: { fontSize: 18, fontWeight: 'bold', color: colors.oliveGreen, marginBottom: 16 },
    noPeriodText: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
    predictionItem: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 12, marginBottom: 12 },
    predictionText: { fontSize: 16, fontWeight: '600', color: colors.background, flex: 1, marginLeft: 12 },
    predictionDays: { fontSize: 14, color: colors.background, fontWeight: '600' },
    phaseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 },
    energyBadge: { backgroundColor: colors.softPink, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
    energyBadgeText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
    sectionTitle: { fontSize: 16, fontWeight: '600', color: colors.black, marginTop: 16, marginBottom: 8 },
    bulletList: { marginBottom: 8 },
    bulletItem: { fontSize: 14, color: colors.textSecondary, lineHeight: 22, marginBottom: 4 },
    centredModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    calendarModalCentred: { backgroundColor: colors.background, borderRadius: 20, width: '90%', maxHeight: '80%', overflow: 'hidden' },
    calendarModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
    monthNavigation: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    arrowButton: { padding: 4 },
    calendarModalTitle: { fontSize: 20, fontWeight: 'bold', color: colors.textPrimary, marginHorizontal: 16, flex: 1, textAlign: 'center' },
    closeButton: { padding: 4, marginLeft: 8 },
    calendarInstructions: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', paddingVertical: 12, fontStyle: 'italic' },
    calendarScrollView: { maxHeight: 500 },
    weekdaysHeader: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 16, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
    weekdayLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, width: '14%', textAlign: 'center' },
    calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingTop: 8 },
    calendarCell: { width: '14.28%', aspectRatio: 1, padding: 4, alignItems: 'center', justifyContent: 'center' },
    dayCircle: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
    periodDay: { backgroundColor: colors.menstrual },
    predictedDay: { borderWidth: 2, borderColor: colors.menstrual, borderStyle: 'dashed', backgroundColor: 'transparent' },
    todayCircle: { borderWidth: 2, borderColor: colors.black },
    calendarDayText: { fontSize: 14, color: colors.textPrimary },
    periodDayText: { color: colors.background, fontWeight: '600' },
    todayText: { fontWeight: 'bold' },
    calendarLegendContainer: { flexDirection: 'row', justifyContent: 'space-around', padding: 20, borderTopWidth: 1, borderTopColor: colors.lightGray, marginTop: 16 },
    calendarLegendItem: { flexDirection: 'row', alignItems: 'center' },
    legendDot: { width: 16, height: 16, borderRadius: 8, marginRight: 8 },
    legendText: { fontSize: 14, color: colors.textPrimary },
    predictedLegendDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.menstrual, borderStyle: 'dashed', marginRight: 8 },
    todayLegendDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.black, marginRight: 8 },
    settingsModal: { backgroundColor: colors.background, borderRadius: 20, width: '85%', overflow: 'hidden' },
    settingsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
    settingsTitle: { fontSize: 22, fontWeight: 'bold', color: colors.textPrimary },
    settingsContent: { padding: 20 },
    inputGroup: { marginBottom: 20 },
    inputLabel: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, marginBottom: 8 },
    textInput: { backgroundColor: colors.backgroundLight, borderWidth: 1, borderColor: colors.lightGray, borderRadius: 12, padding: 14, paddingHorizontal: 18, fontSize: 16, color: colors.textPrimary },
    inputHint: { fontSize: 12, color: colors.textSecondary, marginTop: 6, fontStyle: 'italic' },
    saveButton: { backgroundColor: colors.sageGreen, padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 10 },
    saveButtonText: { fontSize: 16, fontWeight: '600', color: colors.background },
});