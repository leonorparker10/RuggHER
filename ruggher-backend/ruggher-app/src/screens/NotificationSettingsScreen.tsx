// src/screens/NotificationSettingsScreen.tsx
/**
 * Notification Settings Screen - Configure workout and cycle reminder preferences.
 *
 * Features:
 * - Workout reminders (daily at 8:00 AM)
 * - Cycle reminders: period alerts, fertile window alerts, daily log reminders
 * - Permission checking with warning banner if notifications disabled
 * - Test notification functionality
 * - Settings persist across app sessions
 * - Optimal notification times set automatically (no manual time picking)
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import notificationService, { NotificationSettings } from '../services/notificationService';

type Props = {
    navigation: any;
};

export default function NotificationSettingsScreen({ navigation }: Props) {
    const [settings, setSettings] = useState<NotificationSettings>({
        workoutReminders: true,
        cycleReminders: true,
        periodAlert: true,
        fertileWindowAlert: true,
        logReminder: true,
    });

    const [permissionsGranted, setPermissionsGranted] = useState(false);

    useEffect(() => {
        loadSettings();
        checkPermissions();
    }, []);

    const loadSettings = async () => {
        const savedSettings = await notificationService.getSettings();
        setSettings(savedSettings);
    };

    const checkPermissions = async () => {
        const granted = await notificationService.requestPermissions();
        setPermissionsGranted(granted);
    };

    const updateSettings = async (newSettings: Partial<NotificationSettings>) => {
        const updated = { ...settings, ...newSettings };
        setSettings(updated);
        await notificationService.saveSettings(updated);
    };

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
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Notifications</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {!permissionsGranted && (
                    <View style={styles.warningBanner}>
                        <Ionicons name="warning" size={20} color="#E67E22" />
                        <Text style={styles.warningText}>
                            Notifications are disabled. Enable them in your device settings.
                        </Text>
                    </View>
                )}

                {/* Workout Reminders */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="fitness" size={20} color={colors.sageGreen} />
                        <Text style={styles.sectionTitle}>Workout Reminders</Text>
                    </View>

                    <View style={styles.settingRow}>
                        <View style={styles.settingInfo}>
                            <Text style={styles.settingLabel}>Daily Workout Reminder</Text>
                            <Text style={styles.settingDescription}>
                                Sent at 8:00 AM to help you plan your training day
                            </Text>
                        </View>
                        <Switch
                            value={settings.workoutReminders}
                            onValueChange={(value) => updateSettings({ workoutReminders: value })}
                            trackColor={{ false: colors.lightGray, true: colors.sageGreen }}
                            thumbColor={colors.background}
                        />
                    </View>
                </View>

                {/* Cycle Reminders */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="calendar" size={20} color={colors.softPink} />
                        <Text style={styles.sectionTitle}>Cycle Reminders</Text>
                    </View>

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

                    {settings.cycleReminders && (
                        <>
                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Period Alert</Text>
                                    <Text style={styles.settingDescription}>
                                        Heads up 2 days before your predicted period
                                    </Text>
                                </View>
                                <Switch
                                    value={settings.periodAlert}
                                    onValueChange={(value) => updateSettings({ periodAlert: value })}
                                    trackColor={{ false: colors.lightGray, true: colors.softPink }}
                                    thumbColor={colors.background}
                                />
                            </View>

                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Fertile Window Alert</Text>
                                    <Text style={styles.settingDescription}>
                                        Know when you enter your fertile window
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

                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.settingLabel}>Daily Log Reminder</Text>
                                    <Text style={styles.settingDescription}>
                                        Evening reminder at 9:00 PM to log your cycle
                                    </Text>
                                </View>
                                <Switch
                                    value={settings.logReminder}
                                    onValueChange={(value) => updateSettings({ logReminder: value })}
                                    trackColor={{ false: colors.lightGray, true: colors.softPink }}
                                    thumbColor={colors.background}
                                />
                            </View>
                        </>
                    )}
                </View>


                <Text style={styles.footerNote}>
                    Notification times are optimised for athlete routines. Workout reminders arrive in the morning, cycle reminders in the evening.
                </Text>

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
    footerNote: {
        fontSize: 12,
        color: colors.textSecondary,
        textAlign: 'center',
        marginHorizontal: 32,
        marginTop: 16,
        lineHeight: 18,
    },
});
