// src/screens/TermsAndConditionsScreen.tsx
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { colors } from '../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

export default function TermsAndConditionsScreen() {
    const navigation = useNavigation();

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.black} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Terms & Conditions</Text>
                <View style={{ width: 24 }} />
            </View>

            {/* Content */}
            <ScrollView style={styles.content}>
                <Text style={styles.mainText}>
                    By using the RuggHER app, you accept these terms and conditions.
                </Text>

                <Text style={styles.sectionText}>
                    This app is provided for educational and personal training purposes. Always consult with healthcare professionals before making decisions based on this app.
                </Text>

                <Text style={styles.sectionText}>
                    University of Birmingham - Master's Final Project
                </Text>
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
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        backgroundColor: colors.background,
    },
    backButton: {
        padding: 8,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.black,
    },
    content: {
        flex: 1,
        padding: 20,
    },
    mainText: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.black,
        marginBottom: 24,
        lineHeight: 26,
    },
    sectionText: {
        fontSize: 16,
        color: colors.textSecondary,
        marginBottom: 16,
        lineHeight: 24,
    },
});