import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

// Reader-view sheet backed by /api/saves/:id/reader. Kept in its own file
// because it's self-contained and MainApp.js is already the biggest file.
export function ReaderSheet({ visible, busy, data, onClose }) {
  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          {busy || !data ? (
            <View style={styles.loading}>
              <ActivityIndicator color={theme.colors.accentSoft} size="large" />
              <Text style={styles.loadingText}>Fetching reader view...</Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.body}>
              <Text style={styles.title}>{data.title}</Text>
              <Text style={styles.meta}>
                {data.host}
                {data.byline ? ` · by ${data.byline}` : ""}
                {` · ${data.readingMinutes} min read · ${data.wordCount.toLocaleString()} words`}
              </Text>
              {data.description ? <Text style={styles.description}>{data.description}</Text> : null}
              {data.paragraphs.length === 0 ? (
                <Text style={styles.description}>Couldn't extract paragraphs from this page.</Text>
              ) : (
                data.paragraphs.map((paragraph, index) => (
                  <Text key={index} style={styles.paragraph}>{paragraph}</Text>
                ))
              )}
              <View style={styles.actions}>
                <Pressable onPress={() => data.url && Linking.openURL(data.url)} style={[styles.button, styles.primary]}>
                  <Text style={styles.primaryText}>OPEN ORIGINAL</Text>
                </Pressable>
                <Pressable onPress={onClose} style={[styles.button, styles.ghost]}>
                  <Text style={styles.ghostText}>CLOSE</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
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
    maxHeight: "92%",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: { alignSelf: "center", backgroundColor: theme.colors.border, borderRadius: theme.radius.pill, height: 4, marginBottom: 12, width: 46 },
  body: { paddingBottom: 40 },
  loading: { alignItems: "center", padding: 40 },
  loadingText: { color: theme.colors.muted, marginTop: 12 },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: "900", lineHeight: 28 },
  meta: { color: theme.colors.muted, fontSize: 12, marginTop: 8, marginBottom: 12 },
  description: { color: theme.colors.muted, fontSize: 14, fontStyle: "italic", lineHeight: 20, marginBottom: 16 },
  paragraph: { color: theme.colors.text, fontSize: 15, lineHeight: 24, marginBottom: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 20 },
  button: { alignItems: "center", borderRadius: theme.radius.md, flex: 1, justifyContent: "center", paddingVertical: 14 },
  primary: { backgroundColor: theme.colors.accent },
  ghost: { borderColor: theme.colors.border, borderWidth: 1 },
  primaryText: { color: "#fff", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  ghostText: { color: theme.colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
});
