// src/screens/ForgotPasswordScreen.tsx
/**
 * Forgot Password Screen - Three-step password reset flow.
 *
 * Flow:
 * 1. Email Entry: User enters email to receive reset code
 * 2. Code Verification: User enters 6-digit code from email
 * 3. New Password: User creates new password with confirmation
 *
 * Features:
 * - Email validation (regex pattern check)
 * - 6-digit verification code input
 * - Password requirements: 8+ characters, must match confirmation
 * - Resend code functionality
 * - Option to change email at any step
 * - Loading states during API calls
 *
 * Note: Currently uses placeholder API calls (marked with TODO).
 * Accessed from Login screen.
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

type Props = {
    navigation: any;
};

type Step = 'email' | 'code' | 'password';

export default function ForgotPasswordScreen({ navigation }: Props) {
    // Flow control
    const [step, setStep] = useState<Step>('email');

    // Form data
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    // UI state
    const [loading, setLoading] = useState(false);

    /**
     * Step 1: Send verification code to user's email.
     * Validates email format before sending.
     */
    const handleSendCode = async () => {
        if (!email) {
            Alert.alert('Error', 'Please enter your email');
            return;
        }

        // Email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            Alert.alert('Error', 'Please enter a valid email');
            return;
        }

        setLoading(true);

        try {
            // TODO: Call API to send reset code
            // await api.post('/auth/forgot-password', { email });

            // Simulate API call
            await new Promise(resolve => setTimeout(resolve, 1000));

            Alert.alert('Success', 'Reset code sent to your email');
            setStep('code');
        } catch (error) {
            Alert.alert('Error', 'Failed to send reset code. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Step 2: Verify 6-digit code from email.
     * Validates code length before verification.
     */
    const handleVerifyCode = async () => {
        if (!code) {
            Alert.alert('Error', 'Please enter the verification code');
            return;
        }

        if (code.length !== 6) {
            Alert.alert('Error', 'Code must be 6 digits');
            return;
        }

        setLoading(true);

        try {
            // TODO: Call API to verify code
            // await api.post('/auth/verify-reset-code', { email, code });

            await new Promise(resolve => setTimeout(resolve, 1000));

            setStep('password');
        } catch (error) {
            Alert.alert('Error', 'Invalid code. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Step 3: Create new password.
     * Validates password length and confirmation match.
     */
    const handleResetPassword = async () => {
        if (!newPassword || !confirmPassword) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }

        if (newPassword.length < 8) {
            Alert.alert('Error', 'Password must be at least 8 characters');
            return;
        }

        if (newPassword !== confirmPassword) {
            Alert.alert('Error', 'Passwords do not match');
            return;
        }

        setLoading(true);

        try {
            // TODO: Call API to reset password
            // await api.post('/auth/reset-password', { email, code, newPassword });

            await new Promise(resolve => setTimeout(resolve, 1000));

            Alert.alert(
                'Success',
                'Password reset successfully',
                [
                    {
                        text: 'OK',
                        onPress: () => navigation.navigate('Login'),
                    },
                ]
            );
        } catch (error) {
            Alert.alert('Error', 'Failed to reset password. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Resend verification code to email.
     */
    const handleResendCode = async () => {
        setLoading(true);
        try {
            // TODO: Call API to resend code
            await new Promise(resolve => setTimeout(resolve, 1000));
            Alert.alert('Success', 'Code resent to your email');
        } catch (error) {
            Alert.alert('Error', 'Failed to resend code');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
            >
                {/* Header with back button */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => navigation.goBack()}
                    >
                        <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                    </TouchableOpacity>
                </View>

                {/* Lock icon */}
                <View style={styles.iconContainer}>
                    <View style={styles.iconCircle}>
                        <Ionicons name="lock-closed" size={40} color={colors.sageGreen} />
                    </View>
                </View>

                {/* Step 1: Email Entry */}
                {step === 'email' && (
                    <>
                        <Text style={styles.title}>Forgot Password?</Text>
                        <Text style={styles.subtitle}>
                            Enter your email address and we'll send you a code to reset your password.
                        </Text>

                        <View style={styles.inputContainer}>
                            <Text style={styles.label}>Email</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="your.email@example.com"
                                placeholderTextColor={colors.textSecondary}
                                value={email}
                                onChangeText={setEmail}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={handleSendCode}
                            disabled={loading}
                        >
                            {loading ? (
                                <Text style={styles.buttonText}>Sending...</Text>
                            ) : (
                                <Text style={styles.buttonText}>Send Code</Text>
                            )}
                        </TouchableOpacity>
                    </>
                )}

                {/* Step 2: Verification Code Entry */}
                {step === 'code' && (
                    <>
                        <Text style={styles.title}>Enter Code</Text>
                        <Text style={styles.subtitle}>
                            We've sent a 6-digit code to{'\n'}
                            <Text style={styles.emailText}>{email}</Text>
                        </Text>

                        <View style={styles.inputContainer}>
                            <Text style={styles.label}>Verification Code</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="000000"
                                placeholderTextColor={colors.textSecondary}
                                value={code}
                                onChangeText={setCode}
                                keyboardType="number-pad"
                                maxLength={6}
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={handleVerifyCode}
                            disabled={loading}
                        >
                            {loading ? (
                                <Text style={styles.buttonText}>Verifying...</Text>
                            ) : (
                                <Text style={styles.buttonText}>Verify Code</Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.resendButton}
                            onPress={handleResendCode}
                            disabled={loading}
                        >
                            <Text style={styles.resendText}>Didn't receive code? Resend</Text>
                        </TouchableOpacity>
                    </>
                )}

                {/* Step 3: New Password Creation */}
                {step === 'password' && (
                    <>
                        <Text style={styles.title}>Create New Password</Text>
                        <Text style={styles.subtitle}>
                            Your new password must be different from previous passwords.
                        </Text>

                        <View style={styles.inputContainer}>
                            <Text style={styles.label}>New Password</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="At least 8 characters"
                                placeholderTextColor={colors.textSecondary}
                                value={newPassword}
                                onChangeText={setNewPassword}
                                secureTextEntry
                                autoCapitalize="none"
                            />
                        </View>

                        <View style={styles.inputContainer}>
                            <Text style={styles.label}>Confirm Password</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Re-enter your password"
                                placeholderTextColor={colors.textSecondary}
                                value={confirmPassword}
                                onChangeText={setConfirmPassword}
                                secureTextEntry
                                autoCapitalize="none"
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={handleResetPassword}
                            disabled={loading}
                        >
                            {loading ? (
                                <Text style={styles.buttonText}>Resetting...</Text>
                            ) : (
                                <Text style={styles.buttonText}>Reset Password</Text>
                            )}
                        </TouchableOpacity>
                    </>
                )}

                {/* Option to change email (shown in steps 2 & 3) */}
                {step !== 'email' && (
                    <TouchableOpacity
                        style={styles.backToEmailButton}
                        onPress={() => {
                            setStep('email');
                            setCode('');
                            setNewPassword('');
                            setConfirmPassword('');
                        }}
                    >
                        <Text style={styles.backToEmailText}>Use different email</Text>
                    </TouchableOpacity>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingBottom: 40,
    },
    header: {
        paddingTop: 60,
        marginBottom: 20,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
    },
    iconContainer: {
        alignItems: 'center',
        marginBottom: 24,
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: colors.sageGreen + '20',
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginBottom: 12,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 15,
        color: colors.textSecondary,
        textAlign: 'center',
        marginBottom: 32,
        lineHeight: 22,
    },
    emailText: {
        fontWeight: '600',
        color: colors.textPrimary,
    },
    inputContainer: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    input: {
        backgroundColor: colors.backgroundLight,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        color: colors.textPrimary,
    },
    button: {
        backgroundColor: colors.sageGreen,
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 12,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.background,
    },
    resendButton: {
        marginTop: 20,
        alignItems: 'center',
    },
    resendText: {
        fontSize: 14,
        color: colors.sageGreen,
        fontWeight: '600',
    },
    backToEmailButton: {
        marginTop: 20,
        alignItems: 'center',
    },
    backToEmailText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
});