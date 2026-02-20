/**
 * Notification Service - Local push notifications for workout and cycle reminders.
 *
 * Notification schedule (optimised for athlete routines):
 * - Workout reminder: 8:00 AM daily
 * - Cycle log reminder: 9:00 PM daily
 * - Period alert: scheduled dynamically based on cycle data
 * - Fertile window alert: scheduled dynamically based on cycle data
 *
 * Requires development build (not Expo Go) for expo-notifications to work.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = 'notificationSettings';

export interface NotificationSettings {
    workoutReminders: boolean;
    cycleReminders: boolean;
    periodAlert: boolean;
    fertileWindowAlert: boolean;
    logReminder: boolean;
}

const DEFAULT_SETTINGS: NotificationSettings = {
    workoutReminders: true,
    cycleReminders: true,
    periodAlert: true,
    fertileWindowAlert: true,
    logReminder: true,
};

// Configure foreground notification display
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});

async function requestPermissions(): Promise<boolean> {
    if (!Device.isDevice) {
        console.log('Notifications require a physical device');
        return false;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }

    return finalStatus === 'granted';
}

async function getSettings(): Promise<NotificationSettings> {
    try {
        const stored = await AsyncStorage.getItem(SETTINGS_KEY);
        if (stored) {
            return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
        }
        return DEFAULT_SETTINGS;
    } catch {
        return DEFAULT_SETTINGS;
    }
}

async function saveSettings(settings: NotificationSettings): Promise<void> {
    try {
        await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        await scheduleAllNotifications(settings);
    } catch (error) {
        console.error('Failed to save notification settings:', error);
    }
}

async function scheduleAllNotifications(settings: NotificationSettings): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();

    // Daily workout reminder at 8:00 AM
    if (settings.workoutReminders) {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: 'RuggHER — Training Day',
                body: 'Your personalised workout is ready. Check your plan and get after it!',
                sound: true,
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: 8,
                minute: 0,
            },
        });
    }

    // Daily cycle log reminder at 9:00 PM
    if (settings.cycleReminders && settings.logReminder) {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: 'RuggHER — Log Your Day',
                body: 'Take a moment to log your cycle. Consistent tracking improves your training insights.',
                sound: true,
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: 21,
                minute: 0,
            },
        });
    }
}

async function testNotification(): Promise<void> {
    await Notifications.scheduleNotificationAsync({
        content: {
            title: 'RuggHER',
            body: 'Notifications are working. You will receive workout and cycle reminders.',
            sound: true,
        },
        trigger: null,
    });
}

export default {
    requestPermissions,
    getSettings,
    saveSettings,
    testNotification,
};
