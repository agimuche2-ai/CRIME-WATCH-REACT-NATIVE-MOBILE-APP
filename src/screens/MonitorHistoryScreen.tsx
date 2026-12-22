import React, { useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton, Card, DialogModal } from '../components/UiPrimitives';
import { previewClip } from '../media/evidenceStorage';
import {
  eventTypeLabel,
  LocalEvidenceClip,
  SafetySession,
  sessionModeLabel,
  sessionStatusLabel,
} from '../types/models';
import { openInMaps, shareEvidenceFile } from '../util/emergencyIntents';
import { formatBytes, formatCoords, formatTimestamp } from '../util/format';
import { Colors, Typography } from '../theme';

export function MonitorHistoryScreen() {
  const {
    mySessions,
    sharedSessions,
    evidenceClips,
    selectedSessionEvents,
    selectedEventsLoading,
    isOnline,
    pendingSyncCount,
    isSyncing,
    triggerManualSync,
    selectSessionForTimeline,
    deleteSession,
    refreshEvidenceClips,
    deleteEvidenceClip,
    showMessage,
  } = useCrimeWatch();

  const [selectedTab, setSelectedTab] = useState<0 | 1>(0);
  const [inspectedSession, setInspectedSession] = useState<SafetySession | null>(null);
  const [previewPhotoClip, setPreviewPhotoClip] = useState<LocalEvidenceClip | null>(null);

  const handleOpenClip = async (clip: LocalEvidenceClip) => {
    if (clip.isPhoto) {
      setPreviewPhotoClip(clip);
      return;
    }
    const opened = await previewClip(clip);
    if (!opened) {
      await shareEvidenceFile(clip.uri, clip.isVideo ? 'video/mp4' : 'audio/mp4');
    }
  };

  const handleCloseInspect = () => {
    setInspectedSession(null);
    selectSessionForTimeline(null, true);
  };

  return (
    <View style={styles.root}>
      <View style={styles.inner}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Monitor & History</Text>
            <Text style={styles.subtitle}>
              Incidents, local evidence clips & live shared tracking
            </Text>
          </View>
          <Pressable onPress={refreshEvidenceClips} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={22} color={Colors.slateSubtle} />
          </Pressable>
        </View>

        {!isOnline || pendingSyncCount > 0 ? (
          <Card
            backgroundColor={isOnline ? Colors.infoContainer : Colors.amberContainer}
            borderColor={isOnline ? Colors.infoBlue : Colors.amberWarning}
            style={styles.syncCard}
          >
            <Ionicons
              name={isOnline ? 'cloud-upload-outline' : 'cloud-offline-outline'}
              size={22}
              color={isOnline ? Colors.infoBlue : Colors.amberWarning}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.syncTitle}>
                {!isOnline ? 'Offline Mode Active' : 'Pending Cloud Sync'}
              </Text>
              <Text style={styles.syncSub}>
                {isSyncing
                  ? 'Uploading queued events to cloud...'
                  : pendingSyncCount > 0
                  ? `${pendingSyncCount} item(s) saved locally and queued for sync`
                  : 'Sessions and media continue saving safely offline'}
              </Text>
            </View>
            {isOnline && pendingSyncCount > 0 ? (
              <AppButton
                label={isSyncing ? 'Syncing' : 'Sync'}
                variant="outline"
                compact
                borderColor={Colors.infoBlue}
                textColor={Colors.infoBlue}
                disabled={isSyncing}
                onPress={triggerManualSync}
                testID="monitor_sync_now_button"
              />
            ) : null}
          </Card>
        ) : null}

        {/* Tabs */}
        <View style={styles.tabs}>
          <Pressable
            onPress={() => setSelectedTab(0)}
            style={[styles.tab, selectedTab === 0 && styles.tabActive]}
            testID="tab_my_incidents"
          >
            <Text style={[styles.tabText, selectedTab === 0 && styles.tabTextActive]}>
              My Incidents ({mySessions.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSelectedTab(1)}
            style={[styles.tab, selectedTab === 1 && styles.tabActive]}
            testID="tab_shared_monitor"
          >
            <Text style={[styles.tabText, selectedTab === 1 && styles.tabTextActive]}>
              Shared ({sharedSessions.length})
            </Text>
          </Pressable>
        </View>

        {selectedTab === 0 ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {evidenceClips.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeadingPrimary}>
                  Local Evidence Clips ({evidenceClips.length})
                </Text>
                {evidenceClips.map((clip) => (
                  <Card key={clip.uri} style={styles.clipCard}>
                    <MaterialCommunityIcons
                      name={
                        clip.isPhoto
                          ? 'image-outline'
                          : clip.isVideo
                          ? 'video-outline'
                          : 'microphone-outline'
                      }
                      size={26}
                      color={
                        clip.isPhoto
                          ? Colors.emeraldSafe
                          : clip.isVideo
                          ? Colors.sosCrimson
                          : Colors.infoBlue
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.clipName} numberOfLines={1}>
                        {clip.fileName}
                      </Text>
                      <Text style={styles.clipMeta}>
                        {clip.isPhoto ? 'Photo' : clip.isVideo ? 'Video' : 'Audio'} ·{' '}
                        {formatBytes(clip.sizeBytes)}
                      </Text>
                    </View>
                    <Pressable onPress={() => void handleOpenClip(clip)} style={styles.iconBtn}>
                      <Ionicons name="play" size={19} color={Colors.emeraldSafe} />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void shareEvidenceFile(
                          clip.uri,
                          clip.isPhoto ? 'image/jpeg' : clip.isVideo ? 'video/mp4' : 'audio/mp4'
                        )
                      }
                      style={styles.iconBtn}
                    >
                      <Ionicons name="share-social-outline" size={19} color={Colors.infoBlue} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        deleteEvidenceClip(clip.uri);
                      }}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="trash-outline" size={19} color={Colors.sosCrimson} />
                    </Pressable>
                  </Card>
                ))}
              </View>
            ) : null}

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>Protection & SOS Sessions</Text>
              {mySessions.length === 0 ? (
                <EmptyState
                  icon="history"
                  title="No sessions recorded yet"
                  message="Start Active Protection, Discreet SOS, or Anti-Theft Guard from the Shield tab to record GPS breadcrumbs and emergency alerts."
                />
              ) : (
                mySessions.map((sess) => (
                  <SessionCard
                    key={sess.id}
                    session={sess}
                    isOwner
                    onInspect={() => {
                      setInspectedSession(sess);
                      selectSessionForTimeline(sess.id, true);
                    }}
                    onOpenMap={() =>
                      void openInMaps(sess.latestLat, sess.latestLng, sess.ownerName)
                    }
                    onDelete={() => void deleteSession(sess.id)}
                  />
                ))
              )}
            </View>
          </ScrollView>
        ) : (
          <FlatList
            data={sharedSessions}
            keyExtractor={(s) => s.id}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyState
                icon="radar"
                title="No shared users active"
                message="When a loved one adds your verified email as a Trusted Contact and activates Crime Watch with cloud sync enabled, their live GPS coordinates and alerts will appear here."
              />
            }
            renderItem={({ item }) => (
              <SessionCard
                session={item}
                isOwner={false}
                onInspect={() => {
                  setInspectedSession(item);
                  selectSessionForTimeline(item.id, false);
                }}
                onOpenMap={() => void openInMaps(item.latestLat, item.latestLng, item.ownerName)}
              />
            )}
          />
        )}
      </View>

      {/* Timeline Inspection Dialog */}
      <DialogModal
        visible={inspectedSession !== null}
        title={
          inspectedSession
            ? `${inspectedSession.ownerName} · ${sessionModeLabel(inspectedSession.mode)}`
            : ''
        }
        onClose={handleCloseInspect}
        footer={
          <>
            <AppButton label="Close" variant="ghost" compact onPress={handleCloseInspect} />
            {inspectedSession ? (
              <AppButton
                label="Open Map"
                variant="outline"
                compact
                borderColor={Colors.infoBlue}
                textColor={Colors.infoBlue}
                icon={<Ionicons name="map-outline" size={16} color={Colors.infoBlue} />}
                onPress={() =>
                  void openInMaps(
                    inspectedSession.latestLat,
                    inspectedSession.latestLng,
                    inspectedSession.ownerName
                  )
                }
              />
            ) : null}
          </>
        }
      >
        {inspectedSession ? (
          <View style={styles.timelineWrap}>
            <Text style={styles.bodyText}>
              Status: {sessionStatusLabel(inspectedSession.status)} · Battery{' '}
              {inspectedSession.batteryPercent}%
            </Text>
            <Text style={styles.coordsText}>
              Latest GPS: {formatCoords(inspectedSession.latestLat, inspectedSession.latestLng)}
            </Text>
            {inspectedSession.summaryNote ? (
              <Text style={styles.bodyMuted}>{inspectedSession.summaryNote}</Text>
            ) : null}

            <View style={styles.eventsList}>
              {selectedEventsLoading ? (
                <Text style={styles.bodyMuted}>Loading event timeline...</Text>
              ) : selectedSessionEvents.length === 0 ? (
                <Text style={styles.bodyMuted}>No breadcrumb events logged yet.</Text>
              ) : (
                selectedSessionEvents.slice(0, 25).map((ev) => {
                  const color =
                    ev.eventType === 'THEFT_ALERT' ||
                    ev.eventType === 'AUTH_FAILURE' ||
                    ev.eventType === 'SOS_START'
                      ? Colors.sosCrimson
                      : ev.eventType === 'CHECKPOINT'
                      ? Colors.amberWarning
                      : ev.eventType === 'PHOTO_CLIP' ||
                        ev.eventType === 'VIDEO_CLIP' ||
                        ev.eventType === 'AUDIO_CLIP'
                      ? Colors.infoBlue
                      : Colors.emeraldSafe;
                  return (
                    <View key={ev.id} style={styles.eventItem}>
                      <Text style={[styles.eventHeader, { color }]}>
                        {eventTypeLabel(ev.eventType)} · {formatTimestamp(ev.createdAtMs)}
                      </Text>
                      {ev.note ? <Text style={styles.eventNote}>{ev.note}</Text> : null}
                      {ev.lat !== 0 || ev.lng !== 0 ? (
                        <Text style={styles.eventCoords}>
                          {formatCoords(ev.lat, ev.lng)}
                        </Text>
                      ) : null}
                    </View>
                  );
                })
              )}
            </View>
          </View>
        ) : null}
      </DialogModal>

      {/* Photo Preview Modal */}
      <DialogModal
        visible={previewPhotoClip !== null}
        title={previewPhotoClip?.fileName ?? 'Evidence Photo'}
        onClose={() => setPreviewPhotoClip(null)}
        footer={
          <>
            <AppButton
              label="Close"
              variant="ghost"
              compact
              onPress={() => setPreviewPhotoClip(null)}
            />
            {previewPhotoClip ? (
              <AppButton
                label="Share"
                compact
                onPress={() => {
                  void shareEvidenceFile(previewPhotoClip.uri, 'image/jpeg').catch(() =>
                    showMessage('Unable to share photo')
                  );
                }}
              />
            ) : null}
          </>
        }
      >
        {previewPhotoClip ? (
          <Image
            source={{ uri: previewPhotoClip.uri }}
            style={styles.previewImg}
            resizeMode="contain"
          />
        ) : null}
      </DialogModal>
    </View>
  );
}

function SessionCard({
  session,
  isOwner,
  onInspect,
  onOpenMap,
  onDelete,
}: {
  session: SafetySession;
  isOwner: boolean;
  onInspect: () => void;
  onOpenMap: () => void;
  onDelete?: () => void;
}) {
  const accent =
    session.status === 'THEFT_SUSPECTED'
      ? Colors.sosCrimson
      : session.status === 'ENDED'
      ? Colors.slateSubtle
      : session.mode === 'DISCREET_SOS'
      ? Colors.sosCrimson
      : session.mode === 'ANTI_THEFT'
      ? Colors.amberWarning
      : Colors.emeraldSafe;

  const container =
    session.status === 'THEFT_SUSPECTED'
      ? Colors.sosContainer
      : session.status === 'ENDED'
      ? Colors.elevatedSlate
      : session.mode === 'DISCREET_SOS'
      ? Colors.sosContainer
      : session.mode === 'ANTI_THEFT'
      ? Colors.amberContainer
      : Colors.emeraldContainer;

  return (
    <Card
      onPress={onInspect}
      borderColor={session.status === 'THEFT_SUSPECTED' ? Colors.sosCrimson : Colors.slateBorder}
      style={styles.sessionCard}
    >
      <View style={styles.sessionTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sessionTitle}>
            {isOwner
              ? sessionModeLabel(session.mode)
              : `${session.ownerName} · ${sessionModeLabel(session.mode)}`}
          </Text>
          <Text style={styles.sessionTime}>
            {formatTimestamp(session.updatedAtMs || session.createdAtMs)}
          </Text>
        </View>
        <StatusBadge
          label={sessionStatusLabel(session.status)}
          accentColor={accent}
          containerColor={container}
        />
      </View>

      <View style={styles.sessionBottom}>
        <View style={{ flex: 1 }}>
          <Text style={styles.coordsText}>
            {formatCoords(session.latestLat, session.latestLng)}
          </Text>
          <Text style={styles.sessionMeta}>
            Battery {session.batteryPercent}% · Checkpoints: {session.checkpointCount} · Failed Auth:{' '}
            {session.failedAuthAttempts}
          </Text>
        </View>
        <View style={styles.actionRow}>
          <Pressable onPress={onOpenMap} style={styles.iconBtn}>
            <Ionicons name="map-outline" size={20} color={Colors.infoBlue} />
          </Pressable>
          {onDelete ? (
            <Pressable onPress={onDelete} style={styles.iconBtn}>
              <Ionicons name="trash-outline" size={20} color={Colors.sosCrimson} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Card>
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
      <MaterialCommunityIcons name={icon} size={48} color={`${Colors.emeraldSafe}99`} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.offWhite,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  refreshBtn: {
    padding: 8,
  },
  syncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
    padding: 12,
  },
  syncTitle: {
    ...Typography.labelLarge,
    color: Colors.offWhite,
  },
  syncSub: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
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
  scrollContent: {
    gap: 12,
    paddingBottom: 32,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeadingPrimary: {
    ...Typography.titleSmall,
    color: Colors.emeraldSafe,
  },
  sectionHeading: {
    ...Typography.titleSmall,
    color: Colors.slateSubtle,
    marginTop: 4,
  },
  clipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  clipName: {
    ...Typography.labelMedium,
    color: Colors.offWhite,
    fontSize: 11.5,
  },
  clipMeta: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  iconBtn: {
    padding: 6,
  },
  sessionCard: {
    gap: 10,
  },
  sessionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sessionTitle: {
    ...Typography.titleMedium,
    color: Colors.offWhite,
  },
  sessionTime: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  sessionBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sessionMeta: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  coordsText: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
  },
  bodyText: {
    ...Typography.bodySmall,
    color: Colors.offWhite,
  },
  bodyMuted: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  timelineWrap: {
    gap: 8,
  },
  eventsList: {
    gap: 6,
    marginTop: 4,
  },
  eventItem: {
    backgroundColor: Colors.elevatedSlate,
    borderRadius: 10,
    padding: 9,
    gap: 2,
  },
  eventHeader: {
    ...Typography.labelSmall,
    fontSize: 10.5,
  },
  eventNote: {
    ...Typography.bodySmall,
    color: Colors.offWhite,
  },
  eventCoords: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    fontSize: 10,
  },
  previewImg: {
    width: '100%',
    height: 320,
    borderRadius: 12,
    backgroundColor: Colors.midnightNavy,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    gap: 8,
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
});
