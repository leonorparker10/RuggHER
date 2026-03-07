// src/screens/LoginScreen.tsx
/**
 * Login Screen - User authentication entry point.
 *
 * Features:
 * - Email and password validation
 * - Loading state during authentication
 * - Navigation to main app on success
 * - Links to forgot password and signup screens
 * - Keyboard-aware layout for better UX
 *
 * Validation:
 * - Email must contain '@' symbol
 * - Password must be at least 8 characters
 *
 * On successful login, navigates to TabNavigator and resets navigation stack.
 * Entry screen for authentication flow.
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { colors } from '../theme/colors';
import { CommonActions } from '@react-navigation/native';
import { authService } from '../services/api';

export default function LoginScreen({ navigation }: any) {
    // Form field states
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    // UI state
    const [loading, setLoading] = useState(false);

    /**
     * Validate credentials and authenticate user.
     * On success, navigates to main app with reset navigation stack.
     */
    const handleLogin = async () => {
        // Basic email validation
        if (!email.includes('@')) {
            Alert.alert('Invalid Email', 'Please enter a valid email address');
            return;
        }

        // Password length validation
        if (password.length < 8) {
            Alert.alert('Invalid Password', 'Password must be at least 8 characters');
            return;
        }

        setLoading(true);

        try {
            const response = await authService.login(email, password);

            if (response.success) {
                // Navigate to main app and reset stack (prevents back navigation to login)
                navigation.dispatch(
                    CommonActions.reset({
                        index: 0,
                        routes: [{ name: 'TabNavigator' }],
                    })
                );
            }
        } catch (error: any) {
            if (error.message === 'EMAIL_NOT_VERIFIED') {
                navigation.navigate('VerifyEmail', { email });
                return;
            }
            const message = error.message || 'Login failed. Please try again.';
            Alert.alert('Login Failed', message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <View style={styles.content}>
                {/* App Logo and Welcome Message */}
                <View style={styles.header}>
                    <Text style={styles.title}>
                        <Text style={styles.titleRugg}>Rugg</Text>
                        <Text style={styles.titleHER}>HER</Text>
                    </Text>
                    <Text style={styles.subtitle}>Welcome back!</Text>
                </View>

                {/* Email Input */}
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Email</Text>
                    <TextInput
                        style={styles.input}
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoComplete="email"
                        placeholder="your.email@example.com"
                        placeholderTextColor={colors.textSecondary}
                    />
                </View>

                {/* Password Input */}
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Password</Text>
                    <TextInput
                        style={styles.input}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoComplete="password"
                        placeholder="Enter your password"
                        placeholderTextColor={colors.textSecondary}
                    />
                </View>

                {/* Forgot Password Link */}
                <TouchableOpacity
                    style={styles.forgotPassword}
                    onPress={() => navigation.navigate('ForgotPassword')}
                >
                    <Text style={styles.forgotPasswordText}>Forgot password?</Text>
                </TouchableOpacity>

                {/* Login Button */}
                <TouchableOpacity
                    style={[styles.loginButton, loading && styles.buttonDisabled]}
                    onPress={handleLogin}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#FFF" />
                    ) : (
                        <Text style={styles.buttonText}>Log In</Text>
                    )}
                </TouchableOpacity>

                {/* Signup Link */}
                <View style={styles.signupContainer}>
                    <Text style={styles.signupText}>Don't have an account? </Text>
                    <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                        <Text style={styles.signupLink}>Sign up</Text>
                    </TouchableOpacity>
                </View>

                <Text style={styles.copyright}>© 2026 Leonor Parker. All rights reserved.</Text>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        flex: 1,
        padding: 20,
        justifyContent: 'center',
    },
    header: {
        alignItems: 'center',
        marginBottom: 40,
    },
    title: {
        fontSize: 48,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    titleRugg: {
        color: colors.black,
    },
    titleHER: {
        color: colors.softPink,
    },
    subtitle: {
        fontSize: 18,
        color: colors.textSecondary,
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 8,
        color: colors.textPrimary,
    },
    input: {
        backgroundColor: colors.backgroundLight,
        borderWidth: 1,
        borderColor: colors.lightGray,
        borderRadius: 8,
        padding: 12,
        fontSize: 16,
        color: colors.textPrimary,
    },
    forgotPassword: {
        alignSelf: 'flex-end',
        marginBottom: 24,
    },
    forgotPasswordText: {
        color: colors.sageGreen,
        fontSize: 14,
        fontWeight: '600',
    },
    loginButton: {
        backgroundColor: colors.sageGreen,
        borderRadius: 8,
        padding: 16,
        alignItems: 'center',
        marginBottom: 16,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: colors.background,
        fontSize: 16,
        fontWeight: '600',
    },
    signupContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
    },
    signupText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    signupLink: {
        fontSize: 14,
        color: colors.sageGreen,
        fontWeight: '600',
    },
    copyright: {
        textAlign: 'center',
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 24,
    },
});