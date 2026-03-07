import React, { useState, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
    Keyboard,
    TouchableWithoutFeedback,
} from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { authService } from '../services/api';

export default function VerifyEmailScreen({ route, navigation }: any) {
    const { email } = route.params;
    const [code, setCode] = useState(['', '', '', '', '', '']);
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    
    const inputRefs = useRef<Array<TextInput | null>>([]);

    const handleCodeChange = (text: string, index: number) => {
        // Only allow numbers
        if (text && !/^\d+$/.test(text)) return;

        const newCode = [...code];
        newCode[index] = text;
        setCode(newCode);

        // Auto-focus next input
        if (text && index < 5) {
            inputRefs.current[index + 1]?.focus();
        }

        // Auto-verify when all 6 digits entered
        if (index === 5 && text) {
            handleVerify(newCode.join(''));
        }
    };

    const handleKeyPress = (e: any, index: number) => {
        // Handle backspace
        if (e.nativeEvent.key === 'Backspace' && !code[index] && index > 0) {
            inputRefs.current[index - 1]?.focus();
        }
    };

    const handleVerify = async (verificationCode?: string) => {
        const codeToVerify = verificationCode || code.join('');
        
        if (codeToVerify.length !== 6) {
            Alert.alert('Error', 'Please enter the complete 6-digit code');
            return;
        }

        setLoading(true);
        try {
            await authService.verifyEmail(email, codeToVerify);
            
            Alert.alert(
                'Success!',
                'Your email has been verified. You can now log in.',
                [
                    {
                        text: 'OK',
                        onPress: () => {
                            navigation.dispatch(
                                CommonActions.reset({
                                    index: 0,
                                    routes: [{ name: 'TabNavigator' }],
                                })
                            );
                        }
                    }
                ]
            );
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Invalid verification code');
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        setResending(true);
        try {
            await authService.resendVerification(email);
            Alert.alert('Success', 'A new verification code has been sent to your email');
            setCode(['', '', '', '', '', '']);
            inputRefs.current[0]?.focus();
        } catch (error: any) {
            Alert.alert('Error', 'Failed to resend code. Please try again.');
        } finally {
            setResending(false);
        }
    };

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.container}>
            <Text style={styles.title}>Verify Your Email</Text>
            <Text style={styles.subtitle}>
                We've sent a 6-digit code to{'\n'}
                <Text style={styles.email}>{email}</Text>
            </Text>

            <View style={styles.codeContainer}>
                {code.map((digit, index) => (
                    <TextInput
                        key={index}
                        ref={(ref) => (inputRefs.current[index] = ref)}
                        style={[
                            styles.codeInput,
                            digit && styles.codeInputFilled
                        ]}
                        value={digit}
                        onChangeText={(text) => handleCodeChange(text, index)}
                        onKeyPress={(e) => handleKeyPress(e, index)}
                        keyboardType="number-pad"
                        maxLength={1}
                        selectTextOnFocus
                    />
                ))}
            </View>

            {loading ? (
                <ActivityIndicator size="large" color={colors.sageGreen} style={styles.loader} />
            ) : (
                <TouchableOpacity
                    style={styles.verifyButton}
                    onPress={() => handleVerify()}
                >
                    <Text style={styles.verifyButtonText}>Verify Email</Text>
                </TouchableOpacity>
            )}

                <TouchableOpacity
                    style={styles.resendButton}
                    onPress={handleResend}
                    disabled={resending}
                >
                    <Text style={styles.resendText}>
                        {resending ? 'Sending...' : "Didn't receive a code? Resend"}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.navigate('Login')}
                >
                    <Text style={styles.backText}>Back to Login</Text>
                </TouchableOpacity>
            </View>
        </TouchableWithoutFeedback>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        padding: 20,
        justifyContent: 'center',
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: colors.oliveGreen,
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: colors.textSecondary,
        marginBottom: 40,
        textAlign: 'center',
        lineHeight: 24,
    },
    email: {
        color: colors.sageGreen,
        fontWeight: '600',
    },
    codeContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 32,
        paddingHorizontal: 10,
    },
    codeInput: {
        width: 50,
        height: 60,
        borderWidth: 2,
        borderColor: colors.lightGray,
        borderRadius: 12,
        fontSize: 24,
        fontWeight: 'bold',
        textAlign: 'center',
        color: colors.textPrimary,
        backgroundColor: colors.background,
    },
    codeInputFilled: {
        borderColor: colors.sageGreen,
        backgroundColor: colors.sageGreen + '10',
    },
    loader: {
        marginVertical: 20,
    },
    verifyButton: {
        backgroundColor: colors.sageGreen,
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
        marginBottom: 16,
    },
    verifyButtonText: {
        color: colors.background,
        fontSize: 16,
        fontWeight: '600',
    },
    resendButton: {
        padding: 12,
        alignItems: 'center',
    },
    resendText: {
        color: colors.sageGreen,
        fontSize: 14,
        fontWeight: '600',
    },
    backButton: {
        padding: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
});
