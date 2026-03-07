// src/navigation/TabNavigator.tsx
/**
 * Tab Navigation - Bottom tab bar for main app screens.
 *
 * Six main tabs with icon-only navigation:
 * - Home: Dashboard with overview and quick actions
 * - Calendar: Workout logging and scheduling
 * - Cycle: Menstrual cycle tracking and phase info
 * - Injury: Injury logging and risk assessment
 * - Safety: Emergency contacts and safety features
 * - Settings: Profile, preferences, and app settings
 *
 * Tabs use Ionicons with filled/outline variants for active/inactive states.
 * Labels hidden for cleaner UI (icon-only navigation).
 */

import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

import HomeScreen from '../screens/HomeScreen';
import CycleScreen from '../screens/CycleScreen';
import WorkoutScreen from '../screens/WorkoutScreen';
import InjuryScreen from '../screens/InjuryScreen';
import SafetyScreen from '../screens/SafetyScreen';
import SettingsScreen from '../screens/SettingsScreen';

const Tab = createBottomTabNavigator();

/**
 * TabNavigator - Main app bottom tab navigation.
 * Icon-only tabs with sage green active state and grey inactive state.
 */
export default function TabNavigator() {
    const insets = useSafeAreaInsets();
    return (
        <Tab.Navigator
            id="MainTabs"
            screenOptions={{
                headerShown: false,                              // Custom headers in each screen
                tabBarShowLabel: false,                          // Icon-only navigation
                tabBarActiveTintColor: colors.sageGreen,         // Active tab colour
                tabBarInactiveTintColor: colors.textLight,       // Inactive tab colour
                tabBarStyle: {
                    backgroundColor: colors.background,
                    borderTopWidth: 1,
                    borderTopColor: colors.lightGray,
                    paddingBottom: Math.max(insets.bottom, 10),
                    paddingTop: 8,
                    height: 60 + Math.max(insets.bottom, 10),
                },
            }}
        >
            {/* Dashboard with overview and quick actions */}
            <Tab.Screen
                name="Home"
                component={HomeScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons
                            name={focused ? "home" : "home-outline"}
                            size={26}
                            color={color}
                        />
                    ),
                }}
            />

            {/* Workout logging and scheduling */}
            <Tab.Screen
                name="Calendar"
                component={WorkoutScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons
                            name={focused ? "calendar" : "calendar-outline"}
                            size={26}
                            color={color}
                        />
                    ),
                }}
            />

            {/* Menstrual cycle tracking */}
            <Tab.Screen
                name="Cycle"
                component={CycleScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons
                            name={focused ? "flower" : "flower-outline"}
                            size={26}
                            color={color}
                        />
                    ),
                }}
            />

            {/* Injury tracking and risk assessment */}
            <Tab.Screen
                name="Injury"
                component={InjuryScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons
                            name={focused ? "pulse" : "pulse-outline"}
                            size={26}
                            color={color}
                        />
                    ),
                }}
            />

            {/* Emergency contacts and safety features */}
            <Tab.Screen
                name="Safety"
                component={SafetyScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons
                            name={focused ? "shield-checkmark" : "shield-checkmark-outline"}
                            size={26}
                            color={color}
                        />
                    ),
                }}
            />

            {/* Profile and app settings */}
            <Tab.Screen
                name="Settings"
                component={SettingsScreen}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "settings" : "settings-outline"} size={26} color={color} />
                    ),
                }}
            />
        </Tab.Navigator>
    );
}