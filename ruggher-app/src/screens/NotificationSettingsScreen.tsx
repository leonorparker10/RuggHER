// src/screens/NotificationSettingsScreen.tsx
/**
 * Notification Settings Screen - Configure workout and cycle reminder preferences.
 *
 * Features:
 * - Workout reminders with customisable time (daily)
 * - Cycle reminders: period alerts, fertile window alerts, daily log reminders
 * - Time pickers for reminder scheduling (24-hour format)
 * - Permission checking with warning banner if notifications disabled
 * - Test notification functionality
 * - Settings persist across app sessions
 *
 * Notification Types:
 * - Daily workout reminder (default: 18:00)
 * - Period alert (2 days before predicted period)
 * - Fertile window alert (entering fertile phase)
 * - Daily log reminder (default: 21:00)
 *
 * Accessed from Settings screen via modal navigation.
 */

import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Alert,
    Switch,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors } from '../theme/colors';
import notificationService, { NotificationSettings } from '../services/notificationService';

type Props = {
    navigation: any;
};

export default function NotificationSettingsScreen({ navigation }: Props) {
    // Notification settings state
    const [settings, setSettings] = useState<NotificationSettings>({
        workoutReminders: true,
        workoutReminderTime: '18:00',
        cycleReminders: true,
        periodAlert: true,
        fertileWindowAlert: true,
        logReminder: true,
        logReminderTime: '21:00',
    });

    // Time picker states
    const [showWorkoutTimePicker, setShowWorkoutTimePicker] = useState(false);
    const [showLogTimePicker, setShowLogTimePicker] = useState(false);

    // Permission state
    const [permissionsGranted, setPermissionsGranted] = useState(false);

    /**
     * Load saved settings and check notification permissions on mount.
     */
    useEffect(() => {
        loadSettings();
        checkPermissions();
    }, []);

    /**
     * Load notification settings from storage.
     */
    const loadSettings = async () => {
        const savedSettings = await notificationService.getSettings();
        setSettings(savedSettings);
    };

    /**
     * Check notification permissions and show warning if disabled.
     */
    const checkPermissions = async () => {
        const granted = await notificationService.requestPermissions();
        setPermissionsGranted(granted);
        if (!granted) {
            Alert.alert(
                'Notifications Disabled',
                'Please enable notifications in your device settings to receive reminders.',
                [{ text: 'OK' }]
            );
        }
    };

    /**
     * Update settings and persist to storage.
     */
    const updateSettings = async (newSettings: Partial<NotificationSettings>) => {
        const updated = { ...settings, ...newSettings };
        setSettings(updated);
        await notificationService.saveSettings(updated);
    };

    /**
     * Parse time string (HH:MM) to Date object for time picker.
     */
    const parseTime = (timeString: string): Date => {
        const [hours, minutes] = timeString.split(':').map(Number);
        const date = new Date();
        date.setHours(hours, minutes, 0, 0);
        return date;
    };

    /**
     * Format Date object to time string (HH:MM).
     */
    const formatTime = (date: Date): string => {
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    /**
     * Handle workout reminder time selection.
     */
    const handleWorkoutTimeChange = (event: any, selectedDate?: Date) => {
        setShowWorkoutTimePicker(Platform.OS === 'ios');
        if (selectedDate) {
            const timeString = formatTime(selectedDate);
            updateSettings({ workoutReminderTime: timeString });
        }
    };

    /**
     * Handle log reminder time selection.
     */
    const handleLogTimeChange = (event: any, selectedDate?: Date) => {
        setShowLogTimePicker(Platform.OS === 'ios');
        if (selectedDate) {
            const timeString = formatTime(selectedDate);
            updateSettings({ logReminderTime: timeString });
        }
    };

    /**
     * Send test notification to verify setup.
     */
    const testNotifications = async () => {
        await notificationService.testNotification();
        Alert.alert(
            'Test Notification Sent!',
            'You should see a notification in a few seconds.',
            [{ text: 'OK' }]
        );
    };

    return (
        <View style={styles.container}>
            {/* Header with back button */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Notifications</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Permission Warning Banner */}
                {!permissionsGranted && (
                    <View style={styles.warningBanner}>
                        <Ionicons name="warning" size={20} color="#E67E22" />
                        <Text style={styles.warningText}>
                            Notifications are disabled. Enable them in your device settings.
                        </Text>
                    </View>
                )}

                {/* Workout Reminders Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="fitness" size={20} color={colors.sageGreen} />
                        <Text style={styles.sectionTitle}>Workout Reminders</Text>
                    </View>

                    {/* Daily workout reminder toggle */}
                    <View style={styles.settingRow}>
                        <View style={styles.settingInfo}>
                            <Text style={styles.settingLabel}>Daily Workout Reminder</Text>
                            <Text style={styles.settingDescription}>
                                Get reminded to train every day
                            </Text>
                        </View>
                        <Switch
                            value={settings.workoutReminders}
                            onValueChange={(value) => updateSettings({ workoutReminders: value })}
                            trackColor={{ false: colors.lightGray, true: colors.sageGreen }}
                            thumbColor={colors.background}
                        />
                    </View>

                    {/* Time picker for workout reminder (shown when enabled) */}
                    {settings.workoutReminders && (
                        <TouchableOpacity
                            style={styles.timePickerButton}
                            onPress={() => setShowWorkoutTimePicker(true)}
                        >
                            <Ionicons name="time" size={20} color={colors.textSecondary} />
                            <Text style={styles.timePickerText}>
                                Reminder Time: {settings.workoutReminderTime}
                            </Text>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    )}

                    {showWorkoutTimePicker && (
                        <DateTimePicker
                            value={parseTime(settings.workoutReminderTime)}
                            mode="time"
                            is24Hour={true}
                            display="default"
                            onChange={handleWorkoutTimeChange}
                        />
                    )}
                </View>

                {/* Cycle Reminders Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="calendar" size={20} color={colors.softPink} />
                        <Text style={styles.sectionTitle}>Cycle Reminders</Text>
                    </View>

                    {/* Master toggle for all cycle reminders */}
                    <View style={styles.settingRow}>
                        <View style={styles.settingInfo}>
                            <Text style={styles.settingLabel}>Cycle Reminders</Text>
                            <Text style={styles.settingDescription}>
                                Enable all cycle-related notifications
                            </Text>
                        </View>
                        <Switch
                            value={settings.cycleReminders}
                            onValueChange={(value) => updateSettings({ cycleReminders: value })}
                            trackColor={{ false: colors.lightGray, true: colors.softPink }}
                            thumbColor={colors.background}
                        />
                    </View>

                    {/* Individual cycle reminder settings (shown when master toggle enabled) */}
                    {settings.cycleReminders && (
                        <>
                            {/* Period alert (2 days before) */}
                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Period Alert</Text>
                                    <Text style={styles.settingDescription}>
                                        Alert 2 days before your period
                                    </Text>
                                </View>
                                <Switch
                                    value={settings.periodAlert}
                                    onValueChange={(value) => updateSettings({ periodAlert: value })}
                                    trackColor={{ false: colors.lightGray, true: colors.softPink }}
                                    thumbColor={colors.background}
                                />
                            </View>

                            {/* Fertile window alert */}
                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Fertile Window Alert</Text>
                                    <Text style={styles.settingDescription}>
                                        Alert when entering fertile window
                                    </Text>
                                </View>
                                <Switch
                                    value={settings.fertileWindowAlert}
                                    onValueChange={(value) =>
                                        updateSettings({ fertileWindowAlert: value })
                                    }
                                    trackColor={{ false: colors.lightGray, true: colors.softPink }}
                                    thumbColor={colors.background}
                                />
                            </View>

                            {/* Daily log reminder */}
                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Daily Log Reminder</Text>
                                    <Text style={styles.settingDescription}>
                                        Reminder to log your cycle data
                                    </Text>
                                </View>
                                <Switch
                                    value={settings.logReminder}
                                    onValueChange={(value) => updateSettings({ logReminder: value })}
                                    trackColor={{ false: colors.lightGray, true: colors.softPink }}
                                    thumbColor={colors.background}
                                />
                            </View>

                            {/* Time picker for log reminder (shown when enabled) */}
                            {settings.logReminder && (
                                <TouchableOpacity
                                    style={styles.timePickerButton}
                                    onPress={() => setShowLogTimePicker(true)}
                                >
                                    <Ionicons name="time" size={20} color={colors.textSecondary} />
                                    <Text style={styles.timePickerText}>
                                        Log Reminder Time: {settings.logReminderTime}
                                    </Text>
                                    <Ionicons
                                        name="chevron-forward"
                                        size={20}
                                        color={colors.textSecondary}
                                    />
                                </TouchableOpacity>
                            )}

                            {showLogTimePicker && (
                                <DateTimePicker
                                    value={parseTime(settings.logReminderTime)}
                                    mode="time"
                                    is24Hour={true}
                                    display="default"
                                    onChange={handleLogTimeChange}
                                />
                            )}
                        </>
                    )}
                </View>

                {/* Test Notification Button */}
                <TouchableOpacity style={styles.testButton} onPress={testNotifications}>
                    <Ionicons name="notifications-outline" size={20} color={colors.background} />
                    <Text style={styles.testButtonText}>Send Test Notification</Text>
                </TouchableOpacity>

                <View style={{ height: 40 }} />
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
        backgroundColor: colors.background,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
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
    warningBanner: {
        backgroundColor: '#FFF3CD',
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        marginHorizontal: 16,
        marginTop: 16,
        borderRadius: 12,
        gap: 12,
    },
    warningText: {
        flex: 1,
        fontSize: 13,
        color: '#856404',
        lineHeight: 18,
    },
    section: {
        backgroundColor: colors.background,
        marginHorizontal: 16,
        marginTop: 16,
        borderRadius: 16,
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
        gap: 8,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.backgroundLight,
    },
    settingInfo: {
        flex: 1,
        marginRight: 12,
    },
    settingLabel: {
        fontSize: 16,
        fontWeight: '500',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    settingDescription: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    timePickerButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.backgroundLight,
        padding: 14,
        borderRadius: 12,
        marginTop: 12,
    },
    timePickerText: {
        flex: 1,
        fontSize: 15,
        color: colors.textPrimary,
        marginLeft: 12,
    },
    testButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.sageGreen,
        marginHorizontal: 16,
        marginTop: 24,
        padding: 16,
        borderRadius: 12,
        gap: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    testButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
    },
});