// src/screens/EditProfileScreen.tsx
/**
 * Edit Profile Screen - User profile editing with form validation.
 *
 * Features:
 * - Loads current profile data from backend
 * - Editable fields: name, email, date of birth, height, weight, rugby position
 * - Required fields marked with asterisk (*)
 * - Rugby position dropdown with predefined options
 * - Date format conversion: DD/MM/YYYY (display) ↔ YYYY-MM-DD (backend)
 * - Form validation before submission
 * - Loading states for initial data fetch and save operation
 *
 * Accessed from Settings screen via modal navigation.
 */

import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors } from '../theme/colors';
import { userService } from '../services/api';

// Standard rugby positions for dropdown selection
const RUGBY_POSITIONS = [
    'Prop', 'Hooker', 'Lock', 'Flanker', 'Number 8',
    'Scrum-half', 'Fly-half', 'Centre', 'Wing', 'Fullback'
];

export default function EditProfileScreen({ navigation }: any) {
    // Loading states
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Form field states
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [dobDateObj, setDobDateObj] = useState(new Date(2000, 0, 1)); // Default to Jan 1, 2000
    const [height, setHeight] = useState('');
    const [weight, setWeight] = useState('');
    const [rugbyPosition, setRugbyPosition] = useState('');

    // UI states
    const [showPositions, setShowPositions] = useState(false);

    /**
     * Load profile data on component mount.
     */
    useEffect(() => {
        loadProfile();
    }, []);

    /**
     * Fetch current profile data from backend and populate form fields.
     * Converts date format from YYYY-MM-DD (backend) to Date object.
     */
    const loadProfile = async () => {
        try {
            setLoading(true);
            const profile = await userService.getProfile();

            setFirstName(profile.first_name || '');
            setLastName(profile.last_name || '');
            setEmail(profile.email || '');
            setHeight(profile.height ? profile.height.toString() : '');
            setWeight(profile.weight ? profile.weight.toString() : '');
            setRugbyPosition(profile.rugby_position || '');

            // Convert date format: YYYY-MM-DD → Date object
            if (profile.date_of_birth) {
                const [year, month, day] = profile.date_of_birth.split('-');
                setDobDateObj(new Date(parseInt(year), parseInt(month) - 1, parseInt(day)));
            }
        } catch (error) {
            console.error('Error loading profile:', error);
            Alert.alert('Error', 'Failed to load profile');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Convert Date object to DD/MM/YYYY for API.
     */
    const formatDateToDDMMYYYY = (date: Date): string => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    /**
     * Handle date picker change.
     */
    const handleDobChange = (event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            // Android dismisses automatically
        }
        if (selectedDate) {
            setDobDateObj(selectedDate);
        }
    };

    /**
     * Validate form and save profile changes to backend.
     * Required fields: first name, last name, email.
     */
    const handleSave = async () => {
        // Validate required fields
        if (!firstName.trim() || !lastName.trim() || !email.trim()) {
            Alert.alert('Error', 'Please fill in all required fields');
            return;
        }

        try {
            setSaving(true);

            // Build update payload with only modified fields
            const updateData: any = {
                first_name: firstName,
                last_name: lastName,
                email: email,
            };

            // Add date of birth
            updateData.date_of_birth = formatDateToDDMMYYYY(dobDateObj);

            // Add optional fields if provided
            if (height) {
                updateData.height = parseInt(height);
            }

            if (weight) {
                updateData.weight = parseInt(weight);
            }

            if (rugbyPosition) {
                updateData.rugby_position = rugbyPosition;
            }

            await userService.updateProfile(updateData);
            Alert.alert('Success', 'Profile updated successfully!');
            navigation.goBack();
        } catch (error: any) {
            console.error('Error saving profile:', error);
            Alert.alert('Error', error.message || 'Failed to update profile');
        } finally {
            setSaving(false);
        }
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
            {/* Header with back button */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.black} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Edit Profile</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                {/* Profile Form */}
                <View style={styles.formSection}>
                    {/* First Name (required) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>First Name *</Text>
                        <TextInput
                            style={styles.input}
                            value={firstName}
                            onChangeText={setFirstName}
                            placeholder="Enter first name"
                            placeholderTextColor={colors.textSecondary}
                        />
                    </View>

                    {/* Last Name (required) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Last Name *</Text>
                        <TextInput
                            style={styles.input}
                            value={lastName}
                            onChangeText={setLastName}
                            placeholder="Enter last name"
                            placeholderTextColor={colors.textSecondary}
                        />
                    </View>

                    {/* Email (required) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Email *</Text>
                        <TextInput
                            style={styles.input}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="Enter email"
                            placeholderTextColor={colors.textSecondary}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />
                    </View>

                    {/* Date of Birth (optional) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Date of Birth</Text>
                        <View style={styles.pickerContainer}>
                            <DateTimePicker
                                value={dobDateObj}
                                mode="date"
                                display={Platform.OS === 'ios' ? 'compact' : 'default'}
                                onChange={handleDobChange}
                                maximumDate={new Date()}
                            />
                        </View>
                    </View>

                    {/* Height and Weight (optional, side-by-side) */}
                    <View style={styles.row}>
                        <View style={[styles.inputGroup, styles.halfWidth]}>
                            <Text style={styles.label}>Height (cm)</Text>
                            <TextInput
                                style={styles.input}
                                value={height}
                                onChangeText={setHeight}
                                placeholder="165"
                                placeholderTextColor={colors.textSecondary}
                                keyboardType="numeric"
                            />
                        </View>

                        <View style={[styles.inputGroup, styles.halfWidth]}>
                            <Text style={styles.label}>Weight (kg)</Text>
                            <TextInput
                                style={styles.input}
                                value={weight}
                                onChangeText={setWeight}
                                placeholder="58"
                                placeholderTextColor={colors.textSecondary}
                                keyboardType="numeric"
                            />
                        </View>
                    </View>

                    {/* Rugby Position Dropdown (optional) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Rugby Position</Text>
                        <TouchableOpacity
                            style={styles.dropdown}
                            onPress={() => setShowPositions(!showPositions)}
                        >
                            <Text style={styles.dropdownText}>{rugbyPosition || 'Select Position'}</Text>
                            <Ionicons
                                name={showPositions ? "chevron-up" : "chevron-down"}
                                size={20}
                                color={colors.textSecondary}
                            />
                        </TouchableOpacity>

                        {/* Dropdown list (visible when open) */}
                        {showPositions && (
                            <ScrollView
                                style={styles.dropdownList}
                                nestedScrollEnabled={true}
                                showsVerticalScrollIndicator={true}
                            >
                                {RUGBY_POSITIONS.map((position) => (
                                    <TouchableOpacity
                                        key={position}
                                        style={styles.dropdownItem}
                                        onPress={() => {
                                            setRugbyPosition(position);
                                            setShowPositions(false);
                                        }}
                                    >
                                        <Text style={styles.dropdownItemText}>{position}</Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        )}
                    </View>
                </View>

                {/* Save Button */}
                <TouchableOpacity
                    style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                    onPress={handleSave}
                    disabled={saving}
                >
                    {saving ? (
                        <ActivityIndicator color={colors.background} />
                    ) : (
                        <Text style={styles.saveButtonText}>Save Changes</Text>
                    )}
                </TouchableOpacity>

                <View style={{ height: 300 }} />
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
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.black,
    },
    scrollView: {
        flex: 1,
    },
    formSection: {
        paddingHorizontal: 20,
        paddingTop: 24,
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    input: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        color: colors.textPrimary,
    },
    pickerContainer: {
        alignSelf: 'flex-start',
        marginLeft: -10,
    },
    row: {
        flexDirection: 'row',
        gap: 12,
    },
    halfWidth: {
        flex: 1,
    },
    dropdown: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownText: {
        fontSize: 16,
        color: colors.textPrimary,
    },
    dropdownList: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 12,
        marginTop: 8,
        maxHeight: 200,
    },
    dropdownItem: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
    },
    dropdownItemText: {
        fontSize: 16,
        color: colors.textPrimary,
    },
    saveButton: {
        backgroundColor: colors.sageGreen,
        marginHorizontal: 20,
        marginTop: 24,
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveButtonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: colors.background,
        fontSize: 16,
        fontWeight: '600',
    },
});
