// src/screens/SignupScreen.tsx
import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Alert,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { authService } from '../services/api';

const validatePassword = (password: string): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];
    if (password.length < 8) errors.push('At least 8 characters');
    if (!/[A-Z]/.test(password)) errors.push('One uppercase letter');
    if (!/[a-z]/.test(password)) errors.push('One lowercase letter');
    if (!/[0-9]/.test(password)) errors.push('One number');
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) errors.push('One special character (!@#$%^&*...)');
    return { valid: errors.length === 0, errors };
};

const RUGBY_POSITIONS = [
    'Prop', 'Hooker', 'Lock', 'Flanker', 'Number 8',
    'Scrum-half', 'Fly-half', 'Centre', 'Wing', 'Fullback'
];

export default function SignupScreen({ navigation }: any) {
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    // Date of Birth with picker
    const [dobDate, setDobDate] = useState(new Date(2000, 0, 1));
    const [showDobPicker, setShowDobPicker] = useState(false);

    const [height, setHeight] = useState('');
    const [weight, setWeight] = useState('');
    const [rugbyPosition, setRugbyPosition] = useState('');
    const [showPositions, setShowPositions] = useState(false);

    // Last Period Date with picker
    const [periodDate, setPeriodDate] = useState(new Date());
    const [showPeriodPicker, setShowPeriodPicker] = useState(false);

    const [cycleLength, setCycleLength] = useState('');
    const [periodLength, setPeriodLength] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [loading, setLoading] = useState(false);

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const formatDate = (date: Date): string => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    const handleDobChange = (event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            setShowDobPicker(false);
        }
        if (selectedDate) setDobDate(selectedDate);
    };

    const handlePeriodChange = (event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            setShowPeriodPicker(false);
        }
        if (selectedDate) setPeriodDate(selectedDate);
    };

    const handleSignup = async () => {
        if (!firstName || !lastName || !email || !password || !confirmPassword ||
            !height || !weight || !rugbyPosition || !cycleLength || !periodLength) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }

        const passwordValidation = validatePassword(password);
        if (!passwordValidation.valid) {
            Alert.alert('Invalid Password', 'Password must have:\n• ' + passwordValidation.errors.join('\n• '));
            return;
        }

        if (!agreedToTerms) {
            Alert.alert('Error', 'Please agree to the Terms and Conditions');
            return;
        }

        if (!email.includes('@')) {
            Alert.alert('Error', 'Please enter a valid email address');
            return;
        }

        if (password !== confirmPassword) {
            Alert.alert('Error', 'Passwords do not match');
            return;
        }

        const cycleLengthNum = parseInt(cycleLength);
        const periodLengthNum = parseInt(periodLength);

        if (isNaN(cycleLengthNum) || cycleLengthNum < 21 || cycleLengthNum > 45) {
            Alert.alert(
                'Unusual Cycle Length',
                'Your cycle length seems unusual (typically 21-45 days). Are you sure this is correct?',
                [
                    { text: 'Go Back', style: 'cancel' },
                    { text: 'Continue Anyway', onPress: () => proceedWithSignup() }
                ]
            );
            return;
        }

        if (isNaN(periodLengthNum) || periodLengthNum < 2 || periodLengthNum > 10) {
            Alert.alert(
                'Unusual Period Length',
                'Your period length seems unusual (typically 2-10 days). Are you sure this is correct?',
                [
                    { text: 'Go Back', style: 'cancel' },
                    { text: 'Continue Anyway', onPress: () => proceedWithSignup() }
                ]
            );
            return;
        }

        await proceedWithSignup();
    };

    const proceedWithSignup = async () => {
        setLoading(true);
        try {
            const response = await authService.signup({
                first_name: firstName,
                last_name: lastName,
                email: email,
                password: password,
                date_of_birth: formatDate(dobDate),
                height: parseFloat(height),
                weight: parseFloat(weight),
                rugby_position: rugbyPosition,
                last_period_date: formatDate(periodDate),
                cycle_length: parseInt(cycleLength),
                period_length: parseInt(periodLength),
            });

            if (response.success) {
                navigation.navigate('VerifyEmail', { email: email });
            }
        } catch (error: any) {
            Alert.alert('Error', error.response?.data?.detail || error.message || 'Signup failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <Text style={styles.title}>Create Account</Text>
                <Text style={styles.subtitle}>Join RuggHER to track your fitness journey</Text>

                <TextInput style={styles.input} placeholderTextColor={colors.textSecondary} placeholder="First Name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" />
                <TextInput style={styles.input} placeholderTextColor={colors.textSecondary} placeholder="Last Name" value={lastName} onChangeText={setLastName} autoCapitalize="words" />
                <TextInput style={styles.input} placeholderTextColor={colors.textSecondary} placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

                <View>
                    <View style={styles.passwordContainer}>
                        <TextInput
                            style={styles.passwordInput}
                            placeholderTextColor={colors.textSecondary}
                            placeholder="Password"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={!showPassword}
                        />
                        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                            <Ionicons name={showPassword ? "eye-off" : "eye"} size={24} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.passwordHint}>Must be at least 8 characters, 1 uppercase letter, 1 number, 1 special character</Text>
                </View>

                <View style={styles.passwordContainer}>
                    <TextInput
                        style={styles.passwordInput}
                        placeholderTextColor={colors.textSecondary}
                        placeholder="Confirm Password"
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        secureTextEntry={!showConfirmPassword}
                    />
                    <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeIcon}>
                        <Ionicons name={showConfirmPassword ? "eye-off" : "eye"} size={24} color={colors.textSecondary} />
                    </TouchableOpacity>
                </View>

                <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Date of Birth *</Text>
                    <TouchableOpacity style={styles.input} onPress={() => setShowDobPicker(true)}>
                        <Text style={styles.dateText}>{formatDate(dobDate)}</Text>
                    </TouchableOpacity>
                </View>
                {showDobPicker && (
                    <View>
                        <DateTimePicker
                            value={dobDate}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={handleDobChange}
                            maximumDate={new Date()}
                        />
                        {Platform.OS === 'ios' && (
                            <TouchableOpacity style={styles.doneButton} onPress={() => setShowDobPicker(false)}>
                                <Text style={styles.doneButtonText}>Done</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                )}

                <View style={styles.rowInputs}>
                    <TextInput style={[styles.input, styles.halfInput]} placeholderTextColor={colors.textSecondary} placeholder="Height (cm)" value={height} onChangeText={setHeight} keyboardType="numeric" />
                    <TextInput style={[styles.input, styles.halfInput]} placeholderTextColor={colors.textSecondary} placeholder="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="numeric" />
                </View>

                <TouchableOpacity style={styles.dropdown} onPress={() => setShowPositions(!showPositions)}>
                    <Text style={[styles.dropdownText, !rugbyPosition && styles.placeholder]}>{rugbyPosition || 'Rugby Position'}</Text>
                    <Ionicons name={showPositions ? "chevron-up" : "chevron-down"} size={20} color={colors.textSecondary} />
                </TouchableOpacity>

                {showPositions && (
                    <View style={styles.dropdownList}>
                        <ScrollView style={styles.dropdownScroll} nestedScrollEnabled={true}>
                            {RUGBY_POSITIONS.map((position) => (
                                <TouchableOpacity key={position} style={styles.dropdownItem} onPress={() => { setRugbyPosition(position); setShowPositions(false); }}>
                                    <Text style={styles.dropdownItemText}>{position}</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                )}

                <Text style={styles.sectionTitle}>📅 Cycle Information</Text>
                <Text style={styles.sectionSubtitle}>This helps us personalise your workout plan</Text>

                <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Last Period Start Date *</Text>
                    <TouchableOpacity style={styles.input} onPress={() => setShowPeriodPicker(true)}>
                        <Text style={styles.dateText}>{formatDate(periodDate)}</Text>
                    </TouchableOpacity>
                </View>
                {showPeriodPicker && (
                    <View>
                        <DateTimePicker
                            value={periodDate}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={handlePeriodChange}
                            maximumDate={new Date()}
                        />
                        {Platform.OS === 'ios' && (
                            <TouchableOpacity style={styles.doneButton} onPress={() => setShowPeriodPicker(false)}>
                                <Text style={styles.doneButtonText}>Done</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                )}

                <View style={styles.rowInputs}>
                    <TextInput style={[styles.input, styles.halfInput]} placeholderTextColor={colors.textSecondary} placeholder="Cycle length" value={cycleLength} onChangeText={setCycleLength} keyboardType="numeric" />
                    <TextInput style={[styles.input, styles.halfInput]} placeholderTextColor={colors.textSecondary} placeholder="Period length" value={periodLength} onChangeText={setPeriodLength} keyboardType="numeric" />
                </View>

                <View style={styles.termsContainer}>
                    <TouchableOpacity style={styles.checkboxButton} onPress={() => setAgreedToTerms(!agreedToTerms)}>
                        <View style={[styles.checkbox, agreedToTerms && styles.checkboxChecked]}>
                            {agreedToTerms && <Text style={styles.checkmark}>✓</Text>}
                        </View>
                    </TouchableOpacity>
                    <Text style={styles.termsText}>
                        I agree to the{' '}
                        <Text style={styles.termsLink} onPress={() => navigation.navigate('Terms')}>Terms and Conditions</Text>
                    </Text>
                </View>

                <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={handleSignup} disabled={loading}>
                    <Text style={styles.buttonText}>{loading ? 'Creating Account...' : 'Sign Up'}</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                    <Text style={styles.loginText}>Already have an account? <Text style={styles.loginLink}>Log In</Text></Text>
                </TouchableOpacity>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: 20, paddingTop: 60 },
    title: { fontSize: 32, fontWeight: 'bold', color: colors.oliveGreen, marginBottom: 8 },
    subtitle: { fontSize: 16, color: colors.textSecondary, marginBottom: 32 },
    input: { borderWidth: 1, borderColor: colors.lightGray, borderRadius: 8, padding: 16, marginBottom: 16, fontSize: 16, backgroundColor: colors.background, color: colors.textPrimary, justifyContent: 'center' },
    dateText: { color: colors.textPrimary, fontSize: 16 },
    passwordHint: { fontSize: 12, color: colors.textSecondary, marginTop: -12, marginBottom: 16, marginLeft: 4 },
    rowInputs: { flexDirection: 'row', justifyContent: 'space-between' },
    halfInput: { width: '48%' },
    dropdown: { borderWidth: 1, borderColor: colors.lightGray, borderRadius: 8, padding: 16, marginBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.background },
    dropdownText: { fontSize: 16, color: colors.textPrimary },
    placeholder: { color: colors.textSecondary },
    dropdownList: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.lightGray, borderRadius: 8, marginBottom: 16, maxHeight: 200 },
    dropdownScroll: { maxHeight: 200 },
    dropdownItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: colors.lightGray },
    dropdownItemText: { fontSize: 16, color: colors.textPrimary },
    doneButton: { backgroundColor: colors.sageGreen, padding: 12, borderRadius: 8, alignItems: 'center', marginBottom: 16 },
    doneButtonText: { color: colors.background, fontSize: 16, fontWeight: '600' },
    termsContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
    checkboxButton: { marginRight: 12 },
    checkbox: { width: 24, height: 24, borderWidth: 2, borderColor: colors.lightGray, borderRadius: 4, justifyContent: 'center', alignItems: 'center' },
    checkboxChecked: { backgroundColor: colors.sageGreen, borderColor: colors.sageGreen },
    checkmark: { color: colors.background, fontSize: 16, fontWeight: 'bold' },
    termsText: { fontSize: 14, color: colors.textSecondary, flex: 1 },
    termsLink: { color: colors.sageGreen, textDecorationLine: 'underline' },
    button: { backgroundColor: colors.sageGreen, padding: 16, borderRadius: 8, alignItems: 'center', marginBottom: 16 },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: colors.background, fontSize: 16, fontWeight: '600' },
    loginText: { textAlign: 'center', fontSize: 14, color: colors.textSecondary },
    loginLink: { color: colors.sageGreen, fontWeight: '600' },
    sectionTitle: { fontSize: 20, fontWeight: '600', color: colors.oliveGreen, marginTop: 24, marginBottom: 4 },
    sectionSubtitle: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
    inputLabel: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, marginBottom: 8 },
    inputGroup: { marginBottom: 0 },
    passwordContainer: {
        position: 'relative',
        marginBottom: 16
    },
    passwordInput: {
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 8,
        padding: 16,
        fontSize: 16,
        backgroundColor: colors.background,
        color: colors.textPrimary,
        paddingRight: 50
    },
    eyeIcon: {
        position: 'absolute',
        right: 16,
        top: 16
    },
});