import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { startTransition, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { api } from "./src/api/client";
import { AuthScreen } from "./src/screens/AuthScreen";
import { MainApp } from "./src/screens/MainApp";
import { theme } from "./src/theme";

const STORAGE_KEY = "hussle.session.token";

export default function App() {
  const [token, setToken] = useState("");
  const [appData, setAppData] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const storedToken = await AsyncStorage.getItem(STORAGE_KEY);
        if (!storedToken) {
          return;
        }

        const nextData = await api.bootstrap(storedToken);
        if (!active) {
          return;
        }

        setToken(storedToken);
        startTransition(() => {
          setAppData(nextData);
        });
      } catch {
        await AsyncStorage.removeItem(STORAGE_KEY);
      } finally {
        if (active) {
          setBooting(false);
        }
      }
    }

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  async function refreshData(nextToken = token) {
    const payload = await api.bootstrap(nextToken);
    startTransition(() => {
      setAppData(payload);
    });
    return payload;
  }

  async function handleAuthSubmit(payload) {
    setAuthBusy(true);

    try {
      const result = payload.mode === "register"
        ? await api.register(payload)
        : await api.login(payload);

      await AsyncStorage.setItem(STORAGE_KEY, result.token);
      setToken(result.token);
      await refreshData(result.token);
    } finally {
      setAuthBusy(false);
      setBooting(false);
    }
  }

  async function handleLogout() {
    const currentToken = token;

    setToken("");
    setAppData(null);
    await AsyncStorage.removeItem(STORAGE_KEY);

    if (currentToken) {
      try {
        await api.logout(currentToken);
      } catch {
        // Ignore logout errors and still clear the local session.
      }
    }
  }

  if (booting) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator color={theme.colors.accentSoft} size="large" />
        <Text style={styles.loadingText}>Loading Hussle...</Text>
      </View>
    );
  }

  if (!token || !appData) {
    return (
      <>
        <StatusBar style="light" />
        <AuthScreen busy={authBusy} onSubmit={handleAuthSubmit} />
      </>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <MainApp
        token={token}
        data={appData}
        onAnalyzeUrl={(url) => api.analyzeSave(token, url)}
        onCreateCollection={(payload) => api.createCollection(token, payload).then(() => refreshData())}
        onCreateSave={(payload) => api.createSave(token, payload).then(() => refreshData())}
        onDeleteSave={(id) => api.deleteSave(token, id).then(() => refreshData())}
        onLogout={handleLogout}
        onRefresh={() => refreshData()}
        onUpdatePlatform={(id, payload) => api.updatePlatform(token, id, payload).then(() => refreshData())}
        onUpdateSave={(id, payload) => api.updateSave(token, id, payload).then(() => refreshData())}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    alignItems: "center",
    backgroundColor: theme.colors.background,
    flex: 1,
    justifyContent: "center"
  },
  loadingText: {
    color: theme.colors.muted,
    fontSize: 14,
    marginTop: 16
  }
});
