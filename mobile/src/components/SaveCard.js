import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";
import { formatRelativeTime } from "../utils/time";

export function SaveCard({ busy, item, onOpen, onToggleSaved }) {
  return (
    <Pressable onPress={() => onOpen(item.id)} style={styles.card}>
      <View style={[styles.accentBar, { backgroundColor: item.platformColor }]} />
      <View style={styles.content}>
        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <View style={[styles.badge, { borderColor: item.platformColor, backgroundColor: `${item.platformColor}22` }]}>
              <Text style={[styles.badgeText, { color: item.platformColor }]}>{item.platformShortLabel}</Text>
              <Text style={[styles.badgeText, { color: item.platformColor }]}>{item.type.toUpperCase()}</Text>
            </View>
            <Text style={styles.meta}>{formatRelativeTime(item.createdAt)}</Text>
          </View>
          <Pressable disabled={busy} onPress={() => onToggleSaved(item)} style={styles.saveButton}>
            <Text style={[styles.saveButtonText, item.saved ? styles.saveButtonTextActive : null]}>
              {item.saved ? "SAVED" : "SAVE"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.summary}>{item.summary || "No summary yet."}</Text>

        <View style={styles.footer}>
          <View style={styles.tags}>
            {item.tags.slice(0, 2).map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>#{tag}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.source}>{item.source}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: "#161B24",
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    overflow: "hidden",
    position: "relative"
  },
  accentBar: {
    bottom: 0,
    left: 0,
    position: "absolute",
    top: 0,
    width: 4
  },
  content: {
    padding: 16,
    paddingLeft: 20
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  rowLeft: {
    alignItems: "center",
    flexDirection: "row"
  },
  badge: {
    alignItems: "center",
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6
  },
  meta: {
    color: theme.colors.faint,
    fontSize: 11,
    marginLeft: 8
  },
  saveButton: {
    paddingHorizontal: 4,
    paddingVertical: 4
  },
  saveButtonText: {
    color: theme.colors.faint,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6
  },
  saveButtonTextActive: {
    color: theme.colors.warning
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
    marginBottom: 8
  },
  summary: {
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12
  },
  footer: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  tag: {
    backgroundColor: theme.colors.surfaceAlt,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  tagText: {
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: "600"
  },
  source: {
    color: theme.colors.faint,
    flex: 1,
    fontSize: 11,
    fontStyle: "italic",
    marginLeft: 12,
    textAlign: "right"
  }
});
