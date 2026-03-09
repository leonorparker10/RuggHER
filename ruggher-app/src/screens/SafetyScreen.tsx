// src/screens/SafetyScreen.tsx
/**
 * Safety Screen - Emergency alert system with contact management.
 *
 * Features:
 * - Emergency alert button (hold for 3 seconds)
 * - Automatic GPS location capture and sharing via SMS
 * - Emergency contacts management with priority system
 * - One-tap calling functionality
 * - SMS fallback to phone call if messaging unavailable
 * - Phone number validation and formatting (UK/US formats)
 *
 * Emergency Alert Flow:
 * 1. User holds button for 3 seconds (visual countdown)
 * 2. Requests location permissions (if not granted)
 * 3. Captures GPS coordinates with high accuracy
 * 4. Generates SMS with location and Google Maps link
 * 5. Sends to primary contact (priority 1)
 * 6. Offers to call additional contacts or fallback to direct call
 *
 * Main tab in bottom navigation.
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
    Linking,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { colors } from '../theme/colors';
import { safetyContactsService } from '../services/api';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type EmergencyContact = {
    id: number;
    name: string;
    relationship: string;
    phone: string;
    priority: number;
};

export default function SafetyScreen() {
    // Data states
    const [loading, setLoading] = useState(true);
    const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);

    // UI states
    const [addContactModalVisible, setAddContactModalVisible] = useState(false);
    const [holding, setHolding] = useState(false);
    const [countdown, setCountdown] = useState(3);

    // Add contact form states
    const [contactName, setContactName] = useState('');
    const [contactRelationship, setContactRelationship] = useState('');
    const [contactPhone, setContactPhone] = useState('');

    // Timers for hold button (3-second countdown)
    let holdTimer: NodeJS.Timeout;
    let countdownTimer: NodeJS.Timeout;

    /**
     * Reload contacts when screen gains focus.
     */
    useFocusEffect(
        React.useCallback(() => {
            loadContacts();
        }, [])
    );

    /**
     * Load emergency contacts from API sorted by priority.
     */
    const loadContacts = async () => {
        try {
            setLoading(true);
            const data = await safetyContactsService.getContacts();
            setEmergencyContacts(data);
        } catch (error) {
            console.error('Error loading contacts:', error);
            Alert.alert('Error', 'Failed to load emergency contacts');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Sanitise phone input (allow only digits, +, spaces, hyphens).
     */
    const handlePhoneChange = (text: string) => {
        const cleaned = text.replace(/[^\d+\s-]/g, '');
        setContactPhone(cleaned);
    };

    /**
     * Validate and add new emergency contact.
     * Phone number must have at least 10 digits.
     */
    const handleAddContact = async () => {
        if (!contactName || !contactPhone) {
            Alert.alert('Error', 'Please fill in name and phone number');
            return;
        }

        // Validate phone length (minimum 10 digits)
        const digitsOnly = contactPhone.replace(/\D/g, '');
        if (digitsOnly.length < 10) {
            Alert.alert('Error', 'Please enter a valid phone number');
            return;
        }

        try {
            const priority = emergencyContacts.length + 1;
            await safetyContactsService.createContact(
                contactName,
                digitsOnly,
                contactRelationship || 'Emergency Contact',
                priority
            );

            Alert.alert('Success', 'Emergency contact added');

            // Reset form
            setContactName('');
            setContactRelationship('');
            setContactPhone('');
            setAddContactModalVisible(false);

            // Reload contacts
            loadContacts();
        } catch (error) {
            console.error('Error adding contact:', error);
            Alert.alert('Error', 'Failed to add contact');
        }
    };

    /**
     * Start emergency alert countdown when button pressed.
     * Visual countdown from 3 to 0, triggers alert at 0.
     */
    const handlePressIn = () => {
        setHolding(true);
        setCountdown(3);

        // Start visual countdown (1 second intervals)
        let count = 3;
        countdownTimer = setInterval(() => {
            count--;
            setCountdown(count);
            if (count <= 0) {
                clearInterval(countdownTimer);
            }
        }, 1000);

        // Trigger emergency after 3 seconds
        holdTimer = setTimeout(() => {
            triggerEmergency();
        }, 3000);
    };

    /**
     * Cancel emergency alert if button released early.
     */
    const handlePressOut = () => {
        setHolding(false);
        setCountdown(3);
        clearTimeout(holdTimer);
        clearInterval(countdownTimer);
    };

    /**
     * Trigger emergency alert: capture GPS and send SMS to primary contact.
     *
     * Flow:
     * 1. Request location permissions
     * 2. Get high-accuracy GPS coordinates
     * 3. Generate emergency message with location and Google Maps link
     * 4. Send SMS to primary contact (priority 1)
     * 5. Offer options to call additional contacts or fallback to direct call
     */
    const triggerEmergency = async () => {
        clearTimeout(holdTimer);
        clearInterval(countdownTimer);
        setHolding(false);
        setCountdown(3);

        if (emergencyContacts.length === 0) {
            Alert.alert(
                'No Emergency Contacts',
                'Please add emergency contacts first.',
                [{ text: 'OK' }]
            );
            return;
        }

        try {
            // Request location permission
            const { status } = await Location.requestForegroundPermissionsAsync();

            let locationString = "Location unavailable";
            let mapsLink = "";

            if (status === 'granted') {
                // Get current GPS location with high accuracy
                const location = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.High,
                });

                const lat = location.coords.latitude.toFixed(6);
                const lng = location.coords.longitude.toFixed(6);

                locationString = `${lat}, ${lng}`;
                mapsLink = `https://maps.google.com/?q=${lat},${lng}`;
            }

            // Get user name from stored profile data
            const userDataStr = await AsyncStorage.getItem('userData');
            const userData = userDataStr ? JSON.parse(userDataStr) : null;
            const userName = userData ? `${userData.first_name} ${userData.last_name}` : 'I';

            // Create emergency SMS message
            const message = `🚨 EMERGENCY ALERT from RuggHER app!

${userName} need help!

My location:
${locationString}
${mapsLink ? `View map: ${mapsLink}` : ''}

Please respond ASAP!`;

            // Check SMS availability
            const isAvailable = await SMS.isAvailableAsync();

            if (isAvailable) {
                // Send SMS to primary contact (priority 1)
                const firstContact = emergencyContacts[0];
                await SMS.sendSMSAsync([firstContact.phone], message);

                // Show success and offer to call additional contacts
                if (emergencyContacts.length > 1) {
                    Alert.alert(
                        '🚨 Emergency Alert Sent!',
                        `SMS sent to ${firstContact.name}.\n\nWould you like to call your other emergency contacts?`,
                        [
                            {
                                text: 'Call Next Contact',
                                onPress: () => {
                                    if (emergencyContacts.length > 1) {
                                        Linking.openURL(`tel:${emergencyContacts[1].phone}`);
                                    }
                                },
                            },
                            {
                                text: 'Done',
                                style: 'cancel',
                            },
                        ]
                    );
                } else {
                    Alert.alert(
                        '🚨 Emergency Alert Sent!',
                        `SMS sent to ${firstContact.name} with your GPS location.`,
                        [
                            {
                                text: 'Call Them',
                                onPress: () => Linking.openURL(`tel:${firstContact.phone}`),
                            },
                            {
                                text: 'OK',
                                style: 'cancel',
                            },
                        ]
                    );
                }
            } else {
                // SMS not available - fallback to direct call
                Alert.alert(
                    'SMS Not Available',
                    'SMS is not available. Would you like to call your first emergency contact?',
                    [
                        {
                            text: 'Call Now',
                            onPress: () => {
                                Linking.openURL(`tel:${emergencyContacts[0].phone}`);
                            },
                        },
                        {
                            text: 'Cancel',
                            style: 'cancel',
                        },
                    ]
                );
            }

        } catch (error: any) {
            console.error('Error sending emergency alert:', error);

            // If SMS failed, offer to call instead
            Alert.alert(
                'Error Sending SMS',
                'Could not send SMS. Would you like to call your first contact instead?',
                [
                    {
                        text: 'Call Now',
                        onPress: () => {
                            if (emergencyContacts.length > 0) {
                                Linking.openURL(`tel:${emergencyContacts[0].phone}`);
                            }
                        },
                    },
                    {
                        text: 'Cancel',
                        style: 'cancel',
                    },
                ]
            );
        }
    };

    /**
     * Delete emergency contact with confirmation.
     */
    const handleDeleteContact = (id: number, name: string) => {
        Alert.alert(
            'Delete Contact',
            `Remove ${name} from emergency contacts?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await safetyContactsService.deleteContact(id);
                            Alert.alert('Deleted', `${name} removed from emergency contacts`);
                            loadContacts();
                        } catch (error) {
                            console.error('Error deleting contact:', error);
                            Alert.alert('Error', 'Failed to delete contact');
                        }
                    },
                },
            ]
        );
    };

    /**
     * Get first letter of name for avatar.
     */
    const getInitial = (name: string) => {
        return name.charAt(0).toUpperCase();
    };

    /**
     * Format phone number for display.
     * UK format: 07700 900000
     * US format: (555) 123-4567
     */
    const formatPhoneNumber = (phone: string) => {
        const digitsOnly = phone.replace(/\D/g, '');

        // UK mobile format (11 digits starting with 0)
        if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
            return `${digitsOnly.slice(0, 5)} ${digitsOnly.slice(5)}`;
        }
        // US format (10 digits)
        else if (digitsOnly.length === 10) {
            return `(${digitsOnly.slice(0, 3)}) ${digitsOnly.slice(3, 6)}-${digitsOnly.slice(6)}`;
        }

        return phone;
    };

    // Loading state
    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 40 }]}>
                <ActivityIndicator size="large" color={colors.sageGreen} />
                <Text style={{ fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginTop: 20, textAlign: 'center' }}>
                    Loading safety hub...
                </Text>
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>
                    Preparing emergency contacts
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Safety Hub</Text>
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Emergency Alert Button Section */}
                <View style={styles.automaticSection}>
                    <Text style={styles.automaticTitle}>Emergency Alert</Text>

                    <View style={styles.holdButtonContainer}>
                        <TouchableOpacity
                            style={styles.holdButton}
                            onPressIn={handlePressIn}
                            onPressOut={handlePressOut}
                            activeOpacity={0.9}
                        >
                            <Text style={styles.holdButtonText}>
                                {holding ? countdown : 'HOLD'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.holdInstruction}>Hold for 3 sec to alert contacts</Text>

                    {/* Info Notice */}
                    <View style={styles.infoNotice}>
                        <Ionicons name="information-circle" size={18} color={colors.textSecondary} />
                        <Text style={styles.infoNoticeText}>
                            Sends SMS with your GPS location to your primary contact. Opens Messages app - just tap Send!
                        </Text>
                    </View>
                </View>

                {/* Emergency Contacts List */}
                <View style={styles.contactsSection}>
                    <View style={styles.contactsHeader}>
                        <Text style={styles.contactsTitle}>Emergency Contacts</Text>
                        <TouchableOpacity onPress={() => setAddContactModalVisible(true)}>
                            <Ionicons name="add-circle" size={28} color={colors.sageGreen} />
                        </TouchableOpacity>
                    </View>

                    {/* Empty state or contact list */}
                    {emergencyContacts.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Ionicons name="people-outline" size={64} color={colors.textSecondary} />
                            <Text style={styles.emptyStateText}>No emergency contacts</Text>
                            <Text style={styles.emptyStateSubtext}>
                                Add contacts to notify in case of emergency
                            </Text>
                            <TouchableOpacity
                                style={styles.addFirstButton}
                                onPress={() => setAddContactModalVisible(true)}
                            >
                                <Text style={styles.addFirstButtonText}>Add Contact</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        emergencyContacts.map((contact) => (
                            <View key={contact.id} style={styles.contactCard}>
                                <View style={styles.contactAvatar}>
                                    <Text style={styles.contactAvatarText}>
                                        {getInitial(contact.name)}
                                    </Text>
                                </View>
                                <View style={styles.contactInfo}>
                                    {/* Primary badge for highest priority contact */}
                                    {contact.priority === 1 && (
                                        <View style={styles.primaryBadge}>
                                            <Text style={styles.primaryBadgeText}>Primary</Text>
                                        </View>
                                    )}
                                    <Text style={styles.contactName}>
                                        {contact.name}
                                        {contact.relationship && ` (${contact.relationship})`}
                                    </Text>
                                    <Text style={styles.contactPhone}>
                                        {formatPhoneNumber(contact.phone)}
                                    </Text>
                                </View>
                                {/* Quick call button */}
                                <TouchableOpacity
                                    style={styles.callButton}
                                    onPress={() => Linking.openURL(`tel:${contact.phone}`)}
                                >
                                    <Ionicons name="call" size={20} color={colors.background} />
                                </TouchableOpacity>
                                {/* Delete button */}
                                <TouchableOpacity
                                    style={styles.deleteButton}
                                    onPress={() => handleDeleteContact(contact.id, contact.name)}
                                >
                                    <Ionicons name="trash-outline" size={22} color="#E74C3C" />
                                </TouchableOpacity>
                            </View>
                        ))
                    )}
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Add Contact Modal */}
            <Modal statusBarTranslucent={true}
                animationType="fade"
                transparent={true}
                visible={addContactModalVisible}
                onRequestClose={() => setAddContactModalVisible(false)}
            >
                <View style={styles.centeredModalOverlay}>
                    <View style={styles.centeredFormModal}>
                        <View style={styles.formHeader}>
                            <Text style={styles.formTitle}>Add Emergency Contact</Text>
                            <TouchableOpacity onPress={() => setAddContactModalVisible(false)}>
                                <Ionicons name="close-circle" size={32} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.centeredFormScroll}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Name *</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="e.g., Sarah"
                                    value={contactName}
                                    onChangeText={setContactName}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Relationship (Optional)</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="e.g., Coach, Friend, Doctor"
                                    value={contactRelationship}
                                    onChangeText={setContactRelationship}
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Phone Number *</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="07700900000 (UK) or +1234567890"
                                    value={contactPhone}
                                    onChangeText={handlePhoneChange}
                                    keyboardType="phone-pad"
                                    placeholderTextColor={colors.textSecondary}
                                />
                            </View>

                            <TouchableOpacity
                                style={styles.submitButton}
                                onPress={handleAddContact}
                            >
                                <Text style={styles.submitButtonText}>Add Contact</Text>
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
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.black,
    },
    scrollView: {
        flex: 1,
    },
    automaticSection: {
        backgroundColor: colors.softPink,
        marginHorizontal: 16,
        marginTop: 20,
        padding: 32,
        borderRadius: 20,
        alignItems: 'center',
    },
    automaticTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 24,
    },
    holdButtonContainer: {
        marginBottom: 16,
    },
    holdButton: {
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: colors.sageGreen,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 8,
    },
    holdButtonText: {
        fontSize: 36,
        fontWeight: 'bold',
        color: colors.background,
        letterSpacing: 2,
    },
    holdInstruction: {
        fontSize: 15,
        color: colors.textSecondary,
        fontWeight: '500',
        marginBottom: 12,
    },
    infoNotice: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        padding: 12,
        borderRadius: 12,
        marginTop: 8,
        maxWidth: '100%',
    },
    infoNoticeText: {
        flex: 1,
        fontSize: 12,
        color: colors.textSecondary,
        marginLeft: 8,
        lineHeight: 18,
    },
    contactsSection: {
        paddingHorizontal: 16,
        marginTop: 32,
    },
    contactsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    contactsTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.black,
    },
    emptyState: {
        backgroundColor: colors.background,
        padding: 40,
        borderRadius: 16,
        alignItems: 'center',
    },
    emptyStateText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 12,
        marginBottom: 4,
    },
    emptyStateSubtext: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 16,
        textAlign: 'center',
    },
    addFirstButton: {
        backgroundColor: colors.sageGreen,
        paddingVertical: 10,
        paddingHorizontal: 24,
        borderRadius: 20,
    },
    addFirstButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.background,
    },
    contactCard: {
        backgroundColor: colors.background,
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    primaryBadge: {
        backgroundColor: colors.softPink,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        alignSelf: 'flex-start',
        marginBottom: 4,
    },
    primaryBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textPrimary,
        textTransform: 'uppercase',
    },
    contactAvatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: colors.sageGreen,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    contactAvatarText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.background,
    },
    contactInfo: {
        flex: 1,
    },
    contactName: {
        fontSize: 17,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    contactPhone: {
        fontSize: 15,
        color: colors.textSecondary,
    },
    callButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.sageGreen,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    deleteButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.backgroundLight,
        justifyContent: 'center',
        alignItems: 'center',
    },
    centeredModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    centeredFormModal: {
        backgroundColor: colors.background,
        borderRadius: 24,
        padding: 20,
        width: '90%',
        maxHeight: '70%',
    },
    centeredFormScroll: {
        maxHeight: 400,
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
});