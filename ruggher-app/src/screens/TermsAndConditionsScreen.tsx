import React from 'react';
import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

export default function TermsAndConditionsScreen({ navigation }: any) {
    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="arrow-back" size={24} color={colors.oliveGreen} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Terms & Conditions</Text>
            </View>

            <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                <Text style={styles.lastUpdated}>Last Updated: 5 February 2026</Text>

                <Text style={styles.paragraph}>
                    Welcome to RuggHER. By using this application, you agree to these Terms and Conditions.
                    Please read them carefully before using the app.
                </Text>

                <Text style={styles.sectionTitle}>1. About RuggHER</Text>
                <Text style={styles.paragraph}>
                    RuggHER is a fitness and wellness application designed specifically for female rugby players.
                    The app provides personalised workout plans, menstrual cycle tracking, injury monitoring, and
                    AI-generated training recommendations.
                </Text>
                <Text style={styles.paragraph}>
                    This application was developed as part of a Master's dissertation project at the University of Birmingham
                    and is provided for research and educational purposes.
                </Text>

                <Text style={styles.sectionTitle}>2. Acceptance of Terms</Text>
                <Text style={styles.paragraph}>
                    By creating an account and using RuggHER, you acknowledge that you have read, understood, and agree
                    to be bound by these Terms and Conditions. If you do not agree, please do not use this application.
                </Text>

                <Text style={styles.sectionTitle}>3. User Accounts</Text>
                <Text style={styles.paragraph}>
                    • You must provide accurate and complete information when creating an account{'\n'}
                    • You are responsible for maintaining the confidentiality of your account credentials{'\n'}
                    • You must be at least 13 years of age to use this application{'\n'}
                    • You agree to notify us immediately of any unauthorised use of your account
                </Text>

                <Text style={styles.sectionTitle}>4. Health and Medical Disclaimers</Text>
                <Text style={styles.importantBox}>
                    <Text style={styles.importantTitle}>⚠️ IMPORTANT HEALTH INFORMATION</Text>
                    {'\n\n'}
                    RuggHER is NOT a medical device and is not intended to diagnose, treat, cure, or prevent any disease
                    or medical condition. The app provides general fitness and wellness information only.
                    {'\n\n'}
                    • Always consult with a qualified healthcare provider before starting any new exercise program{'\n'}
                    • Seek immediate medical attention for any injuries or health concerns{'\n'}
                    • Do not use this app as a substitute for professional medical advice{'\n'}
                    • The AI-generated workout plans are recommendations only and may not be suitable for everyone{'\n'}
                    • Stop exercising immediately if you experience pain, dizziness, or discomfort
                </Text>

                <Text style={styles.sectionTitle}>5. Menstrual Cycle Tracking</Text>
                <Text style={styles.paragraph}>
                    • Menstrual cycle predictions are estimates based on historical data and may not be accurate{'\n'}
                    • Cycle tracking is not a form of contraception{'\n'}
                    • Irregular cycles, health conditions, or medications may affect prediction accuracy{'\n'}
                    • Consult a healthcare provider for any menstrual health concerns
                </Text>

                <Text style={styles.sectionTitle}>6. AI-Generated Content</Text>
                <Text style={styles.paragraph}>
                    RuggHER uses artificial intelligence (Anthropic Claude) to generate personalised workout recommendations.
                    AI-generated content:
                    {'\n\n'}
                    • Is provided for informational purposes only{'\n'}
                    • May not always be accurate or suitable for your individual circumstances{'\n'}
                    • Should be reviewed and modified based on your own fitness level and health status{'\n'}
                    • Does not replace guidance from qualified fitness or medical professionals
                </Text>

                <Text style={styles.sectionTitle}>7. Injury Tracking and Emergency Features</Text>
                <Text style={styles.paragraph}>
                    • The injury tracking feature is for personal record-keeping only{'\n'}
                    • Always seek professional medical evaluation for injuries{'\n'}
                    • The emergency contact SMS feature should not replace calling emergency services (999/112){'\n'}
                    • We are not liable for any delays or failures in emergency notifications
                </Text>

                <Text style={styles.sectionTitle}>8. Data Collection and Privacy</Text>
                <Text style={styles.paragraph}>
                    We collect and process the following information:
                    {'\n\n'}
                    • Account information (name, email, password){'\n'}
                    • Personal details (date of birth, height, weight, rugby position){'\n'}
                    • Health data (menstrual cycle logs, workout records, injuries){'\n'}
                    • Emergency contact information{'\n'}
                    • Location data (only when using safety features with your permission)
                    {'\n\n'}
                    Your data is stored securely and used solely to provide app functionality and for research purposes
                    related to the dissertation project. We do not sell or share your personal data with third parties.
                    {'\n\n'}
                    As this is a research project, anonymised data may be used in academic publications and presentations.
                </Text>

                <Text style={styles.sectionTitle}>8.1 Your Data Rights (GDPR)</Text>
                <Text style={styles.paragraph}>
                    Under UK GDPR, you have the following rights:
                    {'\n\n'}
                    • <Text style={styles.bold}>Right to Access:</Text> Request a copy of your personal data{'\n'}
                    • <Text style={styles.bold}>Right to Rectification:</Text> Correct inaccurate or incomplete data{'\n'}
                    • <Text style={styles.bold}>Right to Erasure:</Text> Request deletion of your data (via Settings → Delete Account){'\n'}
                    • <Text style={styles.bold}>Right to Data Portability:</Text> Receive your data in a machine-readable format{'\n'}
                    • <Text style={styles.bold}>Right to Restrict Processing:</Text> Limit how we use your data{'\n'}
                    • <Text style={styles.bold}>Right to Object:</Text> Object to processing of your personal data{'\n'}
                    • <Text style={styles.bold}>Right to Withdraw Consent:</Text> Withdraw consent at any time
                    {'\n\n'}
                    To exercise these rights, contact: lxp204@student.bham.ac.uk
                </Text>

                <Text style={styles.sectionTitle}>8.2 Data Controller and Legal Basis</Text>
                <Text style={styles.paragraph}>
                    <Text style={styles.bold}>Data Controller:</Text> Leonor Parker, MSc Computer Science student, University of Birmingham
                    {'\n\n'}
                    <Text style={styles.bold}>Legal Basis for Processing:</Text>
                    {'\n'}
                    • Your explicit consent for research participation{'\n'}
                    • Legitimate interests for app functionality{'\n'}
                    • Contractual necessity for providing app services
                    {'\n\n'}
                    <Text style={styles.bold}>Data Protection Officer:</Text> University of Birmingham DPO - dp-officer@contacts.bham.ac.uk
                </Text>

                <Text style={styles.sectionTitle}>8.3 Data Retention and Security</Text>
                <Text style={styles.paragraph}>
                    • Your data is stored securely on encrypted servers{'\n'}
                    • Passwords are hashed using bcrypt encryption{'\n'}
                    • JWT tokens are used for secure authentication{'\n'}
                    • Data is retained for the duration of the research project and up to 5 years thereafter for academic purposes{'\n'}
                    • You may request deletion at any time via Settings → Delete Account{'\n'}
                    • In case of a data breach, affected users will be notified within 72 hours{'\n'}
                    • Anonymous research data may be retained indefinitely for academic purposes
                </Text>

                <Text style={styles.sectionTitle}>8.4 Third-Party Services</Text>
                <Text style={styles.paragraph}>
                    RuggHER uses the following third-party services:
                    {'\n\n'}
                    • <Text style={styles.bold}>Anthropic Claude AI:</Text> Workout plan generation (data sent to Anthropic){'\n'}
                    • <Text style={styles.bold}>Gmail SMTP:</Text> Email verification (Google processes email addresses){'\n'}
                    • <Text style={styles.bold}>Expo/React Native:</Text> App framework (anonymous usage analytics){'\n'}
                    • <Text style={styles.bold}>Device SMS:</Text> Emergency contact messaging (processed locally on device)
                    {'\n\n'}
                    By using this app, you consent to data being processed by these services. No data is transferred outside the UK/EEA except for Anthropic Claude AI processing.
                </Text>

                <Text style={styles.sectionTitle}>8.5 Your Right to Complain</Text>
                <Text style={styles.paragraph}>
                    If you have concerns about how your data is handled, you have the right to lodge a complaint with:
                    {'\n\n'}
                    <Text style={styles.bold}>Information Commissioner's Office (ICO)</Text>{'\n'}
                    Wycliffe House, Water Lane{'\n'}
                    Wilmslow, Cheshire SK9 5AF{'\n'}
                    Tel: 0303 123 1113{'\n'}
                    Website: ico.org.uk
                </Text>

                <Text style={styles.sectionTitle}>9. User Responsibilities</Text>
                <Text style={styles.paragraph}>
                    You agree to:
                    {'\n\n'}
                    • Use the app in accordance with these terms{'\n'}
                    • Provide accurate health and fitness information{'\n'}
                    • Exercise according to your fitness level and capabilities{'\n'}
                    • Not use the app for any unlawful purpose{'\n'}
                    • Not attempt to hack, reverse engineer, or compromise the app's security{'\n'}
                    • Respect the intellectual property rights in the app
                </Text>

                <Text style={styles.sectionTitle}>10. Limitation of Liability</Text>
                <Text style={styles.paragraph}>
                    TO THE MAXIMUM EXTENT PERMITTED BY LAW:
                    {'\n\n'}
                    • RuggHER and its developers are not liable for any injuries, damages, or health issues arising from
                    use of the app{'\n'}
                    • The app is provided "as is" without warranties of any kind{'\n'}
                    • We do not guarantee that the app will be error-free or uninterrupted{'\n'}
                    • We are not responsible for any data loss or security breaches{'\n'}
                    • Our total liability is limited to the amount you paid to use the app (currently £0)
                </Text>

                <Text style={styles.sectionTitle}>11. Intellectual Property</Text>
                <Text style={styles.paragraph}>
                    All content, features, and functionality of RuggHER, including but not limited to software, text,
                    graphics, logos, and AI-generated content, are owned by the app developer and protected by intellectual
                    property laws.
                    {'\n\n'}
                    This app uses:
                    {'\n\n'}
                    • Anthropic Claude AI for workout generation{'\n'}
                    • Expo framework for mobile development{'\n'}
                    • Various open-source libraries (see app documentation)
                </Text>

                <Text style={styles.sectionTitle}>12. Account Termination</Text>
                <Text style={styles.paragraph}>
                    • You may delete your account at any time through the Settings screen{'\n'}
                    • We reserve the right to suspend or terminate accounts that violate these terms{'\n'}
                    • Upon termination, your data will be permanently deleted from our servers
                </Text>

                <Text style={styles.sectionTitle}>13. Changes to Terms</Text>
                <Text style={styles.paragraph}>
                    We may update these Terms and Conditions from time to time. Continued use of the app after changes
                    constitutes acceptance of the updated terms. We will notify users of significant changes through the app.
                </Text>

                <Text style={styles.sectionTitle}>14. Research Project Information</Text>
                <Text style={styles.paragraph}>
                    RuggHER is a dissertation project for the MSc Computer Science programme at the University of Birmingham.
                    By using this app, you consent to your anonymised usage data being included in research findings and
                    academic publications.
                    {'\n\n'}
                    Your privacy is protected: no personally identifiable information will be published.
                </Text>

                <Text style={styles.sectionTitle}>14.1 Research Ethics and Consent</Text>
                <Text style={styles.paragraph}>
                    This research project follows University of Birmingham ethical guidelines.
                    {'\n\n'}
                    <Text style={styles.bold}>Your participation is entirely voluntary.</Text> You may:
                    {'\n\n'}
                    • Withdraw from the research study at any time{'\n'}
                    • Request that your data be excluded from research findings{'\n'}
                    • Continue using the app even if you withdraw from research{'\n'}
                    • Ask questions about the research at any time
                    {'\n\n'}
                    <Text style={styles.bold}>Confidentiality:</Text> Your identity will remain confidential. Only anonymised data (no names, emails, or identifying information) will be used in publications.
                </Text>

                <Text style={styles.sectionTitle}>14.2 Children's Privacy (Under 18)</Text>
                <Text style={styles.paragraph}>
                    If you are under 18 years of age:
                    {'\n\n'}
                    • We recommend discussing app use with a parent or guardian{'\n'}
                    • Parental consent is encouraged for users under 16{'\n'}
                    • We do not knowingly collect sensitive data from children without appropriate safeguards{'\n'}
                    • Parents/guardians may request deletion of a minor's account by contacting us
                </Text>

                <Text style={styles.sectionTitle}>15. Governing Law</Text>
                <Text style={styles.paragraph}>
                    These Terms and Conditions are governed by the laws of England and Wales. Any disputes will be subject
                    to the exclusive jurisdiction of the courts of England and Wales.
                </Text>

                <Text style={styles.sectionTitle}>16. Contact Information</Text>
                <Text style={styles.paragraph}>
                    For questions about these Terms and Conditions or the RuggHER app, please contact:
                    {'\n\n'}
                    Developer: Leonor Parker{'\n'}
                    Institution: University of Birmingham{'\n'}
                    Email: lxp204@student.bham.ac.uk
                </Text>

                <Text style={styles.sectionTitle}>17. Acknowledgment</Text>
                <Text style={styles.paragraph}>
                    By creating an account, you acknowledge that:
                    {'\n\n'}
                    • You have read and understood these Terms and Conditions{'\n'}
                    • You understand the health disclaimers and limitations{'\n'}
                    • You agree to use the app responsibly and at your own risk{'\n'}
                    • You consent to data collection for research purposes{'\n'}
                    • You are using a research/educational app, not a medical device
                </Text>

                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        © 2026 RuggHER - University of Birmingham Dissertation Project
                    </Text>
                    <Text style={styles.footerText}>
                        Version 1.0
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: 60,
        paddingHorizontal: 20,
        paddingBottom: 20,
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.lightGray,
    },
    backButton: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.oliveGreen,
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        padding: 20,
    },
    lastUpdated: {
        fontSize: 12,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginBottom: 20,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.oliveGreen,
        marginTop: 24,
        marginBottom: 12,
    },
    paragraph: {
        fontSize: 14,
        color: colors.textPrimary,
        lineHeight: 22,
        marginBottom: 12,
    },
    bold: {
        fontWeight: '600',
        color: colors.oliveGreen,
    },
    importantBox: {
        backgroundColor: colors.softPink + '20',
        padding: 16,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: colors.softPink,
        marginVertical: 12,
        fontSize: 14,
        color: colors.textPrimary,
        lineHeight: 22,
    },
    importantTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    footer: {
        marginTop: 40,
        marginBottom: 20,
        alignItems: 'center',
    },
    footerText: {
        fontSize: 12,
        color: colors.textSecondary,
        textAlign: 'center',
        marginVertical: 4,
    },
});