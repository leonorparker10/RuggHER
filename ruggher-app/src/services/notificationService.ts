// src/services/notificationService.ts
/**
 * Notification Service - Push notification management for workout and cycle reminders.
 *
 * Features:
 * - Permission handling for iOS and Android
 * - Scheduled recurring notifications (daily workout and cycle log reminders)
 * - Dynamic notifications (period alerts, fertile window, injury risk)
 * - Android notification channels with custom importance and vibration
 * - Settings persistence in AsyncStorage
 * - Notification cancellation and rescheduling
 *
 * Notification Types:
 * - Workout reminders: Daily at user-set time (default 18:00)
 * - Cycle log reminders: Daily at user-set time (default 21:00)
 * - Period alerts: 2 days before predicted period
 * - Fertile window alerts: When entering fertile phase
 * - Injury risk alerts: Based on calculated risk level
 * - Workout completion: Reminder to log completed workouts
 *
 * Android Channels:
 * - default: General notifications
 * - workout: High priority workout reminders
 * - cycle: Normal priority cycle tracking
 *
 * Settings stored in AsyncStorage with key 'notificationSettings'.
 * Singleton pattern - exported as single instance.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Configure global notification handler.
 * All notifications will show alerts, play sound, and update badge.
 */
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

/**
 * Notification settings interface.
 * Controls which notifications are enabled and their scheduling times.
 */
export interface NotificationSettings {
    workoutReminders: boolean;
    workoutReminderTime: string; // HH:MM format (24-hour)
    cycleReminders: boolean;
    periodAlert: boolean; // Alert 2 days before predicted period
    fertileWindowAlert: boolean;
    logReminder: boolean; // Daily reminder to log cycle data
    logReminderTime: string; // HH:MM format (24-hour)
}

/**
 * Default notification settings.
 * Applied when user first enables notifications or settings are not found.
 */
const DEFAULT_SETTINGS: NotificationSettings = {
    workoutReminders: true,
    workoutReminderTime: '18:00', // 6 PM
    cycleReminders: true,
    periodAlert: true,
    fertileWindowAlert: true,
    logReminder: true,
    logReminderTime: '21:00', // 9 PM
};

/**
 * Notification Service Class
 * Manages all push notification functionality for the app.
 * Singleton pattern - use the exported instance.
 */
class NotificationService {
    /**
     * Request notification permissions from OS.
     * Creates Android notification channels if on Android.
     *
     * @returns true if permissions granted, false otherwise
     */
    async requestPermissions(): Promise<boolean> {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            return false;
        }

        // Create Android notification channels (no-op on iOS)
        if (Platform.OS === 'android') {
            // Default channel
            await Notifications.setNotificationChannelAsync('default', {
                name: 'default',
                importance: Notifications.AndroidImportance.HIGH,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FF69B4',
            });

            // Workout channel (high priority)
            await Notifications.setNotificationChannelAsync('workout', {
                name: 'Workout Reminders',
                importance: Notifications.AndroidImportance.HIGH,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#7FB069',
            });

            // Cycle tracking channel (normal priority)
            await Notifications.setNotificationChannelAsync('cycle', {
                name: 'Cycle Tracking',
                importance: Notifications.AndroidImportance.DEFAULT,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FFB6C1',
            });
        }

        return true;
    }

    /**
     * Load notification settings from AsyncStorage.
     * Returns default settings if none exist or loading fails.
     *
     * @returns Notification settings object
     */
    async getSettings(): Promise<NotificationSettings> {
        try {
            const settingsStr = await AsyncStorage.getItem('notificationSettings');
            if (settingsStr) {
                return JSON.parse(settingsStr);
            }
        } catch (error) {
            console.error('Error getting notification settings:', error);
        }
        return DEFAULT_SETTINGS;
    }

    /**
     * Save notification settings to AsyncStorage.
     * Automatically reschedules all notifications with new settings.
     *
     * @param settings - Updated notification settings
     */
    async saveSettings(settings: NotificationSettings): Promise<void> {
        try {
            await AsyncStorage.setItem('notificationSettings', JSON.stringify(settings));
            // Reschedule all notifications with new settings
            await this.scheduleAllNotifications(settings);
        } catch (error) {
            console.error('Error saving notification settings:', error);
        }
    }

    /**
     * Schedule all recurring notifications based on settings.
     * Cancels all existing notifications first to avoid duplicates.
     *
     * @param settings - Notification settings to apply
     */
    async scheduleAllNotifications(settings: NotificationSettings): Promise<void> {
        // Cancel all existing notifications
        await Notifications.cancelAllScheduledNotificationsAsync();

        // Schedule workout reminders if enabled
        if (settings.workoutReminders) {
            await this.scheduleWorkoutReminders(settings.workoutReminderTime);
        }

        // Schedule cycle reminders if enabled
        if (settings.cycleReminders) {
            if (settings.logReminder) {
                await this.scheduleCycleLogReminder(settings.logReminderTime);
            }
        }
    }

    /**
     * Schedule daily workout reminder.
     * Repeats every day at specified time.
     *
     * @param time - Time in HH:MM format (24-hour)
     */
    async scheduleWorkoutReminders(time: string): Promise<void> {
        const [hours, minutes] = time.split(':').map(Number);

        await Notifications.scheduleNotificationAsync({
            content: {
                title: '🏃‍♀️ Time for Training!',
                body: 'Ready for your workout? Let\'s get stronger!',
                sound: true,
                priority: Notifications.AndroidNotificationPriority.HIGH,
                categoryIdentifier: 'workout',
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: hours,
                minute: minutes,
                repeats: true,
            },
        });

        console.log(`Scheduled daily workout reminder at ${time}`);
    }

    /**
     * Schedule daily cycle log reminder.
     * Repeats every day at specified time.
     *
     * @param time - Time in HH:MM format (24-hour)
     */
    async scheduleCycleLogReminder(time: string): Promise<void> {
        const [hours, minutes] = time.split(':').map(Number);

        await Notifications.scheduleNotificationAsync({
            content: {
                title: '📅 Cycle Tracking Reminder',
                body: 'Don\'t forget to log your day!',
                sound: true,
                categoryIdentifier: 'cycle',
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: hours,
                minute: minutes,
                repeats: true,
            },
        });

        console.log(`Scheduled daily cycle log reminder at ${time}`);
    }

    /**
     * Schedule period alert notification.
     * Only shows if period is 1-2 days away and setting is enabled.
     * Cancels previous period alerts before scheduling new one.
     *
     * @param daysUntil - Days until predicted period start
     */
    async schedulePeriodAlert(daysUntil: number): Promise<void> {
        const settings = await this.getSettings();
        if (!settings.cycleReminders || !settings.periodAlert) {
            return;
        }

        // Cancel previous period alerts
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        for (const notification of scheduled) {
            if (notification.content.categoryIdentifier === 'period-alert') {
                await Notifications.cancelScheduledNotificationAsync(notification.identifier);
            }
        }

        // Schedule alert if period is 1-2 days away
        if (daysUntil <= 2 && daysUntil > 0) {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: '🩸 Period Alert',
                    body: `Your period is expected in ${daysUntil} day${daysUntil > 1 ? 's' : ''}. Time to prepare!`,
                    sound: true,
                    categoryIdentifier: 'period-alert',
                },
                trigger: {
                    seconds: 5, // Show immediately (after 5 seconds)
                },
            });
        }
    }

    /**
     * Schedule fertile window alert notification.
     * Shows immediately if user enters fertile window and setting is enabled.
     *
     * @param isInFertileWindow - true if currently in fertile window
     */
    async scheduleFertileWindowAlert(isInFertileWindow: boolean): Promise<void> {
        const settings = await this.getSettings();
        if (!settings.cycleReminders || !settings.fertileWindowAlert) {
            return;
        }

        if (isInFertileWindow) {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: '🌸 Fertile Window',
                    body: 'You\'re in your fertile window. Extra care with training intensity!',
                    sound: true,
                    categoryIdentifier: 'fertile-window',
                },
                trigger: {
                    seconds: 5, // Show immediately
                },
            });
        }
    }

    /**
     * Schedule workout completion reminder.
     * Reminds user to log completed workout in app.
     *
     * @param workoutType - Type of workout (e.g., 'Run', 'Gym Session')
     */
    async scheduleWorkoutCompletionReminder(workoutType: string): Promise<void> {
        const settings = await this.getSettings();
        if (!settings.workoutReminders) {
            return;
        }

        await Notifications.scheduleNotificationAsync({
            content: {
                title: '💪 Great Job!',
                body: `${workoutType} completed! Don't forget to log it in RuggHER.`,
                sound: true,
                categoryIdentifier: 'workout',
            },
            trigger: {
                seconds: 5, // Show immediately
            },
        });
    }

    /**
     * Send injury risk alert notification.
     * Shows colour-coded message based on risk level.
     *
     * @param riskLevel - 'low', 'moderate', or 'high'
     */
    async sendInjuryRiskAlert(riskLevel: 'low' | 'moderate' | 'high'): Promise<void> {
        const messages = {
            low: 'Your injury risk is low. Good time for intense training! 💚',
            moderate: 'Your injury risk is moderate. Consider lighter training today. 💛',
            high: 'Your injury risk is high. Focus on recovery today! ❤️',
        };

        await Notifications.scheduleNotificationAsync({
            content: {
                title: '⚠️ Injury Risk Alert',
                body: messages[riskLevel],
                sound: true,
                categoryIdentifier: 'injury-risk',
            },
            trigger: {
                seconds: 5, // Show immediately
            },
        });
    }

    /**
     * Send test notification.
     * Used to verify notifications are working correctly.
     * Shows after 2 seconds.
     */
    async testNotification(): Promise<void> {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: '✅ Notifications Enabled!',
                body: 'You\'ll receive reminders for workouts and cycle tracking.',
                sound: true,
            },
            trigger: {
                seconds: 2,
            },
        });
    }

    /**
     * Cancel all scheduled notifications.
     * Used when disabling notifications or clearing all reminders.
     */
    async cancelAllNotifications(): Promise<void> {
        await Notifications.cancelAllScheduledNotificationsAsync();
        console.log('All notifications cancelled');
    }

    /**
     * Get all currently scheduled notifications.
     * Useful for debugging and displaying scheduled reminders to user.
     *
     * @returns Array of scheduled notification requests
     */
    async getScheduledNotifications(): Promise<Notifications.NotificationRequest[]> {
        return await Notifications.getAllScheduledNotificationsAsync();
    }
}

/**
 * Exported singleton instance.
 * Use this instance throughout the app for all notification operations.
 */
export default new NotificationService();