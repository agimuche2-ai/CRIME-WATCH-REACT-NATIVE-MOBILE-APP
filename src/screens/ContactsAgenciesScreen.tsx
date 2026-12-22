import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton, Card, DialogModal, FormField, ToggleRow } from '../components/UiPrimitives';
import {
  AGENCY_TYPE_LABELS,
  AgencyType,
  agencyTypeLabel,
  SecurityAgency,
  TrustedContact,
} from '../types/models';
import {
  buildAlertMessage,
  buildEmailSubject,
  selectLatestEvidenceBundle,
} from '../util/alertMessageBuilder';
import {
  dialPhone,
  sendBroadcastEmailWithMedia,
  sendLocationSms,
  sendWhatsAppWithMedia,
} from '../util/emergencyIntents';
import { Colors, Radii, Typography } from '../theme';

const AGENCY_TYPES: AgencyType[] = [
  'POLICE',
  'PRIVATE_SECURITY',
  'AMBULANCE',
  'FIRE',
  'CAMPUS',
];

export function ContactsAgenciesScreen() {
  const {
    profile,
    contacts,
    agencies,
    evidenceClips,
    runtime,
    saveContact,
    deleteContact,
    saveAgency,
    deleteAgency,
  } = useCrimeWatch();

  const [selectedTab, setSelectedTab] = useState<0 | 1>(0);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<TrustedContact | null>(null);
  const [agencyModalOpen, setAgencyModalOpen] = useState(false);
  const [editingAgency, setEditingAgency] = useState<SecurityAgency | null>(null);

  const evidenceUris = useMemo(
    () => selectLatestEvidenceBundle(evidenceClips).map((c) => c.uri),
    [evidenceClips]
  );
  const alertSubject = useMemo(() => buildEmailSubject(profile, runtime), [profile, runtime]);
  const alertBody = useMemo(
    () => buildAlertMessage(profile, runtime, evidenceClips),
    [profile, runtime, evidenceClips]
  );

  const openAdd = () => {
    if (selectedTab === 0) {
      setEditingContact(null);
      setContactModalOpen(true);
    } else {
      setEditingAgency(null);
      setAgencyModalOpen(true);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.inner}>
        <Text style={styles.title}>Trusted Circle</Text>
        <Text style={styles.subtitle}>
          Loved ones & security agencies notified during alerts
        </Text>

        {/* Tabs */}
        <View style={styles.tabs}>
          <Pressable
            onPress={() => setSelectedTab(0)}
            style={[styles.tab, selectedTab === 0 && styles.tabActive]}
            testID="tab_loved_ones"
          >
            <Text style={[styles.tabText, selectedTab === 0 && styles.tabTextActive]}>
              Loved Ones ({contacts.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSelectedTab(1)}
            style={[styles.tab, selectedTab === 1 && styles.tabActive]}
            testID="tab_agencies"
          >
            <Text style={[styles.tabText, selectedTab === 1 && styles.tabTextActive]}>
              Agencies ({agencies.length})
            </Text>
          </Pressable>
        </View>

        {selectedTab === 0 ? (
          <FlatList
            data={contacts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyState
                icon="account-group-outline"
                title="No trusted contacts yet"
                message="Tap + to add family or friends. Include their email so they can monitor your live GPS sessions in Crime Watch."
              />
            }
            renderItem={({ item }) => (
              <Card style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>
                      {[item.relationship, item.phone, item.email].filter(Boolean).join(' · ') ||
                        'No contact info'}
                    </Text>
                  </View>
                  <StatusBadge
                    label={`P${item.priority}`}
                    accentColor={Colors.emeraldSafe}
                    containerColor={Colors.emeraldContainer}
                  />
                </View>

                <View style={styles.itemBottom}>
                  <Text style={styles.itemFlags}>
                    {[
                      item.liveLocationEnabled ? 'Live GPS' : '',
                      item.mediaAlertsEnabled ? 'Media Alerts' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Alerts paused'}
                  </Text>
                  <View style={styles.actionIcons}>
                    <IconAction
                      name="call"
                      color={Colors.emeraldSafe}
                      onPress={() => void dialPhone(item.phone)}
                    />
                    <IconAction
                      name="logo-whatsapp"
                      color={Colors.emeraldSafe}
                      onPress={() =>
                        void sendWhatsAppWithMedia(item.phone, alertBody, evidenceUris)
                      }
                    />
                    <IconAction
                      name="chatbubble-ellipses-outline"
                      color={Colors.infoBlue}
                      onPress={() => void sendLocationSms(item.phone, alertBody)}
                    />
                    {item.email ? (
                      <IconAction
                        name="mail-outline"
                        color={Colors.offWhite}
                        onPress={() =>
                          void sendBroadcastEmailWithMedia(
                            [item.email],
                            alertSubject,
                            alertBody,
                            evidenceUris
                          )
                        }
                      />
                    ) : null}
                    <IconAction
                      name="create-outline"
                      color={Colors.slateSubtle}
                      onPress={() => {
                        setEditingContact(item);
                        setContactModalOpen(true);
                      }}
                    />
                    <IconAction
                      name="trash-outline"
                      color={Colors.sosCrimson}
                      onPress={() => void deleteContact(item.id)}
                    />
                  </View>
                </View>
              </Card>
            )}
          />
        ) : (
          <FlatList
            data={agencies}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyState
                icon="shield-star-outline"
                title="No security agencies added"
                message="Tap + to add Police, Private Security, Campus Security, Fire, or Ambulance dispatch contacts for one-tap emergency dialing & SMS alerts."
              />
            }
            renderItem={({ item }) => (
              <Card style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>
                      {[item.phone, item.email].filter(Boolean).join(' · ')}
                    </Text>
                    {item.dispatchNote ? (
                      <Text style={styles.itemMeta}>{item.dispatchNote}</Text>
                    ) : null}
                  </View>
                  <StatusBadge
                    label={agencyTypeLabel(item.agencyType)}
                    accentColor={Colors.infoBlue}
                    containerColor={Colors.infoContainer}
                  />
                </View>

                <View style={styles.itemBottom}>
                  <Text
                    style={[
                      styles.itemFlags,
                      { color: item.alertEnabled ? Colors.emeraldSafe : Colors.slateSubtle },
                    ]}
                  >
                    {item.alertEnabled ? 'Active dispatch alerts' : 'Alerts muted'}
                  </Text>
                  <View style={styles.actionIcons}>
                    <IconAction
                      name="call"
                      color={Colors.emeraldSafe}
                      onPress={() => void dialPhone(item.phone)}
                    />
                    <IconAction
                      name="logo-whatsapp"
                      color={Colors.emeraldSafe}
                      onPress={() =>
                        void sendWhatsAppWithMedia(item.phone, alertBody, evidenceUris)
                      }
                    />
                    <IconAction
                      name="chatbubble-ellipses-outline"
                      color={Colors.infoBlue}
                      onPress={() => void sendLocationSms(item.phone, alertBody)}
                    />
                    {item.email ? (
                      <IconAction
                        name="mail-outline"
                        color={Colors.offWhite}
                        onPress={() =>
                          void sendBroadcastEmailWithMedia(
                            [item.email],
                            alertSubject,
                            alertBody,
                            evidenceUris
                          )
                        }
                      />
                    ) : null}
                    <IconAction
                      name="create-outline"
                      color={Colors.slateSubtle}
                      onPress={() => {
                        setEditingAgency(item);
                        setAgencyModalOpen(true);
                      }}
                    />
                    <IconAction
                      name="trash-outline"
                      color={Colors.sosCrimson}
                      onPress={() => void deleteAgency(item.id)}
                    />
                  </View>
                </View>
              </Card>
            )}
          />
        )}
      </View>

      {/* Floating Action Button */}
      <Pressable
        onPress={openAdd}
        style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.94 }] }]}
        testID="add_circle_entry_fab"
      >
        <Ionicons name="add" size={28} color={Colors.midnightNavy} />
      </Pressable>

      <ContactEditorModal
        visible={contactModalOpen}
        initial={editingContact}
        onClose={() => setContactModalOpen(false)}
        onSave={async (data) => {
          await saveContact({ contactId: editingContact?.id, ...data });
          setContactModalOpen(false);
        }}
      />

      <AgencyEditorModal
        visible={agencyModalOpen}
        initial={editingAgency}
        onClose={() => setAgencyModalOpen(false)}
        onSave={async (data) => {
          await saveAgency({ agencyId: editingAgency?.id, ...data });
          setAgencyModalOpen(false);
        }}
      />
    </View>
  );
}

function IconAction({
  name,
  color,
  onPress,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.iconBtn} hitSlop={6}>
      <Ionicons name={name} size={19} color={color} />
    </Pressable>
  );
}

function EmptyState({
  icon,
  title,
  message,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  message: string;
}) {
  return (
    <View style={styles.emptyWrap}>
      <MaterialCommunityIcons name={icon} size={52} color={`${Colors.emeraldSafe}99`} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

function ContactEditorModal({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: TrustedContact | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    relationship: string;
    phone: string;
    email: string;
    priority: number;
    liveLocationEnabled: boolean;
    mediaAlertsEnabled: boolean;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [priority, setPriority] = useState(1);
  const [liveLoc, setLiveLoc] = useState(true);
  const [mediaAlerts, setMediaAlerts] = useState(true);

  React.useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? '');
    setRelationship(initial?.relationship ?? '');
    setPhone(initial?.phone ?? '');
    setEmail(initial?.email ?? '');
    setPriority(initial?.priority ?? 1);
    setLiveLoc(initial?.liveLocationEnabled ?? true);
    setMediaAlerts(initial?.mediaAlertsEnabled ?? true);
  }, [visible, initial]);

  return (
    <DialogModal
      visible={visible}
      title={initial ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
      onClose={onClose}
      footer={
        <>
          <AppButton label="Cancel" variant="ghost" compact onPress={onClose} />
          <AppButton
            label="Save"
            compact
            disabled={!name.trim()}
            onPress={() =>
              void onSave({
                name,
                relationship,
                phone,
                email,
                priority,
                liveLocationEnabled: liveLoc,
                mediaAlertsEnabled: mediaAlerts,
              })
            }
            testID="save_contact_button"
          />
        </>
      }
    >
      <FormField label="Name" value={name} onChangeText={setName} placeholder="Full name" />
      <FormField
        label="Relationship"
        value={relationship}
        onChangeText={setRelationship}
        placeholder="e.g. Spouse, Sibling, Friend"
      />
      <FormField
        label="Phone Number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="+1 555 010 9999"
      />
      <FormField
        label="Email (for Live Monitor)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="contact@example.com"
      />
      <View>
        <Text style={styles.sliderLabel}>Priority: {Math.round(priority)} (1 = highest)</Text>
        <Slider
          minimumValue={1}
          maximumValue={5}
          step={1}
          value={priority}
          onValueChange={setPriority}
          minimumTrackTintColor={Colors.emeraldSafe}
          maximumTrackTintColor={Colors.slateBorder}
          thumbTintColor={Colors.emeraldSafe}
        />
      </View>
      <ToggleRow
        label="Receive Live Location"
        value={liveLoc}
        onValueChange={setLiveLoc}
      />
      <ToggleRow
        label="Receive Media Alerts"
        value={mediaAlerts}
        onValueChange={setMediaAlerts}
      />
    </DialogModal>
  );
}

function AgencyEditorModal({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: SecurityAgency | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    agencyType: AgencyType;
    phone: string;
    email: string;
    dispatchNote: string;
    alertEnabled: boolean;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AgencyType>('POLICE');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [alertEnabled, setAlertEnabled] = useState(true);

  React.useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? '');
    setType(initial?.agencyType ?? 'POLICE');
    setPhone(initial?.phone ?? '');
    setEmail(initial?.email ?? '');
    setNote(initial?.dispatchNote ?? '');
    setAlertEnabled(initial?.alertEnabled ?? true);
  }, [visible, initial]);

  return (
    <DialogModal
      visible={visible}
      title={initial ? 'Edit Security Agency' : 'Add Security Agency'}
      onClose={onClose}
      footer={
        <>
          <AppButton label="Cancel" variant="ghost" compact onPress={onClose} />
          <AppButton
            label="Save"
            compact
            disabled={!name.trim() || !phone.trim()}
            onPress={() =>
              void onSave({
                name,
                agencyType: type,
                phone,
                email,
                dispatchNote: note,
                alertEnabled,
              })
            }
            testID="save_agency_button"
          />
        </>
      }
    >
      <FormField label="Agency Name" value={name} onChangeText={setName} placeholder="e.g. City Police" />
      <View style={styles.chipWrap}>
        {AGENCY_TYPES.map((opt) => (
          <Pressable
            key={opt}
            onPress={() => setType(opt)}
            style={[styles.chip, type === opt && styles.chipActive]}
          >
            <Text style={[styles.chipText, type === opt && styles.chipTextActive]}>
              {AGENCY_TYPE_LABELS[opt]}
            </Text>
          </Pressable>
        ))}
      </View>
      <FormField
        label="Emergency Phone"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="911 or dispatch line"
      />
      <FormField
        label="Dispatch Email (Optional)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="dispatch@agency.gov"
      />
      <FormField
        label="Station / Unit Note"
        value={note}
        onChangeText={setNote}
        placeholder="Precinct, gate, or badge note"
      />
      <ToggleRow
        label="Include in Active Alerts"
        value={alertEnabled}
        onValueChange={setAlertEnabled}
      />
    </DialogModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.offWhite,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginBottom: 12,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: Colors.deepSlate,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.slateBorder,
    padding: 4,
    gap: 4,
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: Colors.elevatedSlate,
  },
  tabText: {
    ...Typography.labelLarge,
    color: Colors.slateSubtle,
    fontSize: 13,
  },
  tabTextActive: {
    color: Colors.emeraldSafe,
  },
  listContent: {
    gap: 11,
    paddingBottom: 96,
  },
  itemCard: {
    gap: 10,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemName: {
    ...Typography.titleMedium,
    color: Colors.offWhite,
  },
  itemMeta: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginTop: 2,
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.outlineSubtle,
  },
  itemFlags: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
    fontSize: 10,
    flexShrink: 1,
  },
  actionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 6,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.emeraldSafe,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyTitle: {
    ...Typography.titleMedium,
    color: Colors.offWhite,
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    textAlign: 'center',
  },
  sliderLabel: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    marginBottom: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.slateBorder,
    backgroundColor: Colors.midnightNavy,
  },
  chipActive: {
    borderColor: Colors.emeraldSafe,
    backgroundColor: Colors.emeraldContainer,
  },
  chipText: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    fontSize: 10.5,
  },
  chipTextActive: {
    color: Colors.emeraldSafe,
  },
});
