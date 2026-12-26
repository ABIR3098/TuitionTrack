import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Button, StyleSheet, Text, TextInput, View } from 'react-native';
import App from './App';
import { supabase } from './supabase';

const GREEN = '#1F5C4A';

export default function Root() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'teacher' | 'student'>('teacher');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (isNew: boolean) => {
    setBusy(true);
    const login = { email: email.trim(), password };
    const { error } = isNew
      ? await supabase.auth.signUp({ ...login, options: { data: { role } } })
      : await supabase.auth.signInWithPassword(login);
    setBusy(false);
    if (error) Alert.alert(isNew ? 'Sign up failed' : 'Login failed', error.message);
  };

  if (!ready) return <ActivityIndicator style={{ flex: 1 }} />;

  if (session) {
    return (
      <View style={{ flex: 1, backgroundColor: '#fff' }}>
        <App />
        <View style={styles.logout}>
          <Button title="Log out" color="gray" onPress={() => supabase.auth.signOut()} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>TuitionTrack</Text>
      <TextInput style={styles.input} placeholder="Email" autoCapitalize="none"
        keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={styles.input} placeholder="Password (at least 6 characters)"
        secureTextEntry value={password} onChangeText={setPassword} />
      <Button title="Log in" color={GREEN} disabled={busy} onPress={() => submit(false)} />

      <Text>New here? Choose your role, then sign up.</Text>
      <View style={styles.row}>
        <Button title="Teacher" color={role === 'teacher' ? GREEN : 'gray'}
          onPress={() => setRole('teacher')} />
        <Button title="Student" color={role === 'student' ? GREEN : 'gray'}
          onPress={() => setRole('student')} />
      </View>
      <Button title="Sign up" color={GREEN} disabled={busy} onPress={() => submit(true)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: '#fff' },
  title: { fontSize: 30, fontWeight: 'bold', color: GREEN },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12 },
  row: { flexDirection: 'row', gap: 12 },
  logout: { padding: 12, paddingBottom: 40 },
});
