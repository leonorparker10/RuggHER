// src/screens/SettingsScreen.tsx
/**
 * Settings Screen - Main settings hub with account and app configuration.
 *
 * Sections:
 * - Account: Profile editing, password management
 * - Health Integration: Apple Health connection (placeholder)
 * - Notifications: Reminder settings (currently hidden via SHOW_NOTIFICATIONS flag)
 * - Data & Privacy: Terms & conditions
 * - App Info: Version display
 * - Account Actions: Logout and account deletion
 *
 * Features:
 * - Navigation to modal screens for detailed settings
 * - Confirmation dialogues for destructive actions (logout, delete account)
 * - Apple Health integration placeholder (coming soon)
 * - Account deletion permanently removes all user data
 *
 * Navigation resets to Auth flow after logout or account deletion.
 * Main tab in bottom navigation.
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Alert,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { authService, userService } from '../services/api';
import { useFocusEffect } from '@react-navigation/native';
import { initializeHealthKit } from '../services/healthService';

type Props = {
    navigation: any;
};


export default function SettingsScreen({ navigation }: Props) {
    // Health integration state (placeholder for future Apple Health feature)
    const [appleHealthConnected, setAppleHealthConnected] = useState(false);

    // Feature flag: Set to true to show notifications section
    const SHOW_NOTIFICATIONS = true;

    /**
     * Show Apple Health integration coming soon alert.
     * Placeholder for future Apple Health/HealthKit integration.
     */
    const handleConnectAppleHealth = async () => {
        const success = await initializeHealthKit();
        if (success) {
            setAppleHealthConnected(true);
            Alert.alert('Connected', `${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'} has been connected successfully!`);
        } else {
            Alert.alert('Error', `Could not connect to ${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}. Make sure you have granted permissions in Settings.`);
        }
    };

    /**
     * Disconnect Apple Health with confirmation.
     * Currently only updates local state (placeholder functionality).
     */
    const handleDisconnectAppleHealth = () => {
        Alert.alert(
            `Disconnect ${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}`,
            `Are you sure you want to disconnect ${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: () => {
                        setAppleHealthConnected(false);
                        Alert.alert('Disconnected', `${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'} has been disconnected`);
                    },
                },
            ]
        );
    };

    /**
     * Navigate to Change Password modal screen.
     */
    const handleChangePassword = () => {
        navigation.navigate('ChangePassword');
    };

    /**
     * Delete account with confirmation.
     * Permanently deletes all user data and returns to authentication flow.
     */
    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'Are you sure you want to delete your account? This action cannot be undone and all your data will be permanently deleted.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await userService.deleteAccount();
                            await authService.logout();
                            Alert.alert('Account Deleted', 'Your account has been deleted.');
                            navigation.reset({
                                index: 0,
                                routes: [{ name: 'Auth' }],
                            });
                        } catch (error) {
                            console.error('Error deleting account:', error);
                            Alert.alert('Error', 'Failed to delete account');
                        }
                    },
                },
            ]
        );
    };

    /**
     * Logout with confirmation.
     * Clears authentication token and returns to login screen.
     */
    const handleLogout = () => {
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await authService.logout();
                            navigation.reset({
                                index: 0,
                                routes: [{ name: 'Auth' }],
                            });
                        } catch (error) {
                            console.error('Error logging out:', error);
                            Alert.alert('Error', 'Failed to logout');
                        }
                    },
                },
            ]
        );
    };

    return (
        <View style={styles.container}>
            {/* Header with back button */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Settings</Text>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Account Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>ACCOUNT</Text>

                    <TouchableOpacity
                        style={styles.settingItem}
                        onPress={() => navigation.navigate('EditProfile')}
                    >
                        <View style={styles.settingLeft}>
                            <Ionicons name="person-outline" size={22} color={colors.textPrimary} />
                            <Text style={styles.settingText}>Edit Profile</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.settingItem}
                        onPress={handleChangePassword}
                    >
                        <View style={styles.settingLeft}>
                            <Ionicons name="lock-closed-outline" size={22} color={colors.textPrimary} />
                            <Text style={styles.settingText}>Change Password</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>
                </View>

                {/* Health Integration Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>HEALTH INTEGRATION</Text>

                    {appleHealthConnected ? (
                        // Connected state (shows disconnect option)
                        <View style={styles.settingItem}>
                            <View style={styles.settingLeft}>
                                <Ionicons name="fitness" size={22} color={colors.sageGreen} />
                                <View>
                                    <Text style={styles.settingText}>{Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}</Text>
                                    <Text style={styles.connectedText}>Connected</Text>
                                </View>
                            </View>
                            <TouchableOpacity onPress={handleDisconnectAppleHealth}>
                                <Text style={styles.disconnectText}>Disconnect</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        // Disconnected state (shows connect option)
                        <TouchableOpacity
                            style={styles.settingItem}
                            onPress={handleConnectAppleHealth}
                        >
                            <View style={styles.settingLeft}>
                                <Ionicons name="fitness-outline" size={22} color={colors.textSecondary} />
                                <Text style={styles.settingText}>{Platform.OS === 'ios' ? 'Connect Apple Health' : 'Connect Health Connect'}</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Notifications Section - Currently Hidden */}
                {/* Change SHOW_NOTIFICATIONS to true to enable this section */}
                {SHOW_NOTIFICATIONS && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>NOTIFICATIONS</Text>

                        <TouchableOpacity
                            style={styles.settingItem}
                            onPress={() => navigation.navigate('NotificationSettings')}
                        >
                            <View style={styles.settingLeft}>
                                <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
                                <Text style={styles.settingText}>Notification Settings</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                )}

                {/* Data & Privacy Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>DATA & PRIVACY</Text>

                    <TouchableOpacity
                        style={styles.settingItem}
                        onPress={() => navigation.navigate('Terms')}
                    >
                        <View style={styles.settingLeft}>
                            <Ionicons name="document-text-outline" size={22} color={colors.textPrimary} />
                            <Text style={styles.settingText}>Terms & Conditions</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>
                </View>

                {/* App Info Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>APP INFO</Text>

                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Version</Text>
                        <Text style={styles.infoValue}>1.0.0</Text>
                    </View>
                </View>

                {/* Account Actions Section */}
                <View style={styles.section}>
                    <TouchableOpacity
                        style={styles.logoutButton}
                        onPress={handleLogout}
                    >
                        <Ionicons name="log-out-outline" size={22} color={colors.textPrimary} />
                        <Text style={styles.logoutText}>Logout</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={handleDeleteAccount}
                    >
                        <Ionicons name="trash-outline" size={22} color="#E74C3C" />
                        <Text style={styles.deleteText}>Delete Account</Text>
                    </TouchableOpacity>
                </View>

                <Text style={styles.copyright}>© 2026 Leonor Parker. All rights reserved.</Text>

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
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        backgroundColor: colors.background,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.black,
    },
    scrollView: {
        flex: 1,
    },
    section: {
        marginTop: 24,
        paddingHorizontal: 16,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        letterSpacing: 1,
        marginBottom: 12,
        paddingLeft: 4,
    },
    settingItem: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderRadius: 12,
        marginBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    settingLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    settingText: {
        fontSize: 16,
        color: colors.textPrimary,
        marginLeft: 12,
        fontWeight: '500',
    },
    connectedText: {
        fontSize: 12,
        color: colors.sageGreen,
        marginLeft: 12,
        marginTop: 2,
    },
    disconnectText: {
        fontSize: 14,
        color: '#E74C3C',
        fontWeight: '600',
    },
    infoItem: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    infoLabel: {
        fontSize: 16,
        color: colors.textPrimary,
        fontWeight: '500',
    },
    infoValue: {
        fontSize: 16,
        color: colors.textSecondary,
    },
    logoutButton: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    logoutText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginLeft: 8,
    },
    deleteButton: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E74C3C',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    deleteText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#E74C3C',
        marginLeft: 8,
    },
    copyright: {
        textAlign: 'center',
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 24,
    },
});