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
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { workoutService, cycleService, aiService  } from '../services/api';
import { calculateCyclePhasesForRange } from '../utils/cycleHelpers';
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
    rugby_type?: string;
    time?: string;
    kickoff_time?: string;
    warmup_time?: string;
    duration_minutes?: number;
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
    aiRecommendation?: any;
    isUnavailable?: boolean;
    unavailableReason?: string;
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
    const [regenerating, setRegenerating] = useState(false);
    const [initialLoad, setInitialLoad] = useState(true);
    const [weekOffset, setWeekOffset] = useState(0);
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
    const [rugbyDateObj, setRugbyDateObj] = useState(new Date());
    const [showRugbyDatePicker, setShowRugbyDatePicker] = useState(false);
    const [rugbyTimeObj, setRugbyTimeObj] = useState(new Date());
    const [showRugbyTimePicker, setShowRugbyTimePicker] = useState(false);
    const [rugbyWarmupTimeObj, setRugbyWarmupTimeObj] = useState(new Date());
    const [showRugbyWarmupPicker, setShowRugbyWarmupPicker] = useState(false);
    const [rugbyKickoffTimeObj, setRugbyKickoffTimeObj] = useState(new Date());
    const [showRugbyKickoffPicker, setShowRugbyKickoffPicker] = useState(false);
    const [rugbyLocation, setRugbyLocation] = useState('');
    const [rugbyOpponent, setRugbyOpponent] = useState('');
    const [rugbyDuration, setRugbyDuration] = useState('');

    // Run logging form states
    const [runDistance, setRunDistance] = useState('');
    const [runDurationHours, setRunDurationHours] = useState(0);
    const [runDurationMinutes, setRunDurationMinutes] = useState(0);
    const [runDurationSeconds, setRunDurationSeconds] = useState(0);
    const [showRunDurationPicker, setShowRunDurationPicker] = useState(false);
    const [runNotes, setRunNotes] = useState('');

    // Gym logging form states
    const [gymExercises, setGymExercises] = useState<GymExercise[]>([
        { name: '', sets: [{ reps: '', weight: '' }] }
    ]);
    const [gymNotes, setGymNotes] = useState('');

    // Unavailable days states
    const [unavailableDays, setUnavailableDays] = useState<any[]>([]);

    // Cache refs
    const cachedSettings = React.useRef<any>(null);
    const cachedLoggedDays = React.useRef<any>(null);
    const cachedAiPlan = React.useRef<any>(null);
    const cachedUnavailable = React.useRef<any>(null);
    const pollingInterval = React.useRef<NodeJS.Timeout | null>(null);
    const lastKnownPlanId = React.useRef<number | null>(null);

    const waitForNewPlan = async (oldPlanId?: number, maxWait = 30000) => {
        const start = Date.now();
        while (Date.now() - start < maxWait) {
            await new Promise(resolve => setTimeout(resolve, 3000));
            try {
                const plan = await aiService.getCurrentPlan();
                if (plan?.plan_id && plan.plan_id !== oldPlanId && plan.plan?.weeks?.some((w: any) => w.days?.length > 0)) {
                    return plan;
                }
            } catch (e) {}
        }
        return null;
    };

    const formatDateToDDMMYYYY = (date: Date): string => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    const formatTimeToHHMM = (date: Date): string => {
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    const handleRugbyDateChange = (event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            setShowRugbyDatePicker(false);
        }
        if (selectedDate) setRugbyDateObj(selectedDate);
    };

    const handleRugbyTimeChange = (event: any, selectedTime?: Date) => {
        if (Platform.OS === 'android') {
            setShowRugbyTimePicker(false);
        }
        if (selectedTime) setRugbyTimeObj(selectedTime);
    };

    const handleRugbyWarmupChange = (event: any, selectedTime?: Date) => {
        if (Platform.OS === 'android') {
            setShowRugbyWarmupPicker(false);
        }
        if (selectedTime) setRugbyWarmupTimeObj(selectedTime);
    };

    const handleRugbyKickoffChange = (event: any, selectedTime?: Date) => {
        if (Platform.OS === 'android') {
            setShowRugbyKickoffPicker(false);
        }
        if (selectedTime) setRugbyKickoffTimeObj(selectedTime);
    };

    useFocusEffect(
        React.useCallback(() => {
            cachedAiPlan.current = null;
            cachedLoggedDays.current = null;
            cachedSettings.current = null;
            loadWeekData();
        }, [weekOffset])
    );
    // Poll for plan updates every 5 seconds
    React.useEffect(() => {
        pollingInterval.current = setInterval(checkForPlanUpdates, 5000);

        return () => {
            if (pollingInterval.current) {
                clearInterval(pollingInterval.current);
                pollingInterval.current = null;
            }
        };
    }, []);

    const checkForPlanUpdates = async () => {
        try {
            const newPlan = await aiService.getCurrentPlan();
            const newPlanId = newPlan?.plan_id;

            // First time loading - just store the ID
            if (lastKnownPlanId.current === null) {
                lastKnownPlanId.current = newPlanId;
                return;
            }

            // Plan changed! Show loading and reload
            if (newPlanId && newPlanId !== lastKnownPlanId.current) {
                console.log(`✅ Plan updated: ${lastKnownPlanId.current} → ${newPlanId}`);
                lastKnownPlanId.current = newPlanId;
                cachedAiPlan.current = null;
                setRegenerating(true);
                await loadWeekData();
            }
        } catch (e) {
            console.log('Plan check failed:', e);
        }
    };
    const loadWeekData = async () => {
        try {
            if (weekData.length === 0) setLoading(true);

            const today = new Date();
            const weekStart = new Date(today);
            const dayFromMonday = (weekStart.getDay() + 6) % 7;
            weekStart.setDate(weekStart.getDate() - dayFromMonday + (weekOffset * 7));

            const dates: Date[] = [];
            for (let i = 0; i < 7; i++) {
                const date = new Date(weekStart);
                date.setDate(date.getDate() + i);
                dates.push(date);
            }

            const startDate = dates[0].toISOString().split('T')[0];
            const endDate = dates[6].toISOString().split('T')[0];

            const [workouts, rugbyEvents, settings, loggedDays, aiPlanData, unavailableDaysData] = await Promise.all([
                workoutService.getWorkouts(startDate, endDate),
                workoutService.getRugbyEvents(startDate, endDate),
                cachedSettings.current ? Promise.resolve(cachedSettings.current) : cycleService.getSettings(),
                cachedLoggedDays.current ? Promise.resolve(cachedLoggedDays.current) : cycleService.getLoggedDays(),
                cachedAiPlan.current ? Promise.resolve(cachedAiPlan.current) : aiService.getCurrentPlan().catch(() => null),
                cachedUnavailable.current ? Promise.resolve(cachedUnavailable.current) : aiService.getUnavailableDays().catch(() => []),
            ]);

            if (!cachedSettings.current) cachedSettings.current = settings;
            if (!cachedLoggedDays.current) cachedLoggedDays.current = loggedDays;
            if (!cachedAiPlan.current) cachedAiPlan.current = aiPlanData;
            if (aiPlanData?.plan_id && lastKnownPlanId.current === null) {
                lastKnownPlanId.current = aiPlanData.plan_id;
            }
            if (!cachedUnavailable.current) cachedUnavailable.current = unavailableDaysData;

            setUnavailableDays(unavailableDaysData);

            const cyclePhases = calculateCyclePhasesForRange(loggedDays, settings);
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
                    aiRecommendation: null,
                };
            });

            let aiPlanWorkouts: any = {};

            if (aiPlanData?.plan) {
                const planCreatedStr = aiPlanData.created_at.split('T')[0];
                const planCreatedDate = new Date(planCreatedStr + 'T00:00:00');

                weekDays.forEach(day => {
                    const dayDate = new Date(day.date);
                    const daysSinceStart = Math.floor((dayDate.getTime() - planCreatedDate.getTime()) / (1000 * 60 * 60 * 24));
                    const planDay = ((daysSinceStart % 28) + 28) % 28 + 1;
                    const planWeek = Math.floor((planDay - 1) / 7);
                    const planDayInWeek = ((planDay - 1) % 7) + 1;

                    for (const week of aiPlanData.plan.weeks || []) {
                        const dayWorkout = week.days?.find((d: any) => d.day_number === planDay);
                        if (dayWorkout) {
                            aiPlanWorkouts[day.date] = dayWorkout;
                            break;
                        }
                    }

                    if (!aiPlanWorkouts[day.date]) {
                        const targetWeek = aiPlanData.plan.weeks?.[planWeek];
                        if (targetWeek) {
                            const dayWorkout = targetWeek.days?.find((d: any) => d.day_number === planDayInWeek);
                            if (dayWorkout) {
                                aiPlanWorkouts[day.date] = dayWorkout;
                            }
                        }
                    }
                });

                weekDays.forEach(day => {
                    day.aiRecommendation = aiPlanWorkouts[day.date] || null;
                    const unavailable = unavailableDaysData.find((ud: any) => ud.date === day.date);
                    day.isUnavailable = !!unavailable;
                    day.unavailableReason = unavailable?.reason || '';
                });
            }

            setWeekData(weekDays);
        } catch (error) {
            console.error('Error loading week data:', error);
            Alert.alert('Error', 'Failed to load workout data');
        } finally {
            setLoading(false);
            setRegenerating(false);
            setInitialLoad(false);
        }
    };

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

    const handleDayPress = (day: WorkoutDay) => {
        setSelectedDay(day);
        setModalVisible(true);
        if (day.aiRecommendation) {
            console.log('AI Recommendation data:', JSON.stringify(day.aiRecommendation, null, 2));
        }
    };

    const handleOpenLogWorkout = () => {
        setModalVisible(false);
        setWorkoutTypeSelection(true);
    };

    const handleSelectWorkoutType = (type: 'Run' | 'Gym') => {
        setSelectedWorkoutType(type);
        setWorkoutTypeSelection(false);
        setLogWorkoutModalVisible(true);
    };

    const [submitting, setSubmitting] = useState(false);

    const handleAddRugbyEvent = async () => {
        if (submitting) return;

        try {
            setSubmitting(true);
            const rugbyDate = formatDateToDDMMYYYY(rugbyDateObj);

            await workoutService.addRugbyEvent(
                rugbyDate,
                rugbyEventType,
                rugbyEventType === 'Training' ? formatTimeToHHMM(rugbyTimeObj) : undefined,
                rugbyLocation,
                rugbyEventType === 'Match' ? rugbyOpponent : undefined,
                rugbyDuration ? parseInt(rugbyDuration) : undefined,
                rugbyEventType === 'Match' ? formatTimeToHHMM(rugbyWarmupTimeObj) : undefined,
                rugbyEventType === 'Match' ? formatTimeToHHMM(rugbyKickoffTimeObj) : undefined
            );

            setSubmitting(false);
            Alert.alert('Success', `${rugbyEventType} added successfully!`);
            cachedAiPlan.current = null;
            setRegenerating(true);
            setRugbyModalVisible(false);
            setRugbyLocation('');
            setRugbyOpponent('');
            setRugbyDuration('');
            const currentPlanId = cachedAiPlan.current?.plan_id;
            cachedAiPlan.current = null;
            aiService.regeneratePlan().then(() => {
                waitForNewPlan(currentPlanId).then(() => {
                    cachedAiPlan.current = null;
                    loadWeekData();
                });
            }).catch(() => {
                setRegenerating(false);
                console.log('Plan regeneration failed');
            });
        } catch (error: any) {
            setSubmitting(false);
            console.error('Error adding rugby event:', error);
            Alert.alert('Error', `Failed to add rugby event: ${error.response?.data?.detail || error.message}`);
        }
    };

    const handleLogRun = async () => {
        if (!runDistance) {
            Alert.alert('Error', 'Please enter distance');
            return;
        }

        if (!selectedDay) return;

        try {
            const dateFormatted = formatDateToDDMMYYYY(new Date(selectedDay.date));
            const hours = runDurationHours.toString().padStart(2, '0');
            const minutes = runDurationMinutes.toString().padStart(2, '0');
            const seconds = runDurationSeconds.toString().padStart(2, '0');
            const durationFormatted = `${hours}:${minutes}:${seconds}`;

            const result = await workoutService.logRun(
                dateFormatted,
                parseFloat(runDistance),
                durationFormatted,
                runNotes
            );

            Alert.alert('Success', `Run logged successfully! 🏃‍♀️\n\nPace: ${result.pace}`);
            setLogWorkoutModalVisible(false);
            setRunDistance('');
            setRunDurationHours(0);
            setRunDurationMinutes(0);
            setRunDurationSeconds(0);
            setRunNotes('');
            setSelectedWorkoutType(null);
            setModalVisible(false);
            loadWeekData();
        } catch (error) {
            console.error('Error logging run:', error);
            Alert.alert('Error', 'Failed to log run');
        }
    };

    const handleLogGym = async () => {
        if (!selectedDay) return;

        const validExercises = gymExercises.filter(ex => ex.name.trim() !== '');
        if (validExercises.length === 0) {
            Alert.alert('Error', 'Please add at least one exercise');
            return;
        }

        try {
            const dateFormatted = formatDateToDDMMYYYY(new Date(selectedDay.date));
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

    const addGymExercise = () => {
        setGymExercises([...gymExercises, { name: '', sets: [{ reps: '', weight: '' }] }]);
    };

    const removeGymExercise = (index: number) => {
        const newExercises = gymExercises.filter((_, i) => i !== index);
        setGymExercises(newExercises);
    };

    const updateGymExerciseName = (exerciseIndex: number, name: string) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].name = name;
        setGymExercises(newExercises);
    };

    const addSet = (exerciseIndex: number) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].sets.push({ reps: '', weight: '' });
        setGymExercises(newExercises);
    };

    const removeSet = (exerciseIndex: number, setIndex: number) => {
        const newExercises = [...gymExercises];
        if (newExercises[exerciseIndex].sets.length > 1) {
            newExercises[exerciseIndex].sets = newExercises[exerciseIndex].sets.filter((_, i) => i !== setIndex);
            setGymExercises(newExercises);
        }
    };

    const updateSet = (exerciseIndex: number, setIndex: number, field: 'reps' | 'weight', value: string) => {
        const newExercises = [...gymExercises];
        newExercises[exerciseIndex].sets[setIndex][field] = value;
        setGymExercises(newExercises);
    };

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

    const handleSkipWorkout = async (workoutId: number) => {
        try {
            const result = await workoutService.skipWorkout(workoutId);
            Alert.alert('Workout Skipped', result.message);
            setRegenerating(true);
            const currentPlanId = cachedAiPlan.current?.plan_id;
            cachedAiPlan.current = null;
            aiService.regeneratePlan().then(() => {
                waitForNewPlan(currentPlanId).then(() => {
                    cachedAiPlan.current = null;
                    loadWeekData();
                });
            }).catch(() => {
                setRegenerating(false);
                console.log('Plan regeneration failed');
            });
            setModalVisible(false);
        } catch (error) {
            console.error('Error skipping workout:', error);
            Alert.alert('Error', 'Failed to skip workout');
        }
    };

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
                            setRegenerating(true);
                            const currentPlanId = cachedAiPlan.current?.plan_id;
                            cachedAiPlan.current = null;
                            aiService.regeneratePlan().then(() => {
                                waitForNewPlan(currentPlanId).then(() => {
                                    cachedAiPlan.current = null;
                                    loadWeekData();
                                });
                            }).catch(() => {
                                setRegenerating(false);
                                console.log('Plan regeneration failed');
                            });
                        } catch (error) {
                            console.error('Error deleting workout:', error);
                            Alert.alert('Error', 'Failed to delete workout');
                        }
                    }
                }
            ]
        );
    };

    const handleSkipRugbyEvent = async (eventId: number, eventType: string) => {
        try {
            const result = await workoutService.skipRugbyEvent(eventId);
            Alert.alert(`${eventType} Cancelled`, result.message);
            setRegenerating(true);
            const currentPlanId = cachedAiPlan.current?.plan_id;
            cachedAiPlan.current = null;
            aiService.regeneratePlan().then(() => {
                waitForNewPlan(currentPlanId).then(() => {
                    cachedAiPlan.current = null;
                    loadWeekData();
                });
            }).catch(() => {
                setRegenerating(false);
                console.log('Plan regeneration failed');
            });
            setModalVisible(false);
        } catch (error) {
            console.error('Error skipping rugby event:', error);
            Alert.alert('Error', 'Failed to cancel rugby event');
        }
    };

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
                            setRegenerating(true);
                            const currentPlanId = cachedAiPlan.current?.plan_id;
                            cachedAiPlan.current = null;
                            aiService.regeneratePlan().then(() => {
                                waitForNewPlan(currentPlanId).then(() => {
                                    cachedAiPlan.current = null;
                                    loadWeekData();
                                });
                            }).catch(() => {
                                setRegenerating(false);
                                console.log('Plan regeneration failed');
                            });
                        } catch (error) {
                            console.error('Error deleting rugby event:', error);
                            Alert.alert('Error', 'Failed to delete rugby event');
                        }
                    }
                }
            ]
        );
    };

    const handlePreviousWeek = () => {
        setWeekOffset(weekOffset - 1);
    };

    const handleNextWeek = () => {
        setWeekOffset(weekOffset + 1);
    };

    if (loading || regenerating) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 40 }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
                <Text style={{ fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginTop: 20, textAlign: 'center' }}>
                    {regenerating ? 'Updating your workout plan...' : 'Loading workouts...'}
                </Text>
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>
                    {regenerating ? 'Adapting to your latest changes' : 'Getting your week ready'}
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Workout Calendar</Text>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                <View style={styles.weekNavigation}>
                    <TouchableOpacity style={styles.navButton} onPress={handlePreviousWeek}>
                        <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
                    </TouchableOpacity>
                    <Text style={styles.weekRange}>{getWeekRange()}</Text>
                    <TouchableOpacity style={styles.navButton} onPress={handleNextWeek}>
                        <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
                    </TouchableOpacity>
                </View>

                <View style={styles.addRugbyContainer}>
                    <TouchableOpacity
                        style={styles.addRugbyButton}
                        onPress={() => setRugbyModalVisible(true)}
                    >
                        <Ionicons name="american-football" size={20} color={colors.black} />
                        <Text style={styles.addRugbyText}>Add Rugby Event</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.daysSection}>
                    <Text style={styles.sectionTitle}>THIS WEEK</Text>

                    {weekData.map((day, index) => (
                        <TouchableOpacity
                            key={index}
                            style={styles.dayCard}
                            onPress={() => handleDayPress(day)}
                            activeOpacity={0.7}
                        >
                            <View style={styles.dayLeft}>
                                <Text style={styles.dayNameText}>{day.dayShort}</Text>
                                <Text style={styles.dateNumberText}>
                                    {new Date(day.date).getDate()}
                                </Text>

                                {day.isUnavailable && (
                                    <Ionicons name="ban" size={16} color="#E74C3C" style={{ marginTop: 4 }} />
                                )}
                            </View>

                            <View style={styles.dayMiddle}>
                                <View style={styles.phaseTag}>
                                    <View style={[styles.phaseDot, { backgroundColor: day.phaseColor }]} />
                                    <Text style={styles.phaseText}>{day.phase}</Text>
                                </View>

                                {day.aiRecommendation && (
                                    <View style={styles.aiRecommendationBrief}>
                                        <Ionicons name="sparkles" size={14} color={colors.sageGreen} />
                                        <Text style={styles.aiRecommendationText}>
                                            {day.aiRecommendation.title}
                                        </Text>
                                    </View>
                                )}

                                {day.rugbyEvents.length > 0 && day.rugbyEvents.map((event, idx) => (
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
                                            Rugby {event.rugby_type || 'Training'} - {event.kickoff_time ? `KO ${event.kickoff_time}` : event.time} {event.is_skipped && '(Cancelled)'}
                                        </Text>
                                    </View>
                                ))}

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
                                ) : day.rugbyEvents.length === 0 && !day.aiRecommendation ? (
                                    <View style={styles.restDayInfo}>
                                        <Text style={styles.restText}>No activities</Text>
                                    </View>
                                ) : null}
                            </View>

                            <View style={styles.dayRight}>
                                <Ionicons name="chevron-forward" size={24} color={colors.textSecondary} />
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Day Detail Modal */}
            <Modal statusBarTranslucent={true}
                   animationType="slide"
                   transparent={true}
                   visible={modalVisible}
                   onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        {selectedDay && (
                            <>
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

                                <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>

                                    <TouchableOpacity
                                        style={styles.logWorkoutButton}
                                        onPress={handleOpenLogWorkout}
                                    >
                                        <Ionicons name="add-circle" size={20} color={colors.background} />
                                        <Text style={styles.logWorkoutButtonText}>Log Workout</Text>
                                    </TouchableOpacity>

                                    {!selectedDay.isUnavailable ? (
                                        <TouchableOpacity
                                            style={styles.markUnavailableButton}
                                            onPress={async () => {
                                                if (!selectedDay) return;
                                                try {
                                                    await aiService.markDayUnavailable(selectedDay.date, 'Unavailable');
                                                    setSelectedDay({
                                                        ...selectedDay,
                                                        isUnavailable: true,
                                                        unavailableReason: 'Unavailable'
                                                    });
                                                    Alert.alert('Success', 'Day marked as unavailable');
                                                    cachedUnavailable.current = null;
                                                    loadWeekData();
                                                } catch (error) {
                                                    console.error('Error marking day unavailable:', error);
                                                    Alert.alert('Error', 'Failed to mark day unavailable');
                                                }
                                            }}
                                        >
                                            <Ionicons name="ban" size={16} color="#E74C3C" />
                                            <Text style={styles.markUnavailableButtonText}>Mark Unavailable</Text>
                                        </TouchableOpacity>
                                    ) : (
                                        <View style={styles.unavailableInfo}>
                                            <Ionicons name="ban" size={16} color="#E74C3C" />
                                            <Text style={styles.unavailableLabel}>Unavailable</Text>
                                            <TouchableOpacity
                                                onPress={async () => {
                                                    if (!selectedDay) return;
                                                    try {
                                                        await aiService.removeDayUnavailable(selectedDay.date);
                                                        setSelectedDay({
                                                            ...selectedDay,
                                                            isUnavailable: false,
                                                            unavailableReason: ''
                                                        });
                                                        Alert.alert('Success', 'Day marked as available');
                                                        cachedUnavailable.current = null;
                                                        loadWeekData();
                                                    } catch (error) {
                                                        console.error('Error removing unavailable day:', error);
                                                        Alert.alert('Error', 'Failed to update day');
                                                    }
                                                }}
                                                style={{ padding: 4 }}
                                            >
                                                <Ionicons name="close-circle" size={20} color="#E74C3C" />
                                            </TouchableOpacity>
                                        </View>
                                    )}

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
                                                            Rugby {event.rugby_type || 'Training'} {event.is_skipped && '(Cancelled)'}
                                                        </Text>
                                                        <Text style={styles.rugbyEventInfoText}>
                                                            {event.warmup_time && `Warm-up: ${event.warmup_time} • `}
                                                            {event.kickoff_time && `KO: ${event.kickoff_time} • `}
                                                            {event.time && !event.kickoff_time && `${event.time} • `}
                                                            {event.location}
                                                            {event.duration_minutes && ` • ${event.duration_minutes} mins`}
                                                        </Text>
                                                        {event.opponent && (
                                                            <Text style={styles.rugbyEventOpponent}>
                                                                vs {event.opponent}
                                                            </Text>
                                                        )}
                                                    </View>
                                                    <TouchableOpacity
                                                        onPress={() => handleDeleteRugbyEvent(event.id, event.type)}
                                                        style={{ padding: 8 }}
                                                    >
                                                        <Ionicons name="trash-outline" size={20} color="#E74C3C" />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}

                                    {selectedDay.workouts.length > 0 ? (
                                        <View style={styles.loggedWorkoutsSection}>
                                            <Text style={styles.modalSectionTitle}>Logged Workouts</Text>
                                            {selectedDay.workouts.map((workout, index) => (
                                                <View key={index} style={styles.detailedWorkout}>
                                                    <View style={styles.workoutHeader}>
                                                        <View style={styles.detailedWorkoutInfo}>
                                                            <Text style={styles.detailedWorkoutType}>
                                                                {workout.type === 'run' ? 'Run' : 'Gym Session'}
                                                            </Text>
                                                            {workout.type === 'run' && (
                                                                <View style={styles.workoutMetaRow}>
                                                                    <Text style={styles.metaText}>
                                                                        {workout.distance}km • {workout.duration} • {workout.pace}
                                                                    </Text>
                                                                </View>
                                                            )}
                                                            {workout.type === 'gym' && workout.exercises && (
                                                                <Text style={styles.metaText}>
                                                                    {workout.exercises.length} exercises
                                                                </Text>
                                                            )}
                                                        </View>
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

                                                    {workout.notes && (
                                                        <Text style={styles.workoutNotes}>Notes: {workout.notes}</Text>
                                                    )}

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

                                                    <TouchableOpacity
                                                        onPress={() => handleDeleteWorkout(workout.id, workout.type === 'run' ? 'run' : 'gym session')}
                                                        style={{ padding: 8, position: 'absolute', top: 12, right: 12 }}
                                                    >
                                                        <Ionicons name="trash-outline" size={20} color="#E74C3C" />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    ) : selectedDay.rugbyEvents.length === 0 && !selectedDay.aiRecommendation ? (
                                        <View style={styles.restDayContainer}>
                                            <Ionicons name="calendar-outline" size={64} color={colors.textSecondary} />
                                            <Text style={styles.restDayTitle}>No Activities Yet</Text>
                                            <Text style={styles.restDayText}>
                                                Log a workout or add a rugby event to track your training.
                                            </Text>
                                        </View>
                                    ) : null}

                                    {selectedDay.aiRecommendation && (
                                        <View style={styles.aiRecommendationSection}>
                                            <Text style={styles.modalSectionTitle}>AI Generated Workout</Text>
                                            {(() => {
                                                const details = selectedDay.aiRecommendation.details || '';
                                                const lines = details.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);

                                                let warmUp = '';
                                                let coolDown = '';
                                                const exercises: string[] = [];

                                                lines.forEach((line: string) => {
                                                    const lower = line.toLowerCase();
                                                    if (lower.startsWith('warm-up') || lower.startsWith('warm up')) {
                                                        warmUp = line.replace(/^warm-?\s*up[:\s(]*/i, '').replace(/\)$/, '');
                                                    } else if (lower.startsWith('cool-down') || lower.startsWith('cool down') || lower.startsWith('dynamic cool')) {
                                                        coolDown = line.replace(/^(dynamic\s+)?cool-?\s*down[:\s(]*/i, '').replace(/\)$/, '');
                                                    } else if (lower.startsWith('workout:') || lower.startsWith('focus on') || lower.startsWith('prioritise')) {
                                                        exercises.push(line);
                                                    } else if (/^\d+\./.test(line)) {
                                                        exercises.push(line.replace(/^\d+\.\s*/, ''));
                                                    } else if (/^\d+[\.\)]/.test(line) || (line.includes(':') && line.length > 10 && !lower.startsWith('focus') && !lower.startsWith('prioritise') && !lower.startsWith('game') && !lower.startsWith('today'))) {
                                                        exercises.push(line);
                                                    }
                                                });

                                                const parseExercise = (exerciseLine: string) => {
                                                    const colonIndex = exerciseLine.indexOf(':');
                                                    if (colonIndex === -1) return { name: exerciseLine, setsInfo: '', extraInfo: '' };

                                                    const name = exerciseLine.substring(0, colonIndex).trim();
                                                    const rest = exerciseLine.substring(colonIndex + 1).trim();

                                                    const periodIndex = rest.indexOf('. ');
                                                    if (periodIndex !== -1) {
                                                        return { name, setsInfo: rest.substring(0, periodIndex + 1).trim(), extraInfo: rest.substring(periodIndex + 1).trim() };
                                                    }

                                                    const match = rest.match(/^(.*?\d+[-\d]*\s*reps?[^(]*?)\s*\(([^)]*)\)\s*$/);
                                                    if (match) {
                                                        return { name, setsInfo: match[1].trim(), extraInfo: match[2].trim() };
                                                    }

                                                    return { name, setsInfo: rest, extraInfo: '' };
                                                };

                                                return (
                                                    <View style={styles.aiRecommendationCard}>
                                                        <View style={styles.aiCardTopRow}>
                                                            <View style={styles.aiCardTitleGroup}>
                                                                <Ionicons name="sparkles" size={18} color={colors.sageGreen} />
                                                                <Text style={styles.aiCardTitle}>{selectedDay.aiRecommendation.title}</Text>
                                                            </View>
                                                            <View style={[styles.intensityBadge, {
                                                                backgroundColor: selectedDay.aiRecommendation.intensity === 'high' ? '#EF5350' :
                                                                    selectedDay.aiRecommendation.intensity === 'moderate' ? '#FFA726' : '#66BB6A'
                                                            }]}>
                                                                <Text style={styles.intensityText}>{selectedDay.aiRecommendation.intensity?.toUpperCase()}</Text>
                                                            </View>
                                                        </View>

                                                        <View style={styles.aiTypeTag}>
                                                            <Text style={styles.aiTypeText}>{selectedDay.aiRecommendation.workout_type?.toUpperCase()}</Text>
                                                        </View>

                                                        {warmUp && (
                                                            <>
                                                                <Text style={styles.aiSectionBold}>Warm Up</Text>
                                                                <Text style={styles.aiSectionText}>{warmUp}</Text>
                                                            </>
                                                        )}

                                                        {exercises.length > 0 && (
                                                            <>
                                                                <View style={styles.aiDivider} />
                                                                <Text style={styles.aiExerciseListTitle}>
                                                                    {selectedDay.aiRecommendation.workout_type === 'rest' || selectedDay.aiRecommendation.workout_type === 'active_recovery' ? 'Details' : 'Exercises'}
                                                                </Text>
                                                                {exercises.map((exercise, index) => {
                                                                    const { name, setsInfo, extraInfo } = parseExercise(exercise);
                                                                    return (
                                                                        <View key={index} style={[styles.aiExerciseItem, index === exercises.length - 1 && { borderBottomWidth: 0 }]}>
                                                                            <Text style={[styles.aiExerciseName, (selectedDay.aiRecommendation.workout_type === 'rest' || selectedDay.aiRecommendation.workout_type === 'active_recovery') && { fontWeight: 'normal' }]}>{name}</Text>
                                                                            {setsInfo ? <Text style={styles.aiExerciseSets}>{setsInfo}</Text> : null}
                                                                            {extraInfo ? <Text style={styles.aiExerciseExtra}>{extraInfo}</Text> : null}
                                                                        </View>
                                                                    );
                                                                })}
                                                            </>
                                                        )}

                                                        {coolDown && (
                                                            <>
                                                                <View style={styles.aiDivider} />
                                                                <Text style={styles.aiSectionBold}>Cool Down</Text>
                                                                <Text style={styles.aiSectionText}>{coolDown}</Text>
                                                            </>
                                                        )}
                                                        {!warmUp && exercises.length === 0 && !coolDown && (
                                                            <Text style={styles.aiSectionText}>{details}</Text>
                                                        )}
                                                    </View>
                                                );
                                            })()}
                                        </View>
                                    )}

                                    <View style={{ height: 30 }} />
                                </ScrollView>
                            </>
                        )}
                    </View>
                </View>
            </Modal>

            {/* Workout Type Selection Modal */}
            <Modal statusBarTranslucent={true}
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
            <Modal statusBarTranslucent={true}
                   animationType="fade"
                   transparent={true}
                   visible={rugbyModalVisible}
                   onRequestClose={() => setRugbyModalVisible(false)}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={{ flex: 1 }}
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
                                    <View style={styles.pickerContainer}>
                                        <DateTimePicker
                                            value={rugbyDateObj}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                            onChange={handleRugbyDateChange}
                                        />
                                    </View>
                                </View>

                                {rugbyEventType === 'Training' && (
                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Start Time</Text>
                                        <View style={styles.pickerContainer}>
                                            <DateTimePicker
                                                value={rugbyTimeObj}
                                                mode="time"
                                                display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                                onChange={handleRugbyTimeChange}
                                            />
                                        </View>
                                    </View>
                                )}

                                {rugbyEventType === 'Training' && (
                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Duration (minutes)</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            placeholder="eg. 90"
                                            value={rugbyDuration}
                                            onChangeText={setRugbyDuration}
                                            keyboardType="numeric"
                                            placeholderTextColor={colors.textSecondary}
                                        />
                                    </View>
                                )}

                                {rugbyEventType === 'Match' && (
                                    <>
                                        <View style={styles.inputGroup}>
                                            <Text style={styles.inputLabel}>Warm-up Time</Text>
                                            <View style={styles.pickerContainer}>
                                                <DateTimePicker
                                                    value={rugbyWarmupTimeObj}
                                                    mode="time"
                                                    display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                                    onChange={handleRugbyWarmupChange}
                                                />
                                            </View>
                                        </View>

                                        <View style={styles.inputGroup}>
                                            <Text style={styles.inputLabel}>Kick-off Time</Text>
                                            <View style={styles.pickerContainer}>
                                                <DateTimePicker
                                                    value={rugbyKickoffTimeObj}
                                                    mode="time"
                                                    display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                                    onChange={handleRugbyKickoffChange}
                                                />
                                            </View>
                                        </View>
                                    </>
                                )}

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Location</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        placeholder="eg. Training Ground"
                                        value={rugbyLocation}
                                        onChangeText={setRugbyLocation}
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                {rugbyEventType === 'Match' && (
                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Opponent</Text>
                                        <TextInput
                                            style={styles.textInput}
                                            placeholder="eg. City RFC"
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
                </KeyboardAvoidingView>
            </Modal>

            {/* Log Run Modal */}
            {selectedWorkoutType === 'Run' && (
                <Modal statusBarTranslucent={true}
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
                                        placeholder="eg. 5.2"
                                        value={runDistance}
                                        onChangeText={setRunDistance}
                                        keyboardType="decimal-pad"
                                        placeholderTextColor={colors.textSecondary}
                                    />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Duration</Text>
                                    <TouchableOpacity style={styles.textInput} onPress={() => setShowRunDurationPicker(true)}>
                                        <Text style={styles.dateText}>
                                            {runDurationHours.toString().padStart(2, '0')}:
                                            {runDurationMinutes.toString().padStart(2, '0')}:
                                            {runDurationSeconds.toString().padStart(2, '0')}
                                        </Text>
                                    </TouchableOpacity>
                                    {showRunDurationPicker && Platform.OS === 'ios' && (
                                        <View>
                                            <View style={styles.pickerRow}>
                                                <View style={styles.pickerColumn}>
                                                    <Text style={styles.pickerLabel}>Hours</Text>
                                                    <TextInput
                                                        style={styles.pickerInput}
                                                        value={runDurationHours.toString()}
                                                        onChangeText={(text) => setRunDurationHours(parseInt(text) || 0)}
                                                        keyboardType="number-pad"
                                                        maxLength={2}
                                                    />
                                                </View>
                                                <View style={styles.pickerColumn}>
                                                    <Text style={styles.pickerLabel}>Minutes</Text>
                                                    <TextInput
                                                        style={styles.pickerInput}
                                                        value={runDurationMinutes.toString()}
                                                        onChangeText={(text) => setRunDurationMinutes(Math.min(59, parseInt(text) || 0))}
                                                        keyboardType="number-pad"
                                                        maxLength={2}
                                                    />
                                                </View>
                                                <View style={styles.pickerColumn}>
                                                    <Text style={styles.pickerLabel}>Seconds</Text>
                                                    <TextInput
                                                        style={styles.pickerInput}
                                                        value={runDurationSeconds.toString()}
                                                        onChangeText={(text) => setRunDurationSeconds(Math.min(59, parseInt(text) || 0))}
                                                        keyboardType="number-pad"
                                                        maxLength={2}
                                                    />
                                                </View>
                                            </View>
                                            <TouchableOpacity style={styles.doneButton} onPress={() => setShowRunDurationPicker(false)}>
                                                <Text style={styles.doneButtonText}>Done</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                    {showRunDurationPicker && Platform.OS === 'android' && (
                                        <View style={styles.pickerRow}>
                                            <View style={styles.pickerColumn}>
                                                <Text style={styles.pickerLabel}>Hours</Text>
                                                <TextInput
                                                    style={styles.pickerInput}
                                                    value={runDurationHours.toString()}
                                                    onChangeText={(text) => {
                                                        setRunDurationHours(parseInt(text) || 0);
                                                        if (text.length === 2) setShowRunDurationPicker(false);
                                                    }}
                                                    keyboardType="number-pad"
                                                    maxLength={2}
                                                />
                                            </View>
                                            <View style={styles.pickerColumn}>
                                                <Text style={styles.pickerLabel}>Minutes</Text>
                                                <TextInput
                                                    style={styles.pickerInput}
                                                    value={runDurationMinutes.toString()}
                                                    onChangeText={(text) => {
                                                        setRunDurationMinutes(Math.min(59, parseInt(text) || 0));
                                                        if (text.length === 2) setShowRunDurationPicker(false);
                                                    }}
                                                    keyboardType="number-pad"
                                                    maxLength={2}
                                                />
                                            </View>
                                            <View style={styles.pickerColumn}>
                                                <Text style={styles.pickerLabel}>Seconds</Text>
                                                <TextInput
                                                    style={styles.pickerInput}
                                                    value={runDurationSeconds.toString()}
                                                    onChangeText={(text) => {
                                                        setRunDurationSeconds(Math.min(59, parseInt(text) || 0));
                                                        if (text.length === 2) setShowRunDurationPicker(false);
                                                    }}
                                                    keyboardType="number-pad"
                                                    maxLength={2}
                                                />
                                            </View>
                                        </View>
                                    )}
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
                <Modal statusBarTranslucent={true}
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

                                {gymExercises.map((exercise, exerciseIndex) => (
                                    <View key={exerciseIndex} style={styles.exerciseCard}>
                                        <View style={styles.exerciseCardHeader}>
                                            <Text style={styles.exerciseNumber}>Exercise {exerciseIndex + 1}</Text>
                                            {gymExercises.length > 1 && (
                                                <TouchableOpacity onPress={() => removeGymExercise(exerciseIndex)}>
                                                    <Ionicons name="trash-outline" size={20} color="#E74C3C" />
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        <TextInput
                                            style={styles.textInput}
                                            placeholder="Exercise name (eg. Bench Press)"
                                            value={exercise.name}
                                            onChangeText={(text) => updateGymExerciseName(exerciseIndex, text)}
                                            placeholderTextColor={colors.textSecondary}
                                        />

                                        <Text style={styles.setsLabel}>Sets</Text>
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

                                        <TouchableOpacity
                                            style={styles.addSetButton}
                                            onPress={() => addSet(exerciseIndex)}
                                        >
                                            <Ionicons name="add-circle-outline" size={18} color={colors.sageGreen} />
                                            <Text style={styles.addSetText}>Add Set</Text>
                                        </TouchableOpacity>
                                    </View>
                                ))}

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
        marginBottom: 12,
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
        marginBottom: 12,
    },
    aiRecommendationBrief: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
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
        flex: 1,
        maxHeight: '90%',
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
        backgroundColor: colors.lightGray + '60',
        flexDirection: 'row',
        padding: 16,
        borderRadius: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.lightGray + '99',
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
        backgroundColor: colors.lightGray + '60',
        padding: 16,
        borderRadius: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.lightGray + '99',
    },
    workoutHeader: {
        flexDirection: 'row',
        marginBottom: 12,
        alignItems: 'flex-start',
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
    pickerContainer: {
        alignSelf: 'flex-start',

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
        justifyContent: 'center',
    },
    dateText: {
        color: colors.textPrimary,
        fontSize: 16,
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
    doneButton: {
        backgroundColor: colors.sageGreen,
        padding: 10,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 8,
        marginBottom: 8,
    },
    doneButtonText: {
        color: colors.background,
        fontSize: 16,
        fontWeight: '600',
    },
    pickerRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginTop: 8,
        marginBottom: 8,
    },
    pickerColumn: {
        alignItems: 'center',
        flex: 1,
    },
    pickerLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 8,
    },
    pickerInput: {
        backgroundColor: colors.backgroundLight,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 8,
        padding: 8,
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        textAlign: 'center',
        width: 50,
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
    viewAIPlanButton: {
        backgroundColor: colors.backgroundLight,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: colors.sageGreen,
    },
    viewAIPlanText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.sageGreen,
        marginLeft: 8,
    },
    planOverview: {
        backgroundColor: colors.softPink + '20',
        padding: 16,
        borderRadius: 12,
        marginBottom: 16,
    },
    planOverviewTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    planOverviewText: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
    },
    weekSection: {
        marginBottom: 24,
    },
    weekTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.sageGreen,
        marginBottom: 4,
    },
    weekFocus: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 12,
        fontStyle: 'italic',
    },
    planDayCard: {
        backgroundColor: colors.backgroundLight,
        padding: 14,
        borderRadius: 12,
        marginBottom: 10,
    },
    planDayHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    planDayNumber: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    intensityBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    intensityText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#fff',
        letterSpacing: 0.5,
    },
    planDayTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    planDayType: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.sageGreen,
        marginBottom: 6,
        letterSpacing: 1,
    },
    planDayDescription: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
    },
    planDayDetails: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 8,
        fontStyle: 'italic',
    },
    aiRecommendationText: {
        fontSize: 13,
        color: colors.sageGreen,
        marginLeft: 6,
        fontWeight: '600',
        flex: 1,
    },
    aiRecommendationSection: {
        marginTop: 5,
        marginBottom: 5,
    },
    aiRecommendationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        gap: 8,
    },
    aiRecommendationCard: {
        backgroundColor: colors.softPink + '20',
        padding: 16,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: colors.softPink + '80',
        shadowColor: colors.softPink,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 0,
    },
    aiCardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    aiCardTitleGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        marginRight: 8,
    },
    aiCardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.textPrimary,
        flex: 1,
    },
    aiTypeTag: {
        backgroundColor: colors.sageGreen + '15',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        alignSelf: 'flex-start',
        marginBottom: 10,
    },
    aiTypeText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.sageGreen,
        letterSpacing: 1,
    },
    aiCardDescription: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
    },
    aiDivider: {
        height: 1,
        backgroundColor: colors.sageGreen + '25',
        marginVertical: 12,
    },
    aiSectionBold: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
        marginTop: 4,
        marginBottom: 6,
    },
    aiSectionText: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
    },
    aiExerciseListTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 12,
    },
    aiExerciseItem: {
        marginBottom: 10,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
    },
    aiExerciseName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    aiExerciseSets: {
        fontSize: 14,
        color: colors.textPrimary,
        marginTop: 3,
    },
    aiExerciseExtra: {
        fontSize: 13,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginTop: 3,
    },
    markUnavailableButton: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        marginBottom: 16,
    },
    markUnavailableButtonText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#E74C3C',
        marginLeft: 6,
    },
    unavailableInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        marginBottom: 16,
    },
    unavailableLabel: {
        fontSize: 14,
        fontWeight: '500',
        color: '#E74C3C',
        marginLeft: 6,
        marginRight: 8,
    },
    loggedWorkoutsSection: {
        marginBottom: 16,
    },
});