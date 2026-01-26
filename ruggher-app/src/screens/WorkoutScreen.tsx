// src/screens/WorkoutScreen.tsx
/**
 * Workout Screen - Weekly calendar with workout logging and rugby event scheduling.
 *
 * Features:
 * - Weekly calendar view (Monday-Sunday format)
 * - Week navigation (previous/next with offset)
 * - Cycle phase integration (colour-coded by phase)
 * - Workout logging: Runs (distance, time, pace) and Gym (exercises, sets, reps, weight)
 * - Rugby event scheduling: Training sessions and matches
 * - Workout status: Completed, skipped, or pending
 * - Rugby event status: Active or cancelled
 *
 * Calendar Display:
 * - Each day shows: date, day name, cycle phase, workouts, rugby events
 * - Visual indicators: phase colour bar, rugby icons, workout completion badges
 * - Tap day to view details and log workouts
 *
 * Workout Types:
 * - Run: Distance (km), duration (HH:MM:SS), pace (auto-calculated), notes
 * - Gym: Multiple exercises, each with sets (reps + weight), notes
 *
 * Rugby Events:
 * - Training: Date, time, location
 * - Match: Date, time, location, opponent
 *
 * Date Formats: DD/MM/YYYY for user input, YYYY-MM-DD for API/database.
 * Main tab in bottom navigation.
 */

import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { workoutService, cycleService } from '../services/api';
import { useFocusEffect } from '@react-navigation/native';

type Workout = {
    id: number;
    date: string;
    type: string;
    distance?: number;
    duration?: string;
    pace?: string;
    exercises?: any[];
    notes?: string;
    is_completed: boolean;
    is_skipped: boolean;
};

type RugbyEvent = {
    id: number;
    date: string;
    type: string;
    time?: string;
    location?: string;
    opponent?: string;
    is_skipped: boolean;
};

type WorkoutDay = {
    date: string;
    dayName: string;
    dayShort: string;
    phase: string;
    phaseColor: string;
    workouts: Workout[];
    rugbyEvents: RugbyEvent[];
};

type GymSet = {
    reps: string;
    weight: string;
};

type GymExercise = {
    name: string;
    sets: GymSet[];
};

export default function WorkoutScreen() {
    // Calendar states
    const [loading, setLoading] = useState(true);
    const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, -1 = last week, +1 = next week
    const [weekData, setWeekData] = useState<WorkoutDay[]>([]);
    const [selectedDay, setSelectedDay] = useState<WorkoutDay | null>(null);

    // Modal visibility states
    const [modalVisible, setModalVisible] = useState(false);
    const [rugbyModalVisible, setRugbyModalVisible] = useState(false);
    const [logWorkoutModalVisible, setLogWorkoutModalVisible] = useState(false);
    const [workoutTypeSelection, setWorkoutTypeSelection] = useState(false);

    const [selectedWorkoutType, setSelectedWorkoutType] = useState<'Run' | 'Gym' | null>(null);

    // Rugby event form states
    const [rugbyEventType, setRugbyEventType] = useState<'Training' | 'Match'>('Training');
    const [rugbyDate, setRugbyDate] = useState('');
    const [rugbyTime, setRugbyTime] = useState('');
    const [rugbyLocation, setRugbyLocation] = useState('');
    const [rugbyOpponent, setRugbyOpponent] = useState('');

    // Run logging form states
    const [runDistance, setRunDistance] = useState('');
    const [runDuration, setRunDuration] = useState('');
    const [runNotes, setRunNotes] = useState('');

    // Gym logging form states
    const [gymExercises, setGymExercises] = useState<GymExercise[]>([
        { name: '', sets: [{ reps: '', weight: '' }] }
    ]);
    const [gymNotes, setGymNotes] = useState('');

    /**
     * Reload week data when screen gains focus or week offset changes.
     */
    useFocusEffect(
        React.useCallback(() => {
            loadWeekData();
        }, [weekOffset])
    );

    /**
     * Load week data: workouts, rugby events, and cycle phases.
     * Generates Monday-Sunday week based on weekOffset.
     */
    const loadWeekData = async () => {
        try {
            setLoading(true);

            // Generate week dates (Monday-Sunday)
            const today = new Date();
            const weekStart = new Date(today);

            // Convert to Monday-based week: Monday=0, Tuesday=1, ..., Sunday=6
            const dayFromMonday = (weekStart.getDay() + 6) % 7;
            weekStart.setDate(weekStart.getDate() - dayFromMonday + (weekOffset * 7));

            const dates: Date[] = [];
            for (let i = 0; i < 7; i++) {
                const date = new Date(weekStart);
                date.setDate(date.getDate() + i);
                dates.push(date);
            }

            // Fetch workouts and rugby events for this week
            const startDate = dates[0].toISOString().split('T')[0];
            const endDate = dates[6].toISOString().split('T')[0];

            const [workouts, rugbyEvents, settings, loggedDays] = await Promise.all([
                workoutService.getWorkouts(startDate, endDate),
                workoutService.getRugbyEvents(startDate, endDate),
                cycleService.getSettings(),
                cycleService.getLoggedDays(),
            ]);

            // Calculate cycle phases for all dates in week
            const cyclePhases = calculateCyclePhases(loggedDays, settings);

            // Build week data structure (Monday-Sunday)
            const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
            const dayShorts = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

            const weekDays: WorkoutDay[] = dates.map((date, index) => {
                const dateStr = date.toISOString().split('T')[0];

                const dayWorkouts = workouts.filter((w: Workout) => w.date === dateStr);
                const dayEvents = rugbyEvents.filter((e: RugbyEvent) => e.date === dateStr);

                const phaseInfo = cyclePhases[dateStr] || { phase: 'Unknown', phaseColor: colors.textSecondary };

                return {
                    date: dateStr,
                    dayName: dayNames[index],
                    dayShort: dayShorts[index],
                    phase: phaseInfo.phase,
                    phaseColor: phaseInfo.phaseColor,
                    workouts: dayWorkouts,
                    rugbyEvents: dayEvents,
                };
            });

            setWeekData(weekDays);
        } catch (error) {
            console.error('Error loading week data:', error);
            Alert.alert('Error', 'Failed to load workout data');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Calculate cycle phases for all dates based on logged period days.
     *
     * Logic:
     * 1. Find most recent period start (first day after gap >2 days)
     * 2. Calculate actual period length (consecutive logged days)
     * 3. Determine phases: Menstrual, Follicular, Ovulation, Luteal
     * 4. Ovulation occurs ~14 days before next period (cycle midpoint)
     *
     * @returns Object mapping date strings to {phase, phaseColor}
     */
    const calculateCyclePhases = (loggedDays: any[], settings: any) => {
        const phases: any = {};

        if (loggedDays.length === 0) {
            return phases;
        }

        // Format logged days as Date objects
        const formattedDays = loggedDays.map((day: any) => {
            const [year, month, dayNum] = day.date.split('-');
            return new Date(year, parseInt(month) - 1, parseInt(dayNum));
        }).sort((a, b) => b.getTime() - a.getTime());

        // Find most recent period start (gap >2 days indicates new period)
        let periodStart = formattedDays[0];
        for (let i = 0; i < formattedDays.length - 1; i++) {
            const currentDay = formattedDays[i];
            const nextDay = formattedDays[i + 1];
            const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));
            if (daysBetween > 2) {
                periodStart = currentDay;
                break;
            }
            periodStart = nextDay;
        }

        // Calculate actual period length (consecutive logged days)
        let periodLength = 1;
        for (let i = 0; i < formattedDays.length - 1; i++) {
            const currentDay = formattedDays[i];
            const nextDay = formattedDays[i + 1];
            const daysBetween = Math.floor((currentDay.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24));
            if (daysBetween > 1) break;
            periodLength++;
        }

        // Generate phases for all dates (±30 days from period start)
        const cycleLength = settings.cycle_length;
        const ovulationDay = Math.floor(cycleLength / 2);

        for (let i = -30; i < 60; i++) {
            const date = new Date(periodStart);
            date.setDate(date.getDate() + i);
            const dateStr = date.toISOString().split('T')[0];

            const daysSince = i;
            const currentDay = ((daysSince % cycleLength) + cycleLength) % cycleLength + 1;

            let phase = '';
            let phaseColor = '';

            // Determine phase based on day in cycle
            if (currentDay >= 1 && currentDay <= periodLength) {
                phase = 'Menstrual';
                phaseColor = colors.menstrual;
            } else if (currentDay === ovulationDay) {
                phase = 'Ovulation';
                phaseColor = colors.ovulation;
            } else if (currentDay > periodLength && currentDay < ovulationDay) {
                phase = 'Follicular';
                phaseColor = colors.follicular;
            } else {
                phase = 'Luteal';
                phaseColor = colors.luteal;
            }

            phases[dateStr] = { phase, phaseColor };
        }

        return phases;
    };

    /**
     * Format week range as "Mon DD - Mon DD".
     */
    const getWeekRange = () => {
        if (weekData.length === 0) return '';
        const startDate = new Date(weekData[0].date);
        const endDate = new Date(weekData[6].date);

        const formatDate = (date: Date) => {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            return `${months[date.getMonth()]} ${date.getDate()}`;
        };

        return `${formatDate(startDate)} - ${formatDate(endDate)}`;
    };

    /**
     * Format date input as DD/MM/YYYY (auto-inserts slashes).
     */
    const handleDateChange = (text: string) => {
        const cleaned = text.replace(/\D/g, '');
        let formatted = '';
        if (cleaned.length > 0) {
            formatted = cleaned.substring(0, 2);
            if (cleaned.length >= 3) {
                formatted += '/' + cleaned.substring(2, 4);
            }
            if (cleaned.length >= 5) {
                formatted += '/' + cleaned.substring(4, 8);
            }
        }
        setRugbyDate(formatted);
    };

    /**
     * Format time input as HH:MM (auto-inserts colon).
     */
    const handleTimeChange = (text: string) => {
        const cleaned = text.replace(/\D/g, '');
        let formatted = '';
        if (cleaned.length > 0) {
            formatted = cleaned.substring(0, 2);
            if (cleaned.length >= 3) {
                formatted += ':' + cleaned.substring(2, 4);
            }
        }
        setRugbyTime(formatted);
    };

    /**
     * Format run time input as HH:MM:SS (auto-inserts colons).
     */
    const handleRunTimeChange = (text: string) => {
        const cleaned = text.replace(/\D/g, '');
        let formatted = '';
        if (cleaned.length > 0) {
            formatted = cleaned.substring(0, 2);
            if (cleaned.length >= 3) {
                formatted += ':' + cleaned.substring(2, 4);
            }
            if (cleaned.length >= 5) {
                formatted += ':' + cleaned.substring(4, 6);
            }
        }
        setRunDuration(formatted);
    };

    /**
     * Convert ISO date (YYYY-MM-DD) to DD/MM/YYYY for display.
     */
    const formatDateToDDMMYYYY = (isoDate: string): string => {
        const date = new Date(isoDate);
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    /**
     * Open day detail modal showing workouts and rugby events.
     */
    const handleDayPress = (day: WorkoutDay) => {
        setSelectedDay(day);
        setModalVisible(true);
    };

    /**
     * Close day modal and open workout type selection.
     */
    const handleOpenLogWorkout = () => {
        setModalVisible(false);
        setWorkoutTypeSelection(true);
    };

    /**
     * Select workout type (Run/Gym) and open respective logging form.
     */
    const handleSelectWorkoutType = (type: 'Run' | 'Gym') => {
        setSelectedWorkoutType(type);
        setWorkoutTypeSelection(false);
        setLogWorkoutModalVisible(true);
    };

    /**
     * Add rugby event (training or match) to calendar.
     * Validates date format before submission.
     */
    const handleAddRugbyEvent = async () => {
        if (!rugbyDate || rugbyDate.length !== 10) {
            Alert.alert('Error', 'Please enter a complete date (DD/MM/YYYY)');
            return;
        }

        try {
            await workoutService.addRugbyEvent(
                rugbyDate,
                rugbyEventType,
                rugbyTime,
                rugbyLocation,
                rugbyEventType === 'Match' ? rugbyOpponent : undefined
            );

            Alert.alert('Success', `${rugbyEventType} added successfully!`);
            setRugbyModalVisible(false);
            setRugbyDate('');
            setRugbyTime('');
            setRugbyLocation('');
            setRugbyOpponent('');
            loadWeekData();
        } catch (error) {
            console.error('Error adding rugby event:', error);
            Alert.alert('Error', 'Failed to add rugby event');
        }
    };

    /**
     * Log run workout with automatic pace calculation.
     * Converts HH:MM to HH:MM:SS for backend.
     */
    const handleLogRun = async () => {
        if (!runDistance || !runDuration) {
            Alert.alert('Error', 'Please enter distance and time');
            return;
        }

        if (!selectedDay) return;

        try {
            const dateFormatted = formatDateToDDMMYYYY(selectedDay.date);

            // Convert HH:MM to HH:MM:SS for backend
            const durationFormatted = runDuration.includes(':') && runDuration.split(':').length === 2
                ? `${runDuration}:00`
                : runDuration;

            const result = await workoutService.logRun(
                dateFormatted,
                parseFloat(runDistance),
                durationFormatted,
                runNotes
            );

            Alert.alert('Success', `Run logged successfully! 🏃‍♀️\n\nPace: ${result.pace}`);
            setLogWorkoutModalVisible(false);
            setRunDistance('');
            setRunDuration('');
            setRunNotes('');
            setSelectedWorkoutType(null);
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error logging run:', error);
            Alert.alert('Error', 'Failed to log run');
        }
    };

    /**
     * Log gym workout with exercises, sets, reps, and weight.
     * Filters out empty exercises before submission.
     */
    const handleLogGym = async () => {
        if (!selectedDay) return;

        const validExercises = gymExercises.filter(ex => ex.name.trim() !== '');
        if (validExercises.length === 0) {
            Alert.alert('Error', 'Please add at least one exercise');
            return;
        }

        try {
            const dateFormatted = formatDateToDDMMYYYY(selectedDay.date);
            await workoutService.logGym(dateFormatted, validExercises, gymNotes);

            Alert.alert('Success', 'Gym session logged successfully! 💪');
            setLogWorkoutModalVisible(false);
            setGymExercises([{ name: '', sets: [{ reps: '', weight: '' }] }]);
            setGymNotes('');
            setSelectedWorkoutType(null);
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error logging gym:', error);
            Alert.alert('Error', 'Failed to log gym session');
        }
    };

    /**
     * Add new exercise to gym workout form.
     */
    const addGymExercise = () => {
        setGymExercises([...gymExercises, { name: '', sets: [{ reps: '', weight: '' }] }]);
    };

    /**
     * Remove exercise from gym workout form.
     */
    const removeGymExercise = (index: number) => {
        const newExercises = gymExercises.filter((_, i) => i !== index);
        setGymExercises(newExercises);
    };

    /**
     * Update exercise name in gym workout form.
     */
    const updateGymExerciseName = (exerciseIndex: number, name: string) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].name = name;
        setGymExercises(newExercises);
    };

    /**
     * Add new set to exercise.
     */
    const addSet = (exerciseIndex: number) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].sets.push({ reps: '', weight: '' });
        setGymExercises(newExercises);
    };

    /**
     * Remove set from exercise (minimum 1 set required).
     */
    const removeSet = (exerciseIndex: number, setIndex: number) => {
        const newExercises = [...gymExercises];
        if (newExercises[exerciseIndex].sets.length > 1) {
            newExercises[exerciseIndex].sets = newExercises[exerciseIndex].sets.filter((_, i) => i !== setIndex);
            setGymExercises(newExercises);
        }
    };

    /**
     * Update set reps or weight.
     */
    const updateSet = (exerciseIndex: number, setIndex: number, field: 'reps' | 'weight', value: string) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].sets[setIndex][field] = value;
        setGymExercises(newExercises);
    };

    /**
     * Mark workout as complete (not currently used in UI).
     */
    const handleMarkComplete = async (workoutId: number) => {
        try {
            await workoutService.completeWorkout(workoutId);
            Alert.alert('Great job!', 'Workout marked as complete 💪');
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error completing workout:', error);
            Alert.alert('Error', 'Failed to mark workout as complete');
        }
    };

    /**
     * Skip workout (marks as skipped, triggers AI adaptation message).
     */
    const handleSkipWorkout = async (workoutId: number) => {
        try {
            const result = await workoutService.skipWorkout(workoutId);
            Alert.alert('Workout Skipped', result.message);
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error skipping workout:', error);
            Alert.alert('Error', 'Failed to skip workout');
        }
    };

    /**
     * Delete workout with confirmation.
     */
    const handleDeleteWorkout = async (workoutId: number, workoutType: string) => {
        Alert.alert(
            'Delete Workout',
            `Are you sure you want to delete this ${workoutType}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await workoutService.deleteWorkout(workoutId);
                            Alert.alert('Deleted', 'Workout deleted successfully');
                            setModalVisible(false);
                            loadWeekData();
                        } catch (error) {
                            console.error('Error deleting workout:', error);
                            Alert.alert('Error', 'Failed to delete workout');
                        }
                    }
                }
            ]
        );
    };

    /**
     * Cancel rugby event (marks as skipped, triggers AI adaptation message).
     */
    const handleSkipRugbyEvent = async (eventId: number, eventType: string) => {
        try {
            const result = await workoutService.skipRugbyEvent(eventId);
            Alert.alert(`${eventType} Cancelled`, result.message);
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error skipping rugby event:', error);
            Alert.alert('Error', 'Failed to cancel rugby event');
        }
    };

    /**
     * Delete rugby event with confirmation.
     */
    const handleDeleteRugbyEvent = async (eventId: number, eventType: string) => {
        Alert.alert(
            'Delete Rugby Event',
            `Are you sure you want to delete this ${eventType}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await workoutService.deleteRugbyEvent(eventId);
                            Alert.alert('Deleted', 'Rugby event deleted successfully');
                            setModalVisible(false);
                            loadWeekData();
                        } catch (error) {
                            console.error('Error deleting rugby event:', error);
                            Alert.alert('Error', 'Failed to delete rugby event');
                        }
                    }
                }
            ]
        );
    };

    /**
     * Navigate to previous week.
     */
    const handlePreviousWeek = () => {
        setWeekOffset(weekOffset - 1);
    };

    /**
     * Navigate to next week.
     */
    const handleNextWeek = () => {
        setWeekOffset(weekOffset + 1);
    };

    // Loading state
    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Workout Calendar</Text>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Week Navigation (chevrons + date range) */}
                <View style={styles.weekNavigation}>
                    <TouchableOpacity style={styles.navButton} onPress={handlePreviousWeek}>
                        <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
                    </TouchableOpacity>
                    <Text style={styles.weekRange}>{getWeekRange()}</Text>
                    <TouchableOpacity style={styles.navButton} onPress={handleNextWeek}>
                        <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
                    </TouchableOpacity>
                </View>

                {/* Add Rugby Event Button */}
                <View style={styles.addRugbyContainer}>
                    <TouchableOpacity
                        style={styles.addRugbyButton}
                        onPress={() => setRugbyModalVisible(true)}
                    >
                        <Ionicons name="american-football" size={20} color={colors.black} />
                        <Text style={styles.addRugbyText}>Add Rugby Event</Text>
                    </TouchableOpacity>
                </View>

                {/* Week Days List */}
                <View style={styles.daysSection}>
                    <Text style={styles.sectionTitle}>THIS WEEK</Text>

                    {weekData.map((day, index) => (
                        <TouchableOpacity
                            key={index}
                            style={styles.dayCard}
                            onPress={() => handleDayPress(day)}
                            activeOpacity={0.7}
                        >
                            {/* Left: Date, rugby icons, phase bar */}
                            <View style={styles.dayLeft}>
                                <Text style={styles.dayNameText}>{day.dayShort}</Text>
                                <Text style={styles.dateNumberText}>
                                    {new Date(day.date).getDate()}
                                </Text>

                                {/* Rugby event icons */}
                                {day.rugbyEvents.length > 0 && (
                                    <View style={styles.rugbyIconContainer}>
                                        {day.rugbyEvents.map((event, idx) => (
                                            <Ionicons
                                                key={idx}
                                                name={event.is_skipped ? "close-circle" : "american-football"}
                                                size={16}
                                                color={event.is_skipped ? "#E74C3C" : colors.softPink}
                                            />
                                        ))}
                                    </View>
                                )}

                                {/* Cycle phase colour bar */}
                                <View style={[styles.phaseBar, { backgroundColor: day.phaseColor }]} />
                            </View>

                            {/* Middle: Day name, events, workouts, phase */}
                            <View style={styles.dayMiddle}>
                                <Text style={styles.dayTitle}>{day.dayName}</Text>

                                {/* Rugby events brief */}
                                {day.rugbyEvents.length > 0 && (
                                    <View style={styles.rugbyEventsList}>
                                        {day.rugbyEvents.map((event, idx) => (
                                            <View key={idx} style={styles.rugbyEventBrief}>
                                                <Ionicons
                                                    name={event.is_skipped ? "close-circle" : "american-football"}
                                                    size={14}
                                                    color={event.is_skipped ? "#E74C3C" : colors.softPink}
                                                />
                                                <Text style={[
                                                    styles.rugbyEventText,
                                                    event.is_skipped && styles.rugbyEventTextSkipped
                                                ]}>
                                                    {event.type} - {event.time} {event.is_skipped && '(Cancelled)'}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {/* Workouts brief */}
                                {day.workouts.length > 0 ? (
                                    <View style={styles.workoutsList}>
                                        {day.workouts.map((workout, idx) => (
                                            <View key={idx} style={styles.workoutBrief}>
                                                <Ionicons name="fitness" size={14} color={colors.sageGreen} />
                                                <Text style={styles.workoutTypeText}>
                                                    {workout.type === 'run' ? 'Run' : 'Gym'} - {workout.distance ? `${workout.distance}km` : 'Logged'}
                                                </Text>
                                                {workout.is_completed && (
                                                    <Ionicons name="checkmark-circle" size={16} color={colors.sageGreen} />
                                                )}
                                                {workout.is_skipped && (
                                                    <Ionicons name="close-circle" size={16} color="#E74C3C" />
                                                )}
                                            </View>
                                        ))}
                                    </View>
                                ) : day.rugbyEvents.length === 0 ? (
                                    <View style={styles.restDayInfo}>
                                        <Text style={styles.restText}>No activities</Text>
                                    </View>
                                ) : null}

                                {/* Cycle phase tag */}
                                <View style={styles.phaseTag}>
                                    <View style={[styles.phaseDot, { backgroundColor: day.phaseColor }]} />
                                    <Text style={styles.phaseText}>{day.phase}</Text>
                                </View>
                            </View>

                            {/* Right: Chevron icon */}
                            <View style={styles.dayRight}>
                                <Ionicons name="chevron-forward" size={24} color={colors.textSecondary} />
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Day Detail Modal - Shows workouts and rugby events for selected day */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        {selectedDay && (
                            <>
                                {/* Modal header with date and phase */}
                                <View style={styles.modalHeader}>
                                    <View>
                                        <Text style={styles.modalDate}>
                                            {selectedDay.dayName}, {new Date(selectedDay.date).toLocaleDateString('en-US', {
                                            month: 'long',
                                            day: 'numeric',
                                        })}
                                        </Text>
                                        <View style={styles.phaseTag}>
                                            <View style={[styles.phaseDot, { backgroundColor: selectedDay.phaseColor }]} />
                                            <Text style={styles.phaseText}>{selectedDay.phase} Phase</Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity onPress={() => setModalVisible(false)}>
                                        <Ionicons name="close-circle" size={32} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </View>

                                {/* Log Workout Button */}
                                <TouchableOpacity
                                    style={styles.logWorkoutButton}
                                    onPress={handleOpenLogWorkout}
                                >
                                    <Ionicons name="add-circle" size={20} color={colors.background} />
                                    <Text style={styles.logWorkoutButtonText}>Log Workout</Text>
                                </TouchableOpacity>

                                {/* Rugby Events Section */}
                                {selectedDay.rugbyEvents.length > 0 && (
                                    <View style={styles.rugbyEventsSection}>
                                        <Text style={styles.modalSectionTitle}>Rugby Events</Text>
                                        {selectedDay.rugbyEvents.map((event, idx) => (
                                            <View key={idx} style={[
                                                styles.rugbyEventCard,
                                                event.is_skipped && styles.rugbyEventCardSkipped
                                            ]}>
                                                <Ionicons
                                                    name={event.is_skipped ? "close-circle" : "american-football"}
                                                    size={24}
                                                    color={event.is_skipped ? "#E74C3C" : colors.softPink}
                                                />
                                                <View style={styles.rugbyEventDetails}>
                                                    <Text style={[
                                                        styles.rugbyEventType,
                                                        event.is_skipped && styles.rugbyEventTypeSkipped
                                                    ]}>
                                                        {event.type} {event.is_skipped && '(Cancelled)'}
                                                    </Text>
                                                    <Text style={styles.rugbyEventInfoText}>
                                                        {event.time} • {event.location}
                                                    </Text>
                                                    {event.opponent && (
                                                        <Text style={styles.rugbyEventOpponent}>
                                                            vs {event.opponent}
                                                        </Text>
                                                    )}

                                                    {/* Cancel and Delete buttons */}
                                                    <View style={styles.rugbyEventActions}>
                                                        {!event.is_skipped && (
                                                            <TouchableOpacity
                                                                style={styles.cancelRugbyButton}
                                                                onPress={() => handleSkipRugbyEvent(event.id, event.type)}
                                                            >
                                                                <Ionicons name="close-circle-outline" size={18} color="#E74C3C" />
                                                                <Text style={styles.cancelRugbyButtonText}>
                                                                    Cancel
                                                                </Text>
                                                            </TouchableOpacity>
                                                        )}
                                                        <TouchableOpacity
                                                            style={styles.deleteButton}
                                                            onPress={() => handleDeleteRugbyEvent(event.id, event.type)}
                                                        >
                                                            <Ionicons name="trash-outline" size={18} color="#E74C3C" />
                                                            <Text style={styles.deleteButtonText}>Delete</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {/* Logged Workouts Section */}
                                {selectedDay.workouts.length > 0 ? (
                                    <ScrollView style={styles.modalScroll}>
                                        <Text style={styles.modalSectionTitle}>Logged Workouts</Text>
                                        {selectedDay.workouts.map((workout, index) => (
                                            <View key={index} style={styles.detailedWorkout}>
                                                <View style={styles.workoutHeader}>
                                                    <View style={styles.workoutNumber}>
                                                        <Text style={styles.workoutNumberText}>{index + 1}</Text>
                                                    </View>
                                                    <View style={styles.detailedWorkoutInfo}>
                                                        <Text style={styles.detailedWorkoutType}>
                                                            {workout.type === 'run' ? 'Run' : 'Gym Session'}
                                                        </Text>
                                                        {/* Run details: distance, duration, pace */}
                                                        {workout.type === 'run' && (
                                                            <View style={styles.workoutMetaRow}>
                                                                <Text style={styles.metaText}>
                                                                    {workout.distance}km • {workout.duration} • {workout.pace}
                                                                </Text>
                                                            </View>
                                                        )}
                                                        {/* Gym details: exercise count */}
                                                        {workout.type === 'gym' && workout.exercises && (
                                                            <Text style={styles.metaText}>
                                                                {workout.exercises.length} exercises
                                                            </Text>
                                                        )}
                                                    </View>
                                                    {/* Completion status badges */}
                                                    {workout.is_completed && (
                                                        <View>
                                                            <Ionicons name="checkmark-circle" size={32} color={colors.sageGreen} />
                                                            <Text style={styles.statusText}>Complete</Text>
                                                        </View>
                                                    )}
                                                    {workout.is_skipped && (
                                                        <View>
                                                            <Ionicons name="close-circle" size={32} color="#E74C3C" />
                                                            <Text style={[styles.statusText, { color: '#E74C3C' }]}>Skipped</Text>
                                                        </View>
                                                    )}
                                                </View>

                                                {/* Workout notes */}
                                                {workout.notes && (
                                                    <Text style={styles.workoutNotes}>Notes: {workout.notes}</Text>
                                                )}

                                                {/* Gym exercise details */}
                                                {workout.type === 'gym' && workout.exercises && (
                                                    <View style={styles.exerciseList}>
                                                        <Text style={styles.exerciseTitle}>Exercises:</Text>
                                                        {workout.exercises.map((exercise: any, idx: number) => (
                                                            <View key={idx} style={styles.exerciseItem}>
                                                                <View style={styles.exerciseBullet} />
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.exerciseText}>
                                                                        {exercise.name}
                                                                    </Text>
                                                                    {exercise.sets && exercise.sets.map((set: any, setIdx: number) => (
                                                                        <Text key={setIdx} style={styles.exerciseSetText}>
                                                                            Set {setIdx + 1}: {set.reps} reps @ {set.weight}kg
                                                                        </Text>
                                                                    ))}
                                                                </View>
                                                            </View>
                                                        ))}
                                                    </View>
                                                )}

                                                {/* Delete workout button */}
                                                <TouchableOpacity
                                                    style={styles.deleteWorkoutButton}
                                                    onPress={() => handleDeleteWorkout(workout.id, workout.type === 'run' ? 'run' : 'gym session')}
                                                >
                                                    <Ionicons name="trash-outline" size={18} color="#E74C3C" />
                                                    <Text style={styles.deleteWorkoutButtonText}>Delete Workout</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </ScrollView>
                                ) : selectedDay.rugbyEvents.length === 0 ? (
                                    <View style={styles.restDayContainer}>
                                        <Ionicons name="calendar-outline" size={64} color={colors.textSecondary} />
                                        <Text style={styles.restDayTitle}>No Activities Yet</Text>
                                        <Text style={styles.restDayText}>
                                            Log a workout or add a rugby event to track your training.
                                        </Text>
                                    </View>
                                ) : null}
                            </>
                        )}
                    </View>
                </View>
            </Modal>

            {/* Workout Type Selection Modal (Run or Gym) */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={workoutTypeSelection}
                onRequestClose={() => setWorkoutTypeSelection(false)}
            >
                <View style={styles.centeredModalOverlay}>
                    <View style={styles.selectionModal}>
                        <Text style={styles.selectionTitle}>Choose Workout Type</Text>
                        <TouchableOpacity
                            style={styles.workoutTypeCard}
                            onPress={() => handleSelectWorkoutType('Run')}
                        >
                            <Ionicons name="walk" size={48} color={colors.sageGreen} />
                            <Text style={styles.workoutTypeTitle}>Run</Text>
                            <Text style={styles.workoutTypeSubtitle}>Log distance and time</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.workoutTypeCard}
                            onPress={() => handleSelectWorkoutType('Gym')}
                        >
                            <Ionicons name="barbell" size={48} color={colors.sageGreen} />
                            <Text style={styles.workoutTypeTitle}>Gym</Text>
                            <Text style={styles.workoutTypeSubtitle}>Log exercises, sets, reps</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setWorkoutTypeSelection(false)}
                        >
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Add Rugby Event Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={rugbyModalVisible}
                onRequestClose={() => setRugbyModalVisible(false)}
            >
                <View style={styles.centeredModalOverlay}>
                    <View style={styles.centeredFormModal}>
                        <View style={styles.formHeader}>
                            <Text style={styles.formTitle}>Add Rugby Event</Text>
                            <TouchableOpacity onPress={() => setRugbyModalVisible(false)}>
                                <Ionicons name="close-circle" size={32} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.centeredFormScroll}>
                            {/* Toggle between Training and Match */}
                            <View style={styles.toggleContainer}>
                                <TouchableOpacity
                                    style={[
                                        styles.toggleButton,
                                        rugbyEventType === 'Training' && styles.toggleButtonActive
                                    ]}
                                    onPress={() => setRugbyEventType('Training')}
                                >
                                    <Text style={[
                                        styles.toggleButtonText,
                                        rugbyEventType === 'Training' && styles.toggleButtonTextActive
                                    ]}>Training</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.toggleButton,
                                        rugbyEventType === 'Match' && styles.toggleButtonActive
                                    ]}
                                    onPress={() => setRugbyEventType('Match')}
                                >
                                    <Text style={[
                                        styles.toggleButtonText,
                                        rugbyEventType === 'Match' && styles.toggleButtonTextActive
                                    ]}>Match</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Date</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="DD/MM/YYYY"
                                    value={rugbyDate}
                                    onChangeText={handleDateChange}
                                    keyboardType="numeric"
                                    maxLength={10}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Time</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="HH:MM"
                                    value={rugbyTime}
                                    onChangeText={handleTimeChange}
                                    keyboardType="numeric"
                                    maxLength={5}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Location</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="e.g., Main Field"
                                    value={rugbyLocation}
                                    onChangeText={setRugbyLocation}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            {/* Opponent field (only for matches) */}
                            {rugbyEventType === 'Match' && (
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Opponent</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        placeholder="e.g., Richmond FC"
                                        value={rugbyOpponent}
                                        onChangeText={setRugbyOpponent}
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>
                            )}

                            <TouchableOpacity
                                style={styles.submitButton}
                                onPress={handleAddRugbyEvent}
                            >
                                <Text style={styles.submitButtonText}>Add Event</Text>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Log Run Modal */}
            {selectedWorkoutType === 'Run' && (
                <Modal
                    animationType="fade"
                    transparent={true}
                    visible={logWorkoutModalVisible}
                    onRequestClose={() => {
                        setLogWorkoutModalVisible(false);
                        setSelectedWorkoutType(null);
                    }}
                >
                    <View style={styles.centeredModalOverlay}>
                        <View style={styles.centeredFormModal}>
                            <View style={styles.formHeader}>
                                <Text style={styles.formTitle}>Log Run 🏃‍♀️</Text>
                                <TouchableOpacity onPress={() => {
                                    setLogWorkoutModalVisible(false);
                                    setSelectedWorkoutType(null);
                                }}>
                                    <Ionicons name="close-circle" size={32} color={colors.textSecondary} />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={styles.centeredFormScroll}>
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Distance (km)</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        placeholder="e.g., 5.2"
                                        value={runDistance}
                                        onChangeText={setRunDistance}
                                        keyboardType="decimal-pad"
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Time (HH:MM:SS)</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        placeholder="e.g., 00:32:15"
                                        value={runDuration}
                                        onChangeText={handleRunTimeChange}
                                        keyboardType="numeric"
                                        maxLength={8}
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Notes (Optional)</Text>
                                    <TextInput
                                        style={[styles.textInput, styles.textArea]}
                                        placeholder="How did you feel?"
                                        value={runNotes}
                                        onChangeText={setRunNotes}
                                        multiline
                                        numberOfLines={4}
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                <TouchableOpacity
                                    style={styles.submitButton}
                                    onPress={handleLogRun}
                                >
                                    <Text style={styles.submitButtonText}>Save Run</Text>
                                </TouchableOpacity>
                            </ScrollView>
                        </View>
                    </View>
                </Modal>
            )}

            {/* Log Gym Modal */}
            {selectedWorkoutType === 'Gym' && (
                <Modal
                    animationType="fade"
                    transparent={true}
                    visible={logWorkoutModalVisible}
                    onRequestClose={() => {
                        setLogWorkoutModalVisible(false);
                        setSelectedWorkoutType(null);
                    }}
                >
                    <View style={styles.centeredModalOverlay}>
                        <View style={styles.centeredFormModal}>
                            <View style={styles.formHeader}>
                                <Text style={styles.formTitle}>Log Gym Session 💪</Text>
                                <TouchableOpacity onPress={() => {
                                    setLogWorkoutModalVisible(false);
                                    setSelectedWorkoutType(null);
                                }}>
                                    <Ionicons name="close-circle" size={32} color={colors.textSecondary} />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={styles.centeredFormScroll}>
                                <Text style={styles.sectionSubtitle}>Exercises</Text>

                                {/* Exercise cards (dynamic list) */}
                                {gymExercises.map((exercise, exerciseIndex) => (
                                    <View key={exerciseIndex} style={styles.exerciseCard}>
                                        <View style={styles.exerciseCardHeader}>
                                            <Text style={styles.exerciseNumber}>Exercise {exerciseIndex + 1}</Text>
                                            {/* Remove exercise button (only if more than 1) */}
                                            {gymExercises.length > 1 && (
                                                <TouchableOpacity onPress={() => removeGymExercise(exerciseIndex)}>
                                                    <Ionicons name="trash-outline" size={20} color="#E74C3C" />
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        <TextInput
                                            style={styles.textInput}
                                            placeholder="Exercise name (e.g., Bench Press)"
                                            value={exercise.name}
                                            onChangeText={(text) => updateGymExerciseName(exerciseIndex, text)}
                                            placeholderTextColor={colors.textSecondary}
                                        />

                                        <Text style={styles.setsLabel}>Sets</Text>
                                        {/* Sets list (dynamic) */}
                                        {exercise.sets.map((set, setIndex) => (
                                            <View key={setIndex} style={styles.setRow}>
                                                <Text style={styles.setNumber}>Set {setIndex + 1}</Text>
                                                <View style={styles.setInputs}>
                                                    <View style={styles.setInputGroup}>
                                                        <Text style={styles.setInputLabel}>Reps</Text>
                                                        <TextInput
                                                            style={styles.setInput}
                                                            placeholder="10"
                                                            value={set.reps}
                                                            onChangeText={(text) => updateSet(exerciseIndex, setIndex, 'reps', text)}
                                                            keyboardType="numeric"
                                                            placeholderTextColor={colors.textSecondary}
                                                        />
                                                    </View>
                                                    <View style={styles.setInputGroup}>
                                                        <Text style={styles.setInputLabel}>Weight (kg)</Text>
                                                        <TextInput
                                                            style={styles.setInput}
                                                            placeholder="50"
                                                            value={set.weight}
                                                            onChangeText={(text) => updateSet(exerciseIndex, setIndex, 'weight', text)}
                                                            keyboardType="decimal-pad"
                                                            placeholderTextColor={colors.textSecondary}
                                                        />
                                                    </View>
                                                    {/* Remove set button (only if more than 1 set) */}
                                                    {exercise.sets.length > 1 && (
                                                        <TouchableOpacity
                                                            onPress={() => removeSet(exerciseIndex, setIndex)}
                                                            style={styles.removeSetButton}
                                                        >
                                                            <Ionicons name="close-circle" size={24} color="#E74C3C" />
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>
                                        ))}

                                        {/* Add Set button */}
                                        <TouchableOpacity
                                            style={styles.addSetButton}
                                            onPress={() => addSet(exerciseIndex)}
                                        >
                                            <Ionicons name="add-circle-outline" size={18} color={colors.sageGreen} />
                                            <Text style={styles.addSetText}>Add Set</Text>
                                        </TouchableOpacity>
                                    </View>
                                ))}

                                {/* Add Exercise button */}
                                <TouchableOpacity
                                    style={styles.addExerciseButton}
                                    onPress={addGymExercise}
                                >
                                    <Ionicons name="add-circle-outline" size={20} color={colors.sageGreen} />
                                    <Text style={styles.addExerciseText}>Add Exercise</Text>
                                </TouchableOpacity>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Notes (Optional)</Text>
                                    <TextInput
                                        style={[styles.textInput, styles.textArea]}
                                        placeholder="How was the session?"
                                        value={gymNotes}
                                        onChangeText={setGymNotes}
                                        multiline
                                        numberOfLines={4}
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                <TouchableOpacity
                                    style={styles.submitButton}
                                    onPress={handleLogGym}
                                >
                                    <Text style={styles.submitButtonText}>Save Gym Session</Text>
                                </TouchableOpacity>
                            </ScrollView>
                        </View>
                    </View>
                </Modal>
            )}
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
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.black,
    },
    scrollView: {
        flex: 1,
    },
    weekNavigation: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 16,
    },
    navButton: {
        padding: 8,
    },
    weekRange: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    addRugbyContainer: {
        paddingHorizontal: 16,
        paddingBottom: 8,
    },
    addRugbyButton: {
        backgroundColor: colors.softPink,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
    },
    addRugbyText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.black,
        marginLeft: 8,
    },
    daysSection: {
        marginTop: 8,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        letterSpacing: 1,
        paddingHorizontal: 20,
        marginBottom: 12,
    },
    dayCard: {
        backgroundColor: colors.background,
        marginHorizontal: 16,
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    dayLeft: {
        alignItems: 'center',
        marginRight: 16,
    },
    dayNameText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 4,
    },
    dateNumberText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    rugbyIconContainer: {
        flexDirection: 'row',
        marginBottom: 4,
        gap: 2,
    },
    phaseBar: {
        width: 32,
        height: 4,
        borderRadius: 2,
    },
    dayMiddle: {
        flex: 1,
    },
    dayTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    rugbyEventsList: {
        marginBottom: 8,
    },
    rugbyEventBrief: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    rugbyEventText: {
        fontSize: 13,
        color: colors.softPink,
        marginLeft: 6,
        fontWeight: '600',
    },
    rugbyEventTextSkipped: {
        color: '#E74C3C',
        textDecorationLine: 'line-through',
    },
    workoutsList: {
        marginBottom: 8,
    },
    workoutBrief: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    workoutTypeText: {
        fontSize: 14,
        color: colors.textPrimary,
        marginLeft: 6,
        flex: 1,
    },
    restDayInfo: {
        marginBottom: 8,
    },
    restText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    phaseTag: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    phaseDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    phaseText: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    dayRight: {
        marginLeft: 8,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    centeredModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: colors.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 20,
        maxHeight: '85%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16,
    },
    modalDate: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    logWorkoutButton: {
        backgroundColor: colors.sageGreen,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
        marginBottom: 16,
    },
    logWorkoutButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
        marginLeft: 8,
    },
    rugbyEventsSection: {
        marginBottom: 16,
    },
    rugbyEventCard: {
        backgroundColor: colors.softPink + '10',
        flexDirection: 'row',
        padding: 16,
        borderRadius: 12,
        marginBottom: 8,
    },
    rugbyEventCardSkipped: {
        backgroundColor: '#E74C3C10',
    },
    rugbyEventDetails: {
        marginLeft: 12,
        flex: 1,
    },
    rugbyEventType: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    rugbyEventTypeSkipped: {
        color: '#E74C3C',
        textDecorationLine: 'line-through',
    },
    rugbyEventInfoText: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 2,
    },
    rugbyEventOpponent: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.softPink,
        marginBottom: 8,
    },
    rugbyEventActions: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
    },
    cancelRugbyButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.background,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E74C3C',
    },
    cancelRugbyButtonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#E74C3C',
        marginLeft: 6,
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.background,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E74C3C',
    },
    deleteButtonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#E74C3C',
        marginLeft: 6,
    },
    modalScroll: {
        maxHeight: 350,
    },
    modalSectionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 12,
    },
    detailedWorkout: {
        backgroundColor: colors.backgroundLight,
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
    },
    workoutHeader: {
        flexDirection: 'row',
        marginBottom: 12,
        alignItems: 'center',
    },
    workoutNumber: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.sageGreen,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    workoutNumberText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.background,
    },
    detailedWorkoutInfo: {
        flex: 1,
    },
    detailedWorkoutType: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    workoutMetaRow: {
        marginTop: 4,
    },
    metaText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    statusText: {
        fontSize: 11,
        color: colors.sageGreen,
        marginTop: 2,
        textAlign: 'center',
        fontWeight: '600',
    },
    workoutNotes: {
        fontSize: 14,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginTop: 8,
    },
    exerciseList: {
        marginTop: 8,
    },
    exerciseTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    exerciseItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },
    exerciseBullet: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: colors.sageGreen,
        marginRight: 8,
    },
    exerciseText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    deleteWorkoutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E74C3C',
        marginTop: 12,
    },
    deleteWorkoutButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#E74C3C',
        marginLeft: 6,
    },
    restDayContainer: {
        alignItems: 'center',
        paddingVertical: 40,
    },
    restDayTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginTop: 16,
        marginBottom: 8,
    },
    restDayText: {
        fontSize: 14,
        color: colors.textSecondary,
        textAlign: 'center',
        paddingHorizontal: 20,
        lineHeight: 20,
    },
    selectionModal: {
        backgroundColor: colors.background,
        marginHorizontal: 20,
        borderRadius: 24,
        padding: 20,
        width: '85%',
    },
    selectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 20,
        textAlign: 'center',
    },
    workoutTypeCard: {
        backgroundColor: colors.backgroundLight,
        padding: 24,
        borderRadius: 16,
        alignItems: 'center',
        marginBottom: 12,
    },
    workoutTypeTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginTop: 12,
    },
    workoutTypeSubtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        marginTop: 4,
    },
    cancelButton: {
        padding: 16,
        alignItems: 'center',
    },
    cancelButtonText: {
        fontSize: 16,
        color: colors.textSecondary,
    },
    centeredFormModal: {
        backgroundColor: colors.background,
        borderRadius: 24,
        padding: 20,
        width: '85%',
        maxHeight: '75%',
    },
    centeredFormScroll: {
        maxHeight: 450,
    },
    formHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    formTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    toggleContainer: {
        flexDirection: 'row',
        backgroundColor: colors.backgroundLight,
        borderRadius: 12,
        padding: 4,
        marginBottom: 16,
    },
    toggleButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: 8,
    },
    toggleButtonActive: {
        backgroundColor: colors.sageGreen,
    },
    toggleButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    toggleButtonTextActive: {
        color: colors.background,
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
        height: 80,
        textAlignVertical: 'top',
    },
    submitButton: {
        backgroundColor: colors.sageGreen,
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    submitButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
    },
    sectionSubtitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 12,
    },
    exerciseCard: {
        backgroundColor: colors.backgroundLight,
        padding: 14,
        borderRadius: 12,
        marginBottom: 12,
    },
    exerciseCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    exerciseNumber: {
        fontSize: 14,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    exerciseMetrics: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 10,
    },
    metricInput: {
        flex: 1,
    },
    metricLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 6,
    },
    smallInput: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 8,
        padding: 10,
        fontSize: 16,
        color: colors.textPrimary,
        textAlign: 'center',
    },
    addExerciseButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.backgroundLight,
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.sageGreen,
    },
    addExerciseText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.sageGreen,
        marginLeft: 6,
    },
    setsLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 12,
        marginBottom: 8,
    },
    setRow: {
        backgroundColor: colors.background,
        padding: 12,
        borderRadius: 8,
        marginBottom: 8,
    },
    setNumber: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 8,
    },
    setInputs: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    setInputGroup: {
        flex: 1,
    },
    setInputLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 4,
    },
    setInput: {
        backgroundColor: colors.backgroundLight,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 8,
        padding: 10,
        fontSize: 15,
        color: colors.textPrimary,
        textAlign: 'center',
    },
    removeSetButton: {
        padding: 4,
    },
    addSetButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        marginTop: 8,
        borderWidth: 1,
        borderColor: colors.sageGreen,
    },
    addSetText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.sageGreen,
        marginLeft: 6,
    },
    exerciseSetText: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 2,
        marginLeft: 4,
    },
});