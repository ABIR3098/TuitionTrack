import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, Button, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

type FeeType = 'monthly' | 'perClass';
type ClassRecord = { date: string; cancelled: boolean; rate: number };
type Payment = { date: string; amount: number };
type Student = {
  id: string; // যোগ করার সময় (timestamp)
  name: string;
  feeType: FeeType;
  fee: number;
  classes: ClassRecord[];
  payments: Payment[];
};

const GREEN = '#1F5C4A';

const sameMonth = (iso: string, m: Date) => {
  const d = new Date(iso);
  return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
};

// যোগ করার মাস থেকে এই মাস পর্যন্ত কয় মাস
const monthsSince = (id: string) => {
  const a = new Date(Number(id));
  const b = new Date();
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
};

const balance = (s: Student) => {
  const billed =
    s.feeType === 'monthly'
      ? s.fee * monthsSince(s.id)
      : s.classes.filter((c) => !c.cancelled).reduce((sum, c) => sum + c.rate, 0);
  return billed - s.payments.reduce((sum, p) => sum + p.amount, 0);
};

const balanceText = (s: Student) => {
  const b = balance(s);
  return b >= 0 ? `Due: ${b} BDT` : `Advance: ${-b} BDT`;
};

// আগের version-এর data থাকলে নতুন format-এ আনে
const upgrade = (s: any): Student => ({
  ...s,
  feeType: s.feeType ?? 'monthly',
  fee: s.fee ?? 0,
  payments: s.payments ?? [],
  classes: s.classes.map((c: any) =>
    typeof c === 'string' ? { date: c, cancelled: false, rate: 0 } : c
  ),
});

export default function App() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [fee, setFee] = useState('');
  const [feeType, setFeeType] = useState<FeeType>('monthly');
  const [amount, setAmount] = useState('');
  const [month, setMonth] = useState(new Date());

  useEffect(() => {
    AsyncStorage.getItem('students')
      .then((data) => {
        if (data) setStudents(JSON.parse(data).map(upgrade));
        setLoaded(true);
      })
      .catch(() => Alert.alert('Could not load data', 'Close the app and open it again.'));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem('students', JSON.stringify(students)).catch(console.error);
  }, [students, loaded]);

  const update = (id: string, change: (s: Student) => Student) =>
    setStudents((list) => list.map((s) => (s.id === id ? change(s) : s)));

  const addStudent = () => {
    const value = Number(fee);
    if (!name.trim() || !(value > 0)) {
      Alert.alert('Enter a name and a fee');
      return;
    }
    setStudents((list) => [
      ...list,
      { id: String(Date.now()), name: name.trim(), feeType, fee: value, classes: [], payments: [] },
    ]);
    setName('');
    setFee('');
  };

  const open = students.find((s) => s.id === openId);

  if (open) {
    const addClass = (cancelled: boolean) =>
      update(open.id, (s) => ({
        ...s,
        classes: [...s.classes, { date: new Date().toISOString(), cancelled, rate: s.fee }],
      }));

    const addPayment = () => {
      const value = Number(amount);
      if (!(value > 0)) {
        Alert.alert('Enter the amount received');
        return;
      }
      update(open.id, (s) => ({
        ...s,
        payments: [...s.payments, { date: new Date().toISOString(), amount: value }],
      }));
      setAmount('');
    };

    const remove = () =>
      Alert.alert('Delete student?', `All records of ${open.name} will be lost.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => setStudents((list) => list.filter((s) => s.id !== open.id)),
        },
      ]);

    const classes = open.classes.filter((c) => sameMonth(c.date, month));
    const payments = open.payments.filter((p) => sameMonth(p.date, month));
    const move = (step: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1));

    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Button title="Back" color={GREEN} onPress={() => { setOpenId(null); setAmount(''); }} />
        <Text style={styles.title}>{open.name}</Text>
        <Text style={styles.big}>{balanceText(open)}</Text>

        <Button title="Mark Today's Class" color={GREEN} onPress={() => addClass(false)} />
        <Button title="Cancel Today's Class" color="#A04030" onPress={() => addClass(true)} />

        <TextInput style={styles.input} placeholder="Amount received (BDT)" keyboardType="numeric"
          value={amount} onChangeText={setAmount} />
        <Button title="Add Payment" color={GREEN} onPress={addPayment} />

        <View style={styles.row}>
          <Button title="Previous" color={GREEN} onPress={() => move(-1)} />
          <Text style={styles.name}>{month.getMonth() + 1}/{month.getFullYear()}</Text>
          <Button title="Next" color={GREEN} onPress={() => move(1)} />
        </View>

        <Text>Completed: {classes.filter((c) => !c.cancelled).length}</Text>
        <Text>Cancelled: {classes.filter((c) => c.cancelled).length}</Text>
        <Text>Paid this month: {payments.reduce((sum, p) => sum + p.amount, 0)} BDT</Text>
        {classes.map((c) => (
          <Text key={c.date}>
            {new Date(c.date).toLocaleString()} {c.cancelled ? '(cancelled)' : ''}
          </Text>
        ))}

        <Button title="Undo last class" color="gray"
          onPress={() => update(open.id, (s) => ({ ...s, classes: s.classes.slice(0, -1) }))} />
        <Button title="Undo last payment" color="gray"
          onPress={() => update(open.id, (s) => ({ ...s, payments: s.payments.slice(0, -1) }))} />
        <Button title="Delete student" color="#A04030" onPress={remove} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>TuitionTrack</Text>

      <TextInput style={styles.input} placeholder="Student name" value={name} onChangeText={setName} />
      <View style={styles.row}>
        <Button title="Monthly" color={feeType === 'monthly' ? GREEN : 'gray'}
          onPress={() => setFeeType('monthly')} />
        <Button title="Per class" color={feeType === 'perClass' ? GREEN : 'gray'}
          onPress={() => setFeeType('perClass')} />
      </View>
      <TextInput style={styles.input} placeholder="Fee (BDT)" keyboardType="numeric"
        value={fee} onChangeText={setFee} />
      <Button title="Add Student" color={GREEN} onPress={addStudent} disabled={!loaded} />

      {loaded && students.length === 0 && <Text>Add your first student above.</Text>}
      {students.map((s) => (
        <Pressable key={s.id} style={styles.card}
          onPress={() => { setMonth(new Date()); setOpenId(s.id); }}>
          <Text style={styles.name}>{s.name}</Text>
          <Text>{balanceText(s)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20, paddingTop: 60, paddingBottom: 60, gap: 12 },
  title: { fontSize: 28, fontWeight: 'bold', color: GREEN },
  big: { fontSize: 22, fontWeight: 'bold' },
  name: { fontSize: 18, fontWeight: 'bold' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  card: { borderLeftWidth: 4, borderLeftColor: GREEN, backgroundColor: '#F2F6F4', padding: 14 },
});