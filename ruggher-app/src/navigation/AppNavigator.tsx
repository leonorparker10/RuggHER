// src/navigation/AppNavigator.tsx
/**
 * App Navigation Structure - Main navigation configuration for RuggHER.
 *
 * Navigation Hierarchy:
 * - RootNavigator: Top-level stack containing Auth and Main app
 *   - AuthNavigator: Authentication flow (Login, Signup, ForgotPassword, Terms)
 *   - TabNavigator: Main app with bottom tabs (Home, Cycle, Workouts, Injuries, Safety, Settings)
 *   - Modal screens: EditProfile, ChangePassword, NotificationSettings
 *
 * All navigators use React Navigation v6 with native stack navigation.
 * Headers are hidden throughout for custom UI design.
 */

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Auth Screens
import LoginScreen from '../screens/LoginScreen';
import SignupScreen from '../screens/SignupScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import TermsAndConditionsScreen from '../screens/TermsAndConditionsScreen';
import VerifyEmailScreen from "../screens/VerifyEmailScreen";

// Main Screens
import EditProfileScreen from '../screens/EditProfileScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
import NotificationSettingsScreen from '../screens/NotificationSettingsScreen';

// Tab Navigator with main app screens
import TabNavigator from './TabNavigator';

// Type Definitions

/**
 * AuthStackParamList - Type definition for authentication stack navigation.
 * All auth screens require no parameters (undefined).
 */
export type AuthStackParamList = {
    Login: undefined;
    Signup: undefined;
    VerifyEmail: {email: string},
    ForgotPassword: undefined;
    Terms: undefined;
};

/**
 * RootStackParamList - Type definition for root stack navigation.
 * Includes auth flow, main app tabs, and modal screens.
 */
export type RootStackParamList = {
    Auth: undefined;                    // Authentication flow
    TabNavigator: undefined;            // Main app with bottom tabs
    EditProfile: undefined;             // Profile editing modal
    ChangePassword: undefined;          // Password change modal
    NotificationSettings: undefined;    // Notification preferences modal
    Terms: undefined;                   // Terms and conditions
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

/**
 * AuthNavigator - Authentication flow stack.
 * Contains login, signup, password reset, and terms screens.
 * User navigates here when not authenticated.
 */
function AuthNavigator() {
    return (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
            <AuthStack.Screen name="Login" component={LoginScreen} />
            <AuthStack.Screen name="Signup" component={SignupScreen} />
            <AuthStack.Screen name="VerifyEmail" component={VerifyEmailScreen} options={{ headerShown: false }} />
            <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <AuthStack.Screen name="Terms" component={TermsAndConditionsScreen} />
        </AuthStack.Navigator>
    );
}

/**
 * RootNavigator - Top-level navigation stack.
 * Manages transition between authentication and main app.
 * Modal screens (EditProfile, ChangePassword, etc.) stack on top of TabNavigator.
 */
function RootNavigator() {
    return (
        <RootStack.Navigator
            id="RootNavigator"
            screenOptions={{ headerShown: false }}  // Custom headers throughout
        >
            <RootStack.Screen name="Auth" component={AuthNavigator} />
            <RootStack.Screen name="TabNavigator" component={TabNavigator} />
            <RootStack.Screen name="EditProfile" component={EditProfileScreen} />
            <RootStack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            <RootStack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
            <RootStack.Screen name="Terms" component={TermsAndConditionsScreen} />
        </RootStack.Navigator>
    );
}

/**
 * AppNavigator - Main app component with navigation container.
 * Entry point for all navigation. Wraps RootNavigator in NavigationContainer.
 */
export default function AppNavigator() {
    return (
        <NavigationContainer>
            <RootNavigator />
        </NavigationContainer>
    );
}