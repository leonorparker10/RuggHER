/**
 * Notification Service - Stub for Expo Go compatibility
 *
 * Note: Push notifications are not supported in Expo Go as of SDK 53.
 * To use notifications, you need to create a development build.
 *
 * This stub file prevents import errors while maintaining the service interface.
 */

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Request notification permissions (stub)
 */
export async function requestNotificationPermissions(): Promise<boolean> {
    console.log('Notifications not available in Expo Go');
    return false;
}

/**
 * Schedule a workout reminder (stub)
 */
export async function scheduleWorkoutReminder(
    workoutTime: Date,
    workoutType: string
): Promise<void> {
    console.log('Notification scheduling not available in Expo Go');
}

/**
 * Cancel all scheduled notifications (stub)
 */
export async function cancelAllNotifications(): Promise<void> {
    console.log('Notification cancellation not available in Expo Go');
}

/**
 * Get notification settings from storage
 */
export async function getNotificationSettings() {
    try {
        const settings = await AsyncStorage.getItem('notificationSettings');
        return settings ? JSON.parse(settings) : {
            workoutReminders: false,
            cycleReminders: false,
            injuryAlerts: false,
        };
    } catch (error) {
        return {
            workoutReminders: false,
            cycleReminders: false,
            injuryAlerts: false,
        };
    }
}

/**
 * Save notification settings to storage
 */
export async function saveNotificationSettings(settings: {
    workoutReminders: boolean;
    cycleReminders: boolean;
    injuryAlerts: boolean;
}): Promise<void> {
    try {
        await AsyncStorage.setItem('notificationSettings', JSON.stringify(settings));
    } catch (error) {
        console.error('Failed to save notification settings:', error);
    }
}

/**
 * Check if notifications are enabled (always false in Expo Go)
 */
export async function areNotificationsEnabled(): Promise<boolean> {
    return false;
}