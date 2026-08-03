import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { theme } from "../theme";

export function AuthScreen({ busy, onSubmit }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("demo@hussle.app");
  const [password, setPassword] = useState("Password123!");
  const [error, setError] = useState("");

  async function handleSubmit() {
    setError("");

    try {
      await onSubmit({
        mode,
        name,
        email,
        password
      });
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Unable to continue.");
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.brandBlock}>
          <Text style={styles.kicker}>SAVE EVERYTHING THAT MATTERS</Text>
          <Text style={styles.title}>hussle</Text>
          <Text style={styles.subtitle}>
            A mobile-first save system for links, notes, collections, and platform connections.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.modeRow}>
            <Pressable onPress={() => setMode("login")} style={[styles.modeChip, mode === "login" ? styles.modeChipActive : null]}>
              <Text style={[styles.modeChipText, mode === "login" ? styles.modeChipTextActive : null]}>LOG IN</Text>
            </Pressable>
            <Pressable onPress={() => setMode("register")} style={[styles.modeChip, mode === "register" ? styles.modeChipActive : null]}>
              <Text style={[styles.modeChipText, mode === "register" ? styles.modeChipTextActive : null]}>SIGN UP</Text>
            </Pressable>
          </View>

          {mode === "register" ? (
            <TextInput
              autoCapitalize="words"
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={theme.colors.faint}
              style={styles.input}
              value={name}
            />
          ) : null}

          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor={theme.colors.faint}
            style={styles.input}
            value={email}
          />

          <TextInput
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={theme.colors.faint}
            secureTextEntry
            style={styles.input}
            value={password}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable disabled={busy} onPress={handleSubmit} style={[styles.primaryButton, busy ? styles.primaryButtonDisabled : null]}>
            {busy ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryButtonText}>{mode === "login" ? "ENTER HUSSLE" : "CREATE ACCOUNT"}</Text>}
          </Pressable>

          <Pressable
            onPress={() => {
              setMode("login");
              setEmail("demo@hussle.app");
              setPassword("Password123!");
              setError("");
            }}
            style={styles.demoButton}
          >
            <Text style={styles.demoButtonText}>USE DEMO ACCOUNT</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  scrollContent: {
    backgroundColor: theme.colors.background,
    flexGrow: 1,
    justifyContent: "center",
    padding: 24
  },
  brandBlock: {
    marginBottom: 28
  },
  kicker: {
    color: theme.colors.accentSoft,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    marginBottom: 10
  },
  title: {
    color: theme.colors.text,
    fontSize: 42,
    fontWeight: "900",
    letterSpacing: -1.5,
    marginBottom: 10
  },
  subtitle: {
    color: theme.colors.muted,
    fontSize: 15,
    lineHeight: 23
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20
  },
  modeRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 18
  },
  modeChip: {
    backgroundColor: theme.colors.surfaceAlt,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 12
  },
  modeChipActive: {
    borderColor: theme.colors.accent,
    backgroundColor: `${theme.colors.accent}22`
  },
  modeChipText: {
    color: theme.colors.muted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textAlign: "center"
  },
  modeChipTextActive: {
    color: theme.colors.accentSoft
  },
  input: {
    backgroundColor: theme.colors.surfaceAlt,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    color: theme.colors.text,
    fontSize: 14,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  error: {
    color: theme.colors.danger,
    fontSize: 12,
    marginBottom: 12
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.md,
    justifyContent: "center",
    marginTop: 8,
    minHeight: 52
  },
  primaryButtonDisabled: {
    opacity: 0.7
  },
  primaryButtonText: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1
  },
  demoButton: {
    alignItems: "center",
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    marginTop: 12,
    paddingVertical: 14
  },
  demoButtonText: {
    color: theme.colors.muted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1
  }
});
