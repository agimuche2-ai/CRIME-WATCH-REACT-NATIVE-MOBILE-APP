import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { ToastBanner } from '../components/ToastBanner';
import { AuthScreen } from '../screens/AuthScreen';
import { ProfileSetupScreen } from '../screens/ProfileSetupScreen';
import { ShieldDashboardScreen } from '../screens/ShieldDashboardScreen';
import { ContactsAgenciesScreen } from '../screens/ContactsAgenciesScreen';
import { AntiTheftGuardScreen } from '../screens/AntiTheftGuardScreen';
import { MonitorHistoryScreen } from '../screens/MonitorHistoryScreen';
import { DiscreetSosScreen } from '../screens/DiscreetSosScreen';
import { SettingsModal } from '../screens/SettingsModal';
import { Colors, Typography } from '../theme';

type TabRoute = 'shield' | 'circle' | 'guard' | 'monitor';

interface NavDest {
  route: TabRoute;
  label: string;
  iconActive: keyof typeof MaterialCommunityIcons.glyphMap;
  iconInactive: keyof typeof MaterialCommunityIcons.glyphMap;
  testID: string;
}

const DESTINATIONS: NavDest[] = [
  {
    route: 'shield',
    label: 'Shield',
    iconActive: 'shield-check',
    iconInactive: 'shield-check-outline',
    testID: 'nav_shield',
  },
  {
    route: 'circle',
    label: 'Circle',
    iconActive: 'account-group',
    iconInactive: 'account-group-outline',
    testID: 'nav_circle',
  },
  {
    route: 'guard',
    label: 'Guard',
    iconActive: 'cellphone-lock',
    iconInactive: 'cellphone-lock',
    testID: 'nav_guard',
  },
  {
    route: 'monitor',
    label: 'Monitor',
    iconActive: 'history',
    iconInactive: 'history',
    testID: 'nav_monitor',
  },
];

export function AppShell() {
  const {
    authReady,
    user,
    profile,
    profileLoading,
    autoLaunchSosTick,
    toastMessage,
    dismissToast,
  } = useCrimeWatch();

  const { width } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<TabRoute>('shield');
  const [isSosOpen, setIsSosOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Auto-launch Discreet SOS screen when triggered by Voice SOS or failed owner auth
  useEffect(() => {
    if (autoLaunchSosTick > 0) {
      setIsSosOpen(true);
    }
  }, [autoLaunchSosTick]);

  // Reset route on sign out
  useEffect(() => {
    if (!user) {
      setActiveTab('shield');
      setIsSosOpen(false);
      setShowSettings(false);
    }
  }, [user]);

  if (!authReady) {
    return (
      <View style={styles.centerLoader}>
        <ActivityIndicator size="large" color={Colors.emeraldSafe} />
        <Text style={styles.loaderText}>Initializing Crime Watch...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.root}>
        <AuthScreen />
        <ToastBanner message={toastMessage} onDismiss={dismissToast} />
      </View>
    );
  }

  if (profileLoading) {
    return (
      <View style={styles.centerLoader}>
        <ActivityIndicator size="large" color={Colors.emeraldSafe} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.root}>
        <ProfileSetupScreen />
        <ToastBanner message={toastMessage} onDismiss={dismissToast} />
      </View>
    );
  }

  if (isSosOpen) {
    return (
      <View style={styles.root}>
        <DiscreetSosScreen onExit={() => setIsSosOpen(false)} />
        <ToastBanner message={toastMessage} onDismiss={dismissToast} />
      </View>
    );
  }

  const useSideRail = width >= 600;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.bodyRow}>
        {useSideRail ? (
          <SafeAreaView edges={['left', 'bottom']} style={styles.sideRail}>
            <View style={styles.railLogo}>
              <Ionicons name="shield-checkmark" size={26} color={Colors.emeraldSafe} />
            </View>
            {DESTINATIONS.map((dest) => {
              const selected = activeTab === dest.route;
              return (
                <Pressable
                  key={dest.route}
                  onPress={() => setActiveTab(dest.route)}
                  style={[styles.railItem, selected && styles.railItemActive]}
                  testID={dest.testID}
                >
                  <MaterialCommunityIcons
                    name={selected ? dest.iconActive : dest.iconInactive}
                    size={24}
                    color={selected ? Colors.emeraldSafe : Colors.slateSubtle}
                  />
                  <Text
                    style={[
                      styles.navLabel,
                      { color: selected ? Colors.emeraldSafe : Colors.slateSubtle },
                    ]}
                  >
                    {dest.label}
                  </Text>
                </Pressable>
              );
            })}
          </SafeAreaView>
        ) : null}

        <View style={styles.screenHost}>
          {activeTab === 'shield' ? (
            <ShieldDashboardScreen
              onOpenDiscreetSos={() => setIsSosOpen(true)}
              onOpenAntiTheft={() => setActiveTab('guard')}
              onOpenContacts={() => setActiveTab('circle')}
              onOpenSettings={() => setShowSettings(true)}
            />
          ) : activeTab === 'circle' ? (
            <ContactsAgenciesScreen />
          ) : activeTab === 'guard' ? (
            <AntiTheftGuardScreen />
          ) : (
            <MonitorHistoryScreen />
          )}
        </View>
      </View>

      {!useSideRail ? (
        <SafeAreaView edges={['bottom']} style={styles.bottomBarSafe}>
          <View style={styles.bottomBar}>
            {DESTINATIONS.map((dest) => {
              const selected = activeTab === dest.route;
              return (
                <Pressable
                  key={dest.route}
                  onPress={() => setActiveTab(dest.route)}
                  style={styles.bottomTab}
                  testID={dest.testID}
                >
                  <View style={[styles.tabPill, selected && styles.tabPillActive]}>
                    <MaterialCommunityIcons
                      name={selected ? dest.iconActive : dest.iconInactive}
                      size={22}
                      color={selected ? Colors.emeraldSafe : Colors.slateSubtle}
                    />
                  </View>
                  <Text
                    style={[
                      styles.navLabel,
                      { color: selected ? Colors.emeraldSafe : Colors.slateSubtle },
                    ]}
                  >
                    {dest.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
      ) : null}

      <SettingsModal visible={showSettings} onClose={() => setShowSettings(false)} />
      <ToastBanner message={toastMessage} onDismiss={dismissToast} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
  centerLoader: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loaderText: {
    ...Typography.bodyMedium,
    color: Colors.slateSubtle,
  },
  bodyRow: {
    flex: 1,
    flexDirection: 'row',
  },
  screenHost: {
    flex: 1,
  },
  sideRail: {
    width: 84,
    backgroundColor: Colors.deepSlate,
    borderRightWidth: 1,
    borderRightColor: Colors.outlineSubtle,
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  railLogo: {
    marginBottom: 8,
  },
  railItem: {
    width: 68,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
    gap: 3,
  },
  railItemActive: {
    backgroundColor: Colors.emeraldContainer,
  },
  bottomBarSafe: {
    backgroundColor: Colors.deepSlate,
    borderTopWidth: 1,
    borderTopColor: Colors.outlineSubtle,
  },
  bottomBar: {
    flexDirection: 'row',
    height: 64,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tabPillActive: {
    backgroundColor: Colors.emeraldContainer,
  },
  navLabel: {
    ...Typography.labelSmall,
    fontSize: 10.5,
  },
});
