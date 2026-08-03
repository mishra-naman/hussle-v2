import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { API_BASE_URL } from "../api/client";
import { theme } from "../theme";

// Import (paste JSON), export (share the API URL), and log-out. A file
// picker would need expo-document-picker; paste-JSON works without extra
// deps and covers the "move between web + mobile" case.
export function SettingsSheet({ visible, token, onClose, onLogout, onImport, notify }) {
  const [jsonText, setJsonText] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleImport() {
    if (!jsonText.trim()) { notify?.("Paste a JSON export first.", "error"); return; }
    setBusy(true);
    try {
      const result = await onImport(jsonText);
      notify?.(`Imported ${result.importedCount} saves.`);
      setJsonText("");
    } catch (error) {
      notify?.(error?.message || "Import failed.", "error");
    } finally { setBusy(false); }
  }

  async function shareExportLink() {
    // Share the JSON export URL — the receiving app can copy/open with the
    // Bearer token appended by the user manually if they want to re-import.
    await Share.share({
      message: `Hussle export: ${API_BASE_URL}/api/export?format=json (Bearer token required)`,
    });
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ width: "100%" }}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.handle} />
              <Text style={styles.title}>Settings</Text>

              <Text style={styles.sectionTitle}>IMPORT</Text>
              <Text style={styles.hint}>
                Paste the contents of a Hussle JSON export or a browser bookmarks HTML export.
              </Text>
              <TextInput
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setJsonText}
                placeholder="Paste JSON here..."
                placeholderTextColor={theme.colors.faint}
                style={styles.textarea}
                value={jsonText}
              />
              <Pressable disabled={busy} onPress={handleImport} style={[styles.button, styles.primary]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>IMPORT</Text>}
              </Pressable>

              <Text style={styles.sectionTitle}>EXPORT</Text>
              <Text style={styles.hint}>
                Share the export URL. You can open the URL in a browser (with your Bearer token) or use it on the web app.
              </Text>
              <Pressable onPress={shareExportLink} style={[styles.button, styles.ghost]}>
                <Text style={styles.ghostText}>SHARE EXPORT LINK</Text>
              </Pressable>

              <View style={styles.divider} />

              <Pressable onPress={onLogout} style={[styles.button, styles.danger]}>
                <Text style={styles.dangerText}>LOG OUT</Text>
              </Pressable>
              <Pressable onPress={onClose} style={[styles.button, styles.ghost]}>
                <Text style={styles.ghostText}>CLOSE</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: "rgba(0,0,0,0.82)", flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "88%",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  handle: { alignSelf: "center", backgroundColor: theme.colors.border, borderRadius: theme.radius.pill, height: 4, marginBottom: 12, width: 46 },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: "900", marginBottom: 20 },
  sectionTitle: { color: theme.colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1.4, marginTop: 18, marginBottom: 6 },
  hint: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  textarea: {
    backgroundColor: theme.colors.surfaceAlt,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    color: theme.colors.text,
    fontSize: 13,
    marginBottom: 10,
    minHeight: 120,
    padding: 12,
    textAlignVertical: "top",
  },
  divider: { backgroundColor: theme.colors.border, height: 1, marginVertical: 20 },
  button: { alignItems: "center", borderRadius: theme.radius.md, justifyContent: "center", marginTop: 6, paddingVertical: 14 },
  primary: { backgroundColor: theme.colors.accent },
  ghost: { borderColor: theme.colors.border, borderWidth: 1 },
  danger: { borderColor: theme.colors.danger, borderWidth: 1 },
  primaryText: { color: "#fff", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  ghostText: { color: theme.colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  dangerText: { color: theme.colors.danger, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
});
