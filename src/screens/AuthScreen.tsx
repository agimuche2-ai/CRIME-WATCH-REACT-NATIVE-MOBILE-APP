import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { AppButton, Card, FormField } from '../components/UiPrimitives';
import { Colors, Radii, Typography } from '../theme';

interface FeatureItem {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  description: string;
}

const FEATURES: FeatureItem[] = [
  {
    icon: 'map-marker-radius',
    title: 'Live Location Sharing',
    description:
      'Continuously broadcasts exact GPS coordinates to chosen loved ones and security agencies.',
  },
  {
    icon: 'video-outline',
    title: 'Discreet Emergency SOS',
    description:
      'Low-profile emergency screen recording front/back video, snapshots, and surrounding audio.',
  },
  {
    icon: 'cellphone-lock',
    title: 'Anti-Theft Guard',
    description:
      'Flags theft alerts after 3 unverified location checkpoints or failed owner PIN/biometric attempts.',
  },
  {
    icon: 'shield-account-outline',
    title: 'Authorized Live Monitoring',
    description:
      'Only your verified trusted contacts can observe active tracking sessions and alert timelines.',
  },
];

export function AuthScreen() {
  const { signInLocal, signInWithEmail, isCloudConfigured } = useCrimeWatch();

  const [mode, setMode] = useState<'local' | 'email'>(isCloudConfigured ? 'email' : 'local');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === 'email' && isCloudConfigured) {
        if (!email.trim() || password.length < 6) {
          setErrorMsg('Enter a valid email and password (at least 6 characters).');
          setLoading(false);
          return;
        }
        await signInWithEmail(email, password, isSignUp);
      } else {
        await signInLocal(name.trim() || 'Guardian', email.trim() || 'owner@crimewatch.local');
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Banner */}
          <View style={styles.heroContainer}>
            <Image
              source={require('../../assets/images/shield-hero.jpg')}
              style={styles.heroImage}
              resizeMode="cover"
            />
            <View style={styles.heroScrimTop} />
            <View style={styles.heroScrimBottom} />

            <SafeAreaView edges={['top']} style={styles.heroOverlay}>
              <View style={styles.heroPill}>
                <MaterialCommunityIcons name="shield-check" size={14} color={Colors.emeraldSafe} />
                <Text style={styles.heroPillText}>PERSONAL SECURITY</Text>
              </View>
              <Text style={styles.heroTitle}>Crime Watch</Text>
              <Text style={styles.heroSubtitle}>
                Live protection, emergency SOS evidence, and anti-theft response for Android & iOS.
              </Text>
            </SafeAreaView>
          </View>

          <SafeAreaView edges={['bottom']} style={styles.bodyWrapper}>
            <View style={styles.contentColumn}>
              <View style={styles.featuresList}>
                {FEATURES.map((f) => (
                  <Card key={f.title} style={styles.featureCard}>
                    <View style={styles.featureIconCircle}>
                      <MaterialCommunityIcons name={f.icon} size={20} color={Colors.emeraldSafe} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.featureTitle}>{f.title}</Text>
                      <Text style={styles.featureDesc}>{f.description}</Text>
                    </View>
                  </Card>
                ))}
              </View>

              <Card style={styles.authCard}>
                <View style={styles.modeHeader}>
                  <Ionicons
                    name={isCloudConfigured && mode === 'email' ? 'cloud-outline' : 'phone-portrait-outline'}
                    size={16}
                    color={Colors.emeraldSafe}
                  />
                  <Text style={styles.modeHeaderText}>
                    {isCloudConfigured && mode === 'email'
                      ? 'CLOUD ACCOUNT SIGN-IN'
                      : 'ON-DEVICE PROTECTED ACCESS'}
                  </Text>
                </View>

                {mode === 'local' ? (
                  <>
                    <FormField
                      label="Your Name"
                      value={name}
                      onChangeText={setName}
                      placeholder="e.g. Alex Johnson"
                      autoCapitalize="words"
                    />
                    <FormField
                      label="Email (Optional)"
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                  </>
                ) : (
                  <>
                    <FormField
                      label="Email Address"
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <FormField
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      secureTextEntry
                    />
                  </>
                )}

                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                <AppButton
                  label={
                    mode === 'email'
                      ? isSignUp
                        ? 'Create Account'
                        : 'Sign In'
                      : 'Continue to Crime Watch'
                  }
                  onPress={handleSubmit}
                  loading={loading}
                  testID="sign_in_button"
                />

                {isCloudConfigured ? (
                  <View style={styles.switchLinks}>
                    {mode === 'email' ? (
                      <AppButton
                        label={isSignUp ? 'Have an account? Sign in' : 'Need an account? Sign up'}
                        variant="ghost"
                        compact
                        textColor={Colors.infoBlue}
                        onPress={() => setIsSignUp((s) => !s)}
                      />
                    ) : null}
                    <AppButton
                      label={mode === 'email' ? 'Use Offline Local Mode' : 'Use Cloud Email Sign-In'}
                      variant="ghost"
                      compact
                      textColor={Colors.slateSubtle}
                      onPress={() => {
                        setErrorMsg(null);
                        setMode((m) => (m === 'email' ? 'local' : 'email'));
                      }}
                    />
                  </View>
                ) : (
                  <Text style={styles.localHint}>
                    Running in offline-ready local mode. Add Firebase keys to .env anytime to enable real-time cloud sync.
                  </Text>
                )}
              </Card>

              <Text style={styles.footnote}>
                Crime Watch uses visible notifications on Android and standard system indicators on iOS whenever GPS tracking or recording is active.
              </Text>
            </View>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  heroContainer: {
    width: '100%',
    height: 270,
    position: 'relative',
    backgroundColor: Colors.deepSlate,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroScrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: 'rgba(11, 19, 32, 0.35)',
  },
  heroScrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 170,
    backgroundColor: 'rgba(11, 19, 32, 0.72)',
  },
  heroOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 22,
    paddingBottom: 18,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(11, 46, 38, 0.92)',
    borderColor: `${Colors.emeraldSafe}75`,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    marginBottom: 8,
  },
  heroPillText: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
    fontSize: 10.5,
  },
  heroTitle: {
    ...Typography.displayLarge,
    color: Colors.offWhite,
  },
  heroSubtitle: {
    ...Typography.bodyMedium,
    color: Colors.slateSubtle,
    marginTop: 4,
  },
  bodyWrapper: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  contentColumn: {
    width: '100%',
    maxWidth: 540,
    gap: 14,
  },
  featuresList: {
    gap: 10,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 13,
  },
  featureIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.emeraldContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
  },
  featureDesc: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginTop: 2,
  },
  authCard: {
    gap: 12,
    padding: 16,
  },
  modeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modeHeaderText: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
  },
  errorBox: {
    backgroundColor: Colors.sosContainer,
    borderColor: `${Colors.sosCrimson}80`,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.sosBright,
  },
  switchLinks: {
    gap: 2,
  },
  localHint: {
    ...Typography.bodySmall,
    color: Colors.slateMuted,
    textAlign: 'center',
  },
  footnote: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});
