import { useDeferredValue, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SaveCard } from "../components/SaveCard";
import { ReaderSheet } from "../components/ReaderSheet";
import { SettingsSheet } from "../components/SettingsSheet";
import { api, publicCollectionUrl } from "../api/client";
import { theme } from "../theme";
import { formatRelativeTime, formatSyncLabel } from "../utils/time";

const APP_TABS = ["home", "collections", "connect"];
const VIEW_FILTERS = [
  { id: "all", label: "ALL" },
  { id: "favorites", label: "STARRED" },
  { id: "archive", label: "ARCHIVE" },
];

export function MainApp(props) {
  const {
    token,
    data,
    onAnalyzeUrl,
    onCreateCollection,
    onCreateSave,
    onDeleteSave,
    onLogout,
    onRefresh,
    onUpdatePlatform,
    onUpdateSave
  } = props;

  const [activeTab, setActiveTab] = useState("home");
  const [activeView, setActiveView] = useState("all");
  const [readerVisible, setReaderVisible] = useState(false);
  const [readerData, setReaderData] = useState(null);
  const [readerBusy, setReaderBusy] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [activePlatform, setActivePlatform] = useState("all");
  const [activeCollectionId, setActiveCollectionId] = useState("");
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSaveId, setSelectedSaveId] = useState("");
  const [composerVisible, setComposerVisible] = useState(false);
  const [collectionVisible, setCollectionVisible] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(null);
  const [composeError, setComposeError] = useState("");
  const [composeBusy, setComposeBusy] = useState(false);
  const [composeUrl, setComposeUrl] = useState("");
  const [composeTitle, setComposeTitle] = useState("");
  const [composeSummary, setComposeSummary] = useState("");
  const [composeTags, setComposeTags] = useState("");
  const [composeCollectionId, setComposeCollectionId] = useState("");
  const [composePlatformId, setComposePlatformId] = useState("");
  const [composeType, setComposeType] = useState("article");
  const [composeSource, setComposeSource] = useState("");
  const [collectionLabel, setCollectionLabel] = useState("");
  const [collectionDescription, setCollectionDescription] = useState("");
  const [collectionBusy, setCollectionBusy] = useState(false);

  const deferredSearchQuery = useDeferredValue(searchQuery).trim().toLowerCase();
  const effectiveActiveCollectionId = data.collections.some((item) => item.id === activeCollectionId) ? activeCollectionId : "";
  const selectedSave = data.saves.find((item) => item.id === selectedSaveId) || null;
  const activeCollection = data.collections.find((item) => item.id === effectiveActiveCollectionId) || null;
  const platforms = [{ id: "all", label: "All", shortLabel: "ALL", color: theme.colors.text }, ...data.platforms];
  const filteredSaves = data.saves.filter((item) => {
    const isArchived = item.archived === true;
    if (activeView === "archive" && !isArchived) return false;
    if (activeView !== "archive" && isArchived) return false;
    if (activeView === "favorites" && !item.saved) return false;
    const matchesPlatform = activePlatform === "all" || item.platformId === activePlatform;
    const matchesCollection = !effectiveActiveCollectionId || item.collectionId === effectiveActiveCollectionId;
    const matchesSearch = !deferredSearchQuery
      || item.title.toLowerCase().includes(deferredSearchQuery)
      || item.summary.toLowerCase().includes(deferredSearchQuery)
      || item.tags.some((tag) => tag.includes(deferredSearchQuery));

    return matchesPlatform && matchesCollection && matchesSearch;
  });

  useEffect(() => {
    if (!notice) {
      return undefined;
    }
    const timer = setTimeout(() => setNotice(null), 2200);
    return () => clearTimeout(timer);
  }, [notice]);

  function notify(message, tone = "info") {
    setNotice({ message, tone });
  }

  function openComposer() {
    setComposeUrl("");
    setComposeTitle("");
    setComposeSummary("");
    setComposeTags("");
    setComposeCollectionId(effectiveActiveCollectionId || data.collections[0]?.id || "");
    setComposePlatformId(data.platforms[0]?.id || "");
    setComposeType("article");
    setComposeSource("");
    setComposeError("");
    setComposerVisible(true);
  }

  async function handleAnalyze() {
    if (!composeUrl.trim()) {
      setComposeError("Paste a URL first.");
      return;
    }

    setComposeBusy(true);
    setComposeError("");
    try {
      const result = await onAnalyzeUrl(composeUrl.trim());
      setComposeUrl(result.url);
      setComposeTitle(result.title);
      setComposeSummary(result.summary);
      setComposeTags(result.suggestedTags.join(", "));
      setComposeCollectionId(result.suggestedCollectionId || effectiveActiveCollectionId || data.collections[0]?.id || "");
      setComposePlatformId(result.platformId || data.platforms[0]?.id || "");
      setComposeType(result.type || "article");
      setComposeSource(result.source || "");
      notify("Link analyzed.");
    } catch (error) {
      setComposeError(error instanceof Error ? error.message : "Unable to analyze that link.");
    } finally {
      setComposeBusy(false);
    }
  }

  async function handleCreateSave() {
    if (!composeTitle.trim()) {
      setComposeError("Title is required.");
      return;
    }

    setComposeBusy(true);
    setComposeError("");
    try {
      await onCreateSave({
        collectionId: composeCollectionId,
        platformId: composePlatformId,
        source: composeSource,
        summary: composeSummary,
        tags: composeTags,
        title: composeTitle,
        type: composeType,
        url: composeUrl
      });
      setComposerVisible(false);
      notify("Saved to collection.");
    } catch (error) {
      setComposeError(error instanceof Error ? error.message : "Unable to save this link.");
    } finally {
      setComposeBusy(false);
    }
  }

  async function handleToggleSaved(item) {
    setBusyKey(`${item.id}:saved`);
    try {
      await onUpdateSave(item.id, { saved: !item.saved });
      notify(item.saved ? "Removed from saved." : "Marked as saved.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update save.", "error");
    } finally {
      setBusyKey("");
    }
  }

  async function handleOpenReader() {
    if (!selectedSave?.url) { notify("No URL to read.", "error"); return; }
    setReaderVisible(true);
    setReaderData(null);
    setReaderBusy(true);
    try {
      const article = await api.reader(token, selectedSave.id);
      setReaderData(article);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Reader view failed.", "error");
      setReaderVisible(false);
    } finally { setReaderBusy(false); }
  }

  async function handleArchiveSelected() {
    if (!selectedSave) return;
    setBusyKey(`${selectedSave.id}:archive`);
    try {
      await onUpdateSave(selectedSave.id, { archived: !selectedSave.archived });
      setSelectedSaveId("");
      notify(selectedSave.archived ? "Restored." : "Archived.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to archive.", "error");
    } finally { setBusyKey(""); }
  }

  async function handleShareCollection(collection) {
    setBusyKey(`${collection.id}:share`);
    try {
      const updated = await api.shareCollection(token, collection.id, !collection.publicSlug);
      await onRefresh();
      if (updated.publicSlug) {
        const url = publicCollectionUrl(updated.publicSlug);
        await Share.share({ message: `${collection.label} — ${url}`, url });
        notify("Share link ready.");
      } else {
        notify("Sharing disabled.");
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to share.", "error");
    } finally { setBusyKey(""); }
  }

  async function handleImportJson(text) {
    const result = await api.importJson(token, text);
    await onRefresh();
    return result;
  }

  async function handleMoveSave(collectionId) {
    if (!selectedSave) {
      return;
    }
    setBusyKey(`${selectedSave.id}:move`);
    try {
      await onUpdateSave(selectedSave.id, { collectionId });
      setSelectedSaveId("");
      notify("Save moved.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to move save.", "error");
    } finally {
      setBusyKey("");
    }
  }

  async function handleDeleteSave() {
    if (!selectedSave) {
      return;
    }
    setBusyKey(`${selectedSave.id}:delete`);
    try {
      await onDeleteSave(selectedSave.id);
      setSelectedSaveId("");
      notify("Save deleted.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to delete save.", "error");
    } finally {
      setBusyKey("");
    }
  }

  async function handleCreateCollection() {
    if (!collectionLabel.trim()) {
      notify("Collection name is required.", "error");
      return;
    }
    setCollectionBusy(true);
    try {
      await onCreateCollection({
        label: collectionLabel.trim(),
        description: collectionDescription.trim()
      });
      setCollectionLabel("");
      setCollectionDescription("");
      setCollectionVisible(false);
      notify("Collection created.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to create collection.", "error");
    } finally {
      setCollectionBusy(false);
    }
  }

  async function handlePlatformToggle(platform) {
    setBusyKey(`${platform.id}:connect`);
    try {
      await onUpdatePlatform(platform.id, { connected: !platform.connected });
      notify(platform.connected ? `Disconnected ${platform.label}.` : `Connected ${platform.label}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update connection.", "error");
    } finally {
      setBusyKey("");
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      notify("Workspace refreshed.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to refresh.", "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function openOriginal() {
    if (!selectedSave?.url) {
      return;
    }
    try {
      await Linking.openURL(selectedSave.url);
    } catch {
      notify("Could not open that URL.", "error");
    }
  }

  async function shareSelected() {
    if (!selectedSave?.url) {
      return;
    }
    await Share.share({ message: selectedSave.url, title: selectedSave.title, url: selectedSave.url });
  }

  return (
    <View style={styles.screen}>
      {notice ? (
        <View style={[styles.notice, notice.tone === "error" ? styles.noticeError : null]}>
          <Text style={styles.noticeText}>{notice.message}</Text>
        </View>
      ) : null}

      <View style={[styles.row, styles.header]}>
        <View>
          <Text style={styles.brand}>hussle</Text>
          <Text style={styles.meta}>{data.stats.saveCount} saves across {data.stats.collectionCount} collections</Text>
        </View>
        <View style={[styles.row, styles.gap]}>
          <Pressable onPress={() => setSearchVisible((value) => !value)} style={styles.ghostButton}>
            <Text style={styles.ghostText}>{searchVisible ? "CLOSE" : "SEARCH"}</Text>
          </Pressable>
          <Pressable onPress={openComposer} style={styles.primaryButtonSmall}>
            <Text style={styles.primaryText}>ADD</Text>
          </Pressable>
        </View>
      </View>

      {searchVisible ? (
        <View style={styles.padX}>
          <TextInput
            onChangeText={setSearchQuery}
            placeholder="Search saves, tags, topics..."
            placeholderTextColor={theme.colors.faint}
            style={styles.input}
            value={searchQuery}
          />
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.scroll}>
        {activeTab === "home" ? (
          <View>
            <ScrollView horizontal contentContainerStyle={[styles.padX, styles.gap, { marginBottom: 10 }]} showsHorizontalScrollIndicator={false}>
              {VIEW_FILTERS.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => setActiveView(entry.id)}
                  style={[styles.chip, activeView === entry.id ? { borderColor: theme.colors.accent, backgroundColor: `${theme.colors.accent}22` } : null]}
                >
                  <Text style={[styles.chipText, activeView === entry.id ? { color: theme.colors.accentSoft } : null]}>{entry.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView horizontal contentContainerStyle={[styles.padX, styles.gap]} showsHorizontalScrollIndicator={false}>
              {platforms.map((platform) => (
                <Pressable
                  key={platform.id}
                  onPress={() => setActivePlatform(platform.id)}
                  style={[
                    styles.chip,
                    activePlatform === platform.id ? { borderColor: platform.color, backgroundColor: `${platform.color}22` } : null
                  ]}
                >
                  <Text style={[styles.chipText, activePlatform === platform.id ? { color: platform.color } : null]}>
                    {platform.shortLabel}
                  </Text>
                  <Text style={[styles.chipText, activePlatform === platform.id ? { color: platform.color } : null]}>
                    {platform.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {!activeCollection ? (
              <View style={[styles.padX, styles.sectionTop]}>
                <View style={[styles.row, styles.space]}>
                  <Text style={styles.sectionTitle}>COLLECTIONS</Text>
                  <Pressable onPress={() => setActiveTab("collections")}>
                    <Text style={styles.linkText}>VIEW ALL</Text>
                  </Pressable>
                </View>
                <ScrollView horizontal contentContainerStyle={styles.gap} showsHorizontalScrollIndicator={false}>
                  {data.collections.slice(0, 5).map((collection) => (
                    <Pressable
                      key={collection.id}
                      onPress={() => setActiveCollectionId(collection.id)}
                      style={[styles.card, { width: 150, borderColor: `${collection.color}66` }]}
                    >
                      <View style={[styles.badgeBox, { backgroundColor: `${collection.color}22` }]}>
                        <Text style={[styles.badgeBoxText, { color: collection.color }]}>{collection.badge}</Text>
                      </View>
                      <Text style={styles.cardTitle}>{collection.label}</Text>
                      <Text style={styles.meta}>{collection.count} saves</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <View style={[styles.row, styles.space, styles.padX, styles.sectionTop]}>
                <View>
                  <Text style={styles.headerTitle}>{activeCollection.label}</Text>
                  <Text style={styles.meta}>{activeCollection.count} saves</Text>
                </View>
                <Pressable onPress={() => setActiveCollectionId("")} style={styles.ghostButton}>
                  <Text style={styles.ghostText}>CLEAR</Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.padX, styles.list]}>
              {filteredSaves.length ? filteredSaves.map((item) => (
                <SaveCard
                  busy={busyKey === `${item.id}:saved`}
                  item={item}
                  key={item.id}
                  onOpen={setSelectedSaveId}
                  onToggleSaved={handleToggleSaved}
                />
              )) : (
                <View style={styles.emptyState}>
                  <Text style={styles.cardTitle}>No saves match this filter.</Text>
                  <Text style={styles.meta}>Try a different platform, collection, or search query.</Text>
                </View>
              )}
            </View>
          </View>
        ) : null}

        {activeTab === "collections" ? (
          <View style={[styles.padX, styles.sectionTop]}>
            <View style={styles.grid}>
              {data.collections.map((collection) => (
                <Pressable
                  key={collection.id}
                  onPress={() => {
                    setActiveTab("home");
                    setActiveCollectionId(collection.id);
                  }}
                  onLongPress={() => handleShareCollection(collection)}
                  style={[styles.card, styles.half, { borderColor: `${collection.color}66` }]}
                >
                  <View style={[styles.badgeBox, { backgroundColor: `${collection.color}22` }]}>
                    <Text style={[styles.badgeBoxText, { color: collection.color }]}>{collection.badge}</Text>
                  </View>
                  <Text style={styles.cardTitle}>{collection.label}</Text>
                  <Text style={styles.meta}>{collection.description}</Text>
                  <Text style={styles.linkText}>
                    {collection.count} saves{collection.publicSlug ? " · SHARED" : ""}
                  </Text>
                </Pressable>
              ))}
              <Pressable onPress={() => setCollectionVisible(true)} style={[styles.card, styles.half, styles.dashed]}>
                <Text style={styles.cardTitle}>NEW COLLECTION</Text>
                <Text style={styles.meta}>Create a custom bucket for things you want to revisit.</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {activeTab === "connect" ? (
          <View style={[styles.padX, styles.sectionTop]}>
            <View style={[styles.row, styles.space]}>
              <Text style={styles.sectionTitle}>CONNECTED PLATFORMS</Text>
              <Pressable onPress={handleRefresh} style={styles.ghostButton}>
                {refreshing ? <ActivityIndicator color={theme.colors.muted} size="small" /> : <Text style={styles.ghostText}>REFRESH</Text>}
              </Pressable>
            </View>

            <View style={styles.list}>
              {data.platforms.map((platform) => (
                <View key={platform.id} style={[styles.card, styles.row, styles.space, { borderColor: platform.connected ? `${platform.color}66` : theme.colors.border }]}>
                  <View style={[styles.row, styles.alignCenter]}>
                    <View style={[styles.badgeBox, { backgroundColor: `${platform.color}22`, marginBottom: 0 }]}>
                      <Text style={[styles.badgeBoxText, { color: platform.color }]}>{platform.shortLabel}</Text>
                    </View>
                    <View style={{ marginLeft: 12 }}>
                      <Text style={styles.cardTitle}>{platform.label}</Text>
                      <Text style={styles.meta}>{formatSyncLabel(platform.lastSyncedAt)}</Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => handlePlatformToggle(platform)}
                    style={[
                      styles.chip,
                      platform.connected ? { borderColor: platform.color, backgroundColor: `${platform.color}22` } : null
                    ]}
                  >
                    <Text style={[styles.chipText, platform.connected ? { color: platform.color } : null]}>
                      {busyKey === `${platform.id}:connect` ? "..." : platform.connected ? "CONNECTED" : "CONNECT"}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>

            <View style={[styles.card, styles.sectionTop]}>
              <Text style={styles.cardTitle}>AI Auto-Categorization</Text>
              <Text style={styles.meta}>Every new link is analyzed by the backend, tagged, and suggested into the best collection.</Text>
            </View>

            <Pressable onPress={() => setSettingsVisible(true)} style={[styles.ghostButton, { marginTop: 18 }]}>
              <Text style={styles.ghostText}>IMPORT / EXPORT / SETTINGS</Text>
            </Pressable>
            <Pressable onPress={onLogout} style={[styles.ghostButton, { borderColor: theme.colors.danger, marginTop: 10 }]}>
              <Text style={[styles.ghostText, { color: theme.colors.danger }]}>LOG OUT</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.tabBar}>
        {APP_TABS.map((tab) => (
          <Pressable key={tab} onPress={() => setActiveTab(tab)} style={styles.tab}>
            <Text style={[styles.tabText, activeTab === tab ? styles.tabTextActive : null]}>{tab.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>

      <Modal animationType="slide" onRequestClose={() => setSelectedSaveId("")} transparent visible={Boolean(selectedSave)}>
        <Pressable onPress={() => setSelectedSaveId("")} style={styles.overlay}>
          <Pressable onPress={() => {}} style={styles.sheet}>
            {selectedSave ? (
              <ScrollView>
                <View style={styles.handle} />
                <View style={[styles.row, styles.gap, { flexWrap: "wrap", marginBottom: 16 }]}>
                  <View style={[styles.chip, { borderColor: selectedSave.platformColor, backgroundColor: `${selectedSave.platformColor}22` }]}>
                    <Text style={[styles.chipText, { color: selectedSave.platformColor }]}>{selectedSave.platformShortLabel}</Text>
                    <Text style={[styles.chipText, { color: selectedSave.platformColor }]}>{selectedSave.type.toUpperCase()}</Text>
                  </View>
                  <View style={[styles.chip, { borderColor: selectedSave.collectionColor, backgroundColor: `${selectedSave.collectionColor}22` }]}>
                    <Text style={[styles.chipText, { color: selectedSave.collectionColor }]}>{selectedSave.collectionLabel}</Text>
                  </View>
                </View>
                <Text style={styles.headerTitle}>{selectedSave.title}</Text>
                <Text style={[styles.meta, { fontSize: 14, lineHeight: 21, marginTop: 8 }]}>{selectedSave.summary || "No summary for this save yet."}</Text>
                <Text style={[styles.meta, { marginTop: 10 }]}>{selectedSave.source} · {formatRelativeTime(selectedSave.createdAt)}</Text>
                <View style={[styles.row, styles.gap, { flexWrap: "wrap", marginTop: 16 }]}>
                  {selectedSave.tags.map((tag) => (
                    <View key={tag} style={styles.tag}>
                      <Text style={styles.tagText}>#{tag}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[styles.sectionTitle, { marginTop: 20, marginBottom: 10 }]}>MOVE TO COLLECTION</Text>
                <View style={[styles.row, styles.gap, { flexWrap: "wrap" }]}>
                  {data.collections.map((collection) => (
                    <Pressable
                      key={collection.id}
                      onPress={() => handleMoveSave(collection.id)}
                      style={[
                        styles.chip,
                        selectedSave.collectionId === collection.id ? { borderColor: collection.color, backgroundColor: `${collection.color}22` } : null
                      ]}
                    >
                      <Text style={[styles.chipText, selectedSave.collectionId === collection.id ? { color: collection.color } : null]}>
                        {collection.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={[styles.row, styles.gap, { marginTop: 22 }]}>
                  <Pressable onPress={openOriginal} style={styles.primaryButtonFill}><Text style={styles.primaryText}>OPEN</Text></Pressable>
                  <Pressable onPress={handleOpenReader} style={styles.ghostButtonFill}><Text style={styles.ghostText}>READ</Text></Pressable>
                  <Pressable onPress={shareSelected} style={styles.ghostButtonFill}><Text style={styles.ghostText}>SHARE</Text></Pressable>
                </View>
                <View style={[styles.row, styles.gap, { marginTop: 10 }]}>
                  <Pressable onPress={handleArchiveSelected} style={styles.ghostButtonFill}>
                    <Text style={styles.ghostText}>{selectedSave.archived ? "RESTORE" : "ARCHIVE"}</Text>
                  </Pressable>
                  <Pressable onPress={handleDeleteSave} style={[styles.ghostButtonFill, { borderColor: theme.colors.danger }]}>
                    <Text style={[styles.ghostText, { color: theme.colors.danger }]}>DELETE</Text>
                  </Pressable>
                </View>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal animationType="slide" onRequestClose={() => setComposerVisible(false)} transparent visible={composerVisible}>
        <View style={styles.overlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={styles.sheet}>
              <ScrollView keyboardShouldPersistTaps="handled">
                <View style={styles.handle} />
                <Text style={styles.headerTitle}>Save anything</Text>
                <Text style={[styles.meta, { marginBottom: 14 }]}>Paste a URL, analyze it, then store it in the right collection.</Text>
                <TextInput autoCapitalize="none" onChangeText={setComposeUrl} placeholder="Paste a URL" placeholderTextColor={theme.colors.faint} style={styles.input} value={composeUrl} />
                <Pressable disabled={composeBusy} onPress={handleAnalyze} style={styles.primaryButtonFill}>
                  {composeBusy ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryText}>ANALYZE LINK</Text>}
                </Pressable>
                <TextInput onChangeText={setComposeTitle} placeholder="Title" placeholderTextColor={theme.colors.faint} style={styles.input} value={composeTitle} />
                <TextInput multiline onChangeText={setComposeSummary} placeholder="Summary" placeholderTextColor={theme.colors.faint} style={[styles.input, styles.multi]} value={composeSummary} />
                <TextInput autoCapitalize="none" onChangeText={setComposeTags} placeholder="Tags, separated by commas" placeholderTextColor={theme.colors.faint} style={styles.input} value={composeTags} />
                <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>CHOOSE COLLECTION</Text>
                <View style={[styles.row, styles.gap, { flexWrap: "wrap" }]}>
                  {data.collections.map((collection) => (
                    <Pressable
                      key={collection.id}
                      onPress={() => setComposeCollectionId(collection.id)}
                      style={[styles.chip, composeCollectionId === collection.id ? { borderColor: collection.color, backgroundColor: `${collection.color}22` } : null]}
                    >
                      <Text style={[styles.chipText, composeCollectionId === collection.id ? { color: collection.color } : null]}>{collection.label}</Text>
                    </Pressable>
                  ))}
                </View>
                {composeError ? <Text style={styles.error}>{composeError}</Text> : null}
                <View style={[styles.row, styles.gap, { marginTop: 18 }]}>
                  <Pressable onPress={() => setComposerVisible(false)} style={styles.ghostButtonFill}><Text style={styles.ghostText}>CANCEL</Text></Pressable>
                  <Pressable onPress={handleCreateSave} style={styles.primaryButtonFill}><Text style={styles.primaryText}>SAVE</Text></Pressable>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <ReaderSheet
        visible={readerVisible}
        busy={readerBusy}
        data={readerData}
        onClose={() => setReaderVisible(false)}
      />

      <SettingsSheet
        visible={settingsVisible}
        token={token}
        onClose={() => setSettingsVisible(false)}
        onLogout={() => { setSettingsVisible(false); onLogout(); }}
        onImport={handleImportJson}
        notify={notify}
      />

      <Modal animationType="fade" onRequestClose={() => setCollectionVisible(false)} transparent visible={collectionVisible}>
        <View style={styles.centerOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.headerTitle}>New collection</Text>
            <TextInput onChangeText={setCollectionLabel} placeholder="Collection name" placeholderTextColor={theme.colors.faint} style={styles.input} value={collectionLabel} />
            <TextInput multiline onChangeText={setCollectionDescription} placeholder="Description" placeholderTextColor={theme.colors.faint} style={[styles.input, styles.multi]} value={collectionDescription} />
            <View style={[styles.row, styles.gap]}>
              <Pressable onPress={() => setCollectionVisible(false)} style={styles.ghostButtonFill}><Text style={styles.ghostText}>CANCEL</Text></Pressable>
              <Pressable onPress={handleCreateCollection} style={styles.primaryButtonFill}>
                {collectionBusy ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryText}>CREATE</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background, flex: 1, paddingTop: Platform.OS === "android" ? 20 : 0 },
  notice: { alignSelf: "center", backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.accent, borderRadius: theme.radius.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, position: "absolute", top: Platform.OS === "android" ? 28 : 54, zIndex: 20 },
  noticeError: { borderColor: theme.colors.danger },
  noticeText: { color: theme.colors.text, fontSize: 12, fontWeight: "600" },
  row: { flexDirection: "row" },
  alignCenter: { alignItems: "center" },
  space: { justifyContent: "space-between" },
  gap: { gap: 10 },
  header: { alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 16 },
  brand: { color: theme.colors.text, fontSize: 28, fontWeight: "900", letterSpacing: -1 },
  headerTitle: { color: theme.colors.text, fontSize: 22, fontWeight: "900" },
  meta: { color: theme.colors.muted, fontSize: 12, marginTop: 2 },
  sectionTitle: { color: theme.colors.muted, fontSize: 11, fontWeight: "800", letterSpacing: 1, textTransform: "uppercase" },
  linkText: { color: theme.colors.accentSoft, fontSize: 11, fontWeight: "700", marginTop: 14 },
  padX: { paddingHorizontal: 20 },
  sectionTop: { marginTop: 22 },
  scroll: { paddingBottom: 140 },
  list: { gap: 12, marginTop: 18 },
  card: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.lg, borderWidth: 1, padding: 16 },
  emptyState: { alignItems: "center", backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.lg, borderWidth: 1, padding: 24 },
  cardTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800", marginBottom: 6 },
  badgeBox: { alignItems: "center", borderRadius: theme.radius.sm, justifyContent: "center", marginBottom: 12, minHeight: 38, width: 46 },
  badgeBoxText: { fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  chip: { alignItems: "center", borderColor: theme.colors.border, borderRadius: theme.radius.pill, borderWidth: 1, flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: theme.colors.muted, fontSize: 11, fontWeight: "700" },
  tag: { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radius.sm, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 5 },
  tagText: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  input: { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border, borderRadius: theme.radius.md, borderWidth: 1, color: theme.colors.text, fontSize: 14, marginBottom: 12, paddingHorizontal: 14, paddingVertical: 14 },
  multi: { minHeight: 96, textAlignVertical: "top" },
  ghostButton: { alignItems: "center", borderColor: theme.colors.border, borderRadius: theme.radius.md, borderWidth: 1, justifyContent: "center", minHeight: 38, minWidth: 84, paddingHorizontal: 12 },
  ghostButtonFill: { alignItems: "center", borderColor: theme.colors.border, borderRadius: theme.radius.md, borderWidth: 1, flex: 1, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  primaryButtonSmall: { alignItems: "center", backgroundColor: theme.colors.accent, borderRadius: theme.radius.md, justifyContent: "center", minHeight: 38, minWidth: 64, paddingHorizontal: 12 },
  primaryButtonFill: { alignItems: "center", backgroundColor: theme.colors.accent, borderRadius: theme.radius.md, flex: 1, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  ghostText: { color: theme.colors.muted, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  primaryText: { color: theme.colors.text, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  half: { width: "48%" },
  dashed: { borderStyle: "dashed", justifyContent: "center", minHeight: 160 },
  tabBar: { backgroundColor: theme.colors.background, borderTopColor: "#111620", borderTopWidth: 1, bottom: 0, flexDirection: "row", left: 0, paddingBottom: Platform.OS === "ios" ? 28 : 18, paddingTop: 14, position: "absolute", right: 0 },
  tab: { alignItems: "center", flex: 1 },
  tabText: { color: theme.colors.faint, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  tabTextActive: { color: theme.colors.accentSoft },
  overlay: { backgroundColor: "rgba(0,0,0,0.82)", flex: 1, justifyContent: "flex-end" },
  centerOverlay: { alignItems: "center", backgroundColor: "rgba(0,0,0,0.72)", flex: 1, justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 24, paddingHorizontal: 20, paddingTop: 12 },
  dialog: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: 24, borderWidth: 1, padding: 20, width: "100%" },
  handle: { alignSelf: "center", backgroundColor: theme.colors.border, borderRadius: theme.radius.pill, height: 4, marginBottom: 18, width: 46 },
  error: { color: theme.colors.danger, fontSize: 12, marginTop: 12 }
});
